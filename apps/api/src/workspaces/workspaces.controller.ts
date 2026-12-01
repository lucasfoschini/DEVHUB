import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { sha256 } from '../agent/token.js'
import { AuditService } from '../audit/audit.service.js'
import { SessionGuard, type AuthedRequest } from '../auth/session.guard.js'
import type { Role } from '../generated/prisma/enums.js'
import { PrismaService } from '../prisma.service.js'
import { parse } from '../validation.js'
import { ROLE_RANK, WorkspacesService, type CurrentWorkspace } from './workspaces.service.js'

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000
const MAX_WORKSPACES = 20
const MAX_PENDING_INVITES = 50

const name = z.object({ name: z.string().trim().min(1).max(60) })
const uuid = z.uuid()
const memberRole = z.object({ role: z.enum(['owner', 'admin', 'member', 'viewer']) })
const invite = z.object({
  email: z
    .email()
    .max(254)
    .transform((e) => e.toLowerCase()),
  role: z.enum(['admin', 'member', 'viewer']),
})
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/)

/** Teams (Phase 9): workspaces the user belongs to, the active one, members and invitations.
 *  The personal workspace is never shared. */
@Controller('workspaces')
@UseGuards(SessionGuard)
export class WorkspacesController {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async list(@Req() req: AuthedRequest) {
    const userId = req.auth.user.id
    await this.workspaces.personal(userId)
    const current = await this.workspaces.current(req)
    const rows = await this.prisma.membership.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: { workspace: { select: { name: true, personalFor: true } } },
    })
    return rows.map((m) => ({
      id: m.workspaceId,
      name: m.workspace.name,
      role: m.role,
      personal: m.workspace.personalFor !== null,
      active: m.workspaceId === current.id,
    }))
  }

  @Post()
  async create(@Req() req: AuthedRequest, @Body() body: unknown) {
    const data = parse(name, body)
    const userId = req.auth.user.id
    const count = await this.prisma.membership.count({ where: { userId } })
    if (count >= MAX_WORKSPACES) {
      throw new BadRequestException({ message: `Limite de ${MAX_WORKSPACES} workspaces.` })
    }
    const ws = await this.prisma.workspace.create({
      data: { name: data.name, memberships: { create: { userId, role: 'owner' } } },
    })
    await this.audit.record({
      action: 'workspace.create',
      actorId: userId,
      workspaceId: ws.id,
      targetType: 'workspace',
      targetId: ws.id,
    })
    await this.activate(req, ws.id)
    return { id: ws.id, name: ws.name }
  }

  /** Switches this session's active workspace. Only to one the user is a member of. */
  @Post('active')
  @HttpCode(204)
  async setActive(@Req() req: AuthedRequest, @Body() body: unknown) {
    const { workspaceId } = parse(z.object({ workspaceId: uuid }), body)
    const member = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: req.auth.user.id } },
    })
    if (!member) throw new NotFoundException()
    await this.activate(req, workspaceId)
  }

  @Patch('current')
  async rename(@Req() req: AuthedRequest, @Body() body: unknown) {
    const data = parse(name, body)
    const ws = await this.workspaces.current(req, 'admin')
    if (ws.personal) throw new BadRequestException({ message: 'O workspace pessoal não muda.' })
    await this.prisma.workspace.update({ where: { id: ws.id }, data: { name: data.name } })
    await this.record(req, ws, 'workspace.update', 'workspace', ws.id)
    return { name: data.name }
  }

  /** Deletes a team workspace and everything in it. The body repeats its name as confirmation. */
  @Delete('current')
  @HttpCode(204)
  async remove(@Req() req: AuthedRequest, @Body() body: unknown) {
    const data = parse(name, body)
    const ws = await this.workspaces.current(req, 'owner')
    if (ws.personal)
      throw new BadRequestException({ message: 'O workspace pessoal não é apagado.' })
    if (data.name !== ws.name) throw new BadRequestException({ message: 'Nome não confere.' })
    await this.prisma.workspace.delete({ where: { id: ws.id } })
    // The audit row outlives the workspace, so it is not tied to it.
    await this.audit.record({
      action: 'workspace.delete',
      actorId: req.auth.user.id,
      targetType: 'workspace',
      targetId: ws.id,
      metadata: { name: ws.name },
    })
  }

  @Get('current/members')
  async members(@Req() req: AuthedRequest) {
    const ws = await this.workspaces.current(req)
    const rows = await this.prisma.membership.findMany({
      where: { workspaceId: ws.id },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: { id: true, name: true, email: true } } },
    })
    return rows.map((m) => ({ ...m.user, role: m.role, joinedAt: m.createdAt }))
  }

  /** See assertCanManage; a workspace always keeps one owner. */
  @Patch('current/members/:userId')
  async setRole(@Req() req: AuthedRequest, @Param('userId') raw: string, @Body() body: unknown) {
    const { role } = parse(memberRole, body)
    const ws = await this.workspaces.current(req, 'admin')
    if (ws.personal) throw new BadRequestException({ message: 'O workspace pessoal não muda.' })
    const target = await this.member(ws.id, parse(z.string().min(1).max(128), raw))
    this.assertCanManage(ws, target.role, role)
    if (target.role === 'owner' && role !== 'owner') await this.assertAnotherOwner(ws.id)
    await this.prisma.membership.update({ where: { id: target.id }, data: { role } })
    await this.record(req, ws, 'membership.update', 'user', target.userId, { role })
    return { role }
  }

  /** Removes a member, or leaves when the target is the caller (any role may leave). */
  @Delete('current/members/:userId')
  @HttpCode(204)
  async removeMember(@Req() req: AuthedRequest, @Param('userId') raw: string) {
    const userId = parse(z.string().min(1).max(128), raw)
    const self = userId === req.auth.user.id
    const ws = await this.workspaces.current(req, self ? 'viewer' : 'admin')
    if (ws.personal) throw new BadRequestException({ message: 'O workspace pessoal não muda.' })
    const target = await this.member(ws.id, userId)
    if (!self) this.assertCanManage(ws, target.role, target.role)
    if (target.role === 'owner') await this.assertAnotherOwner(ws.id)
    await this.prisma.membership.delete({ where: { id: target.id } })
    await this.record(req, ws, self ? 'membership.leave' : 'membership.remove', 'user', userId)
  }

  @Get('current/invitations')
  async invitations(@Req() req: AuthedRequest) {
    const ws = await this.workspaces.current(req, 'admin')
    return this.prisma.invitation.findMany({
      where: { workspaceId: ws.id, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
    })
  }

  /** Creates (or renews) an invitation. The link token is returned once and stored hashed:
   *  DevHub sends no email, so the admin shares the link. */
  @Post('current/invitations')
  async invite(@Req() req: AuthedRequest, @Body() body: unknown) {
    const data = parse(invite, body)
    const ws = await this.workspaces.current(req, 'admin')
    if (ws.personal) {
      throw new BadRequestException({ message: 'Crie um workspace de equipe para convidar.' })
    }
    this.assertCanManage(ws, data.role, data.role)
    const existing = await this.prisma.membership.findFirst({
      where: { workspaceId: ws.id, user: { email: data.email } },
    })
    if (existing) throw new ConflictException({ message: 'Já é membro.' })
    const pending = await this.prisma.invitation.count({
      where: { workspaceId: ws.id, expiresAt: { gt: new Date() } },
    })
    if (pending >= MAX_PENDING_INVITES) {
      throw new BadRequestException({ message: `Limite de ${MAX_PENDING_INVITES} convites.` })
    }
    const secret = randomBytes(32).toString('base64url')
    const fields = {
      role: data.role,
      tokenHash: sha256(secret),
      invitedById: req.auth.user.id,
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    }
    const row = await this.prisma.invitation.upsert({
      where: { workspaceId_email: { workspaceId: ws.id, email: data.email } },
      create: { workspaceId: ws.id, email: data.email, ...fields },
      update: fields,
    })
    await this.record(req, ws, 'invitation.create', 'invitation', row.id, {
      email: data.email,
      role: data.role,
    })
    return { id: row.id, email: row.email, role: row.role, expiresAt: row.expiresAt, token: secret }
  }

  @Delete('current/invitations/:id')
  @HttpCode(204)
  async revokeInvite(@Req() req: AuthedRequest, @Param('id') raw: string) {
    const ws = await this.workspaces.current(req, 'admin')
    const inviteId = parse(uuid, raw)
    const { count } = await this.prisma.invitation.deleteMany({
      where: { id: inviteId, workspaceId: ws.id },
    })
    if (count === 0) throw new NotFoundException()
    await this.record(req, ws, 'invitation.revoke', 'invitation', inviteId)
  }

  private async activate(req: AuthedRequest, workspaceId: string) {
    await this.prisma.session.update({
      where: { id: req.auth.session.id },
      data: { activeWorkspaceId: workspaceId },
    })
  }

  private async member(workspaceId: string, userId: string) {
    const m = await this.prisma.membership.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
    })
    if (!m) throw new NotFoundException()
    return m
  }

  /** Admins manage members and viewers; owners manage everyone. */
  private assertCanManage(ws: CurrentWorkspace, from: Role, to: Role) {
    if (ws.role === 'owner') return
    if (ROLE_RANK[from] >= ROLE_RANK.admin || ROLE_RANK[to] >= ROLE_RANK.admin) {
      throw new ForbiddenException({ message: 'Só um owner altera admins e owners.' })
    }
  }

  // shortcut: count-then-write, so two owners demoting each other at once can both pass; move to
  // a serializable transaction if workspaces get many concurrent owners.
  private async assertAnotherOwner(workspaceId: string) {
    const owners = await this.prisma.membership.count({ where: { workspaceId, role: 'owner' } })
    if (owners < 2) {
      throw new BadRequestException({ message: 'O workspace precisa de outro owner antes.' })
    }
  }

  private record(
    req: AuthedRequest,
    ws: CurrentWorkspace,
    action: string,
    targetType: string,
    targetId: string,
    metadata?: Record<string, string>,
  ) {
    return this.audit.record({
      action,
      actorId: req.auth.user.id,
      workspaceId: ws.id,
      targetType,
      targetId,
      metadata,
    })
  }
}

/** The invitee's side of an invitation link. */
@Controller('invitations')
@UseGuards(SessionGuard)
export class InvitationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get(':token')
  async preview(@Req() req: AuthedRequest, @Param('token') raw: string) {
    const inv = await this.find(raw)
    return {
      workspace: inv.workspace.name,
      role: inv.role,
      email: inv.email,
      expiresAt: inv.expiresAt,
      matchesYou: inv.email === req.auth.user.email.toLowerCase(),
    }
  }

  /** Only the invited email may accept, so a forwarded link does not grant access. */
  @Post(':token/accept')
  async accept(@Req() req: AuthedRequest, @Param('token') raw: string) {
    const inv = await this.find(raw)
    const { user, session } = req.auth
    if (inv.email !== user.email.toLowerCase()) {
      throw new ForbiddenException({ message: `Este convite é para ${inv.email}.` })
    }
    await this.prisma.$transaction([
      this.prisma.invitation.delete({ where: { id: inv.id } }),
      this.prisma.membership.upsert({
        where: { workspaceId_userId: { workspaceId: inv.workspaceId, userId: user.id } },
        create: { workspaceId: inv.workspaceId, userId: user.id, role: inv.role },
        update: {},
      }),
      this.prisma.session.update({
        where: { id: session.id },
        data: { activeWorkspaceId: inv.workspaceId },
      }),
    ])
    await this.audit.record({
      action: 'invitation.accept',
      actorId: user.id,
      workspaceId: inv.workspaceId,
      targetType: 'invitation',
      targetId: inv.id,
    })
    return { workspaceId: inv.workspaceId }
  }

  private async find(raw: string) {
    const inv = await this.prisma.invitation.findUnique({
      where: { tokenHash: sha256(parse(token, raw)) },
      include: { workspace: { select: { name: true } } },
    })
    if (!inv || inv.expiresAt <= new Date()) throw new NotFoundException()
    return inv
  }
}
