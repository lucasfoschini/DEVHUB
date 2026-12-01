import { ForbiddenException, Injectable } from '@nestjs/common'
import { AuditService } from '../audit/audit.service.js'
import type { AuthedRequest } from '../auth/session.guard.js'
import type { Role } from '../generated/prisma/enums.js'
import { PrismaService } from '../prisma.service.js'

export const ROLE_RANK: Record<Role, number> = { viewer: 0, member: 1, admin: 2, owner: 3 }

export interface CurrentWorkspace {
  id: string
  name: string
  role: Role
  personal: boolean
}

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** The session's active workspace, re-checked against Membership on every request (a removed
   *  member falls back to their personal workspace). Throws 403 below `need`, which defaults to
   *  viewer for reads and member for writes. */
  async current(req: AuthedRequest, need?: Role): Promise<CurrentWorkspace> {
    const { user, session } = req.auth
    const activeId = session.activeWorkspaceId
    const membership = activeId
      ? await this.prisma.membership.findUnique({
          where: { workspaceId_userId: { workspaceId: activeId, userId: user.id } },
          include: { workspace: { select: { name: true, personalFor: true } } },
        })
      : null
    const current = membership
      ? {
          id: membership.workspaceId,
          name: membership.workspace.name,
          role: membership.role,
          personal: membership.workspace.personalFor !== null,
        }
      : await this.personal(user.id).then((w) => ({
          id: w.id,
          name: w.name,
          role: 'owner' as const,
          personal: true,
        }))
    const required = need ?? (req.method === 'GET' || req.method === 'HEAD' ? 'viewer' : 'member')
    if (ROLE_RANK[current.role] < ROLE_RANK[required]) {
      throw new ForbiddenException({ message: 'Seu papel neste workspace não permite esta ação.' })
    }
    return current
  }

  /** The user's personal workspace, created on first use. `personalFor` is unique, so
   *  concurrent first requests cannot create two. */
  async personal(userId: string) {
    const existing = await this.prisma.workspace.findUnique({ where: { personalFor: userId } })
    if (existing) return existing
    try {
      const created = await this.prisma.workspace.create({
        data: {
          name: 'Pessoal',
          personalFor: userId,
          memberships: { create: { userId, role: 'owner' } },
        },
      })
      await this.audit.record({
        action: 'workspace.create',
        actorId: userId,
        workspaceId: created.id,
        targetType: 'workspace',
        targetId: created.id,
      })
      return created
    } catch (e) {
      // Lost the race to a concurrent request, which created it.
      if ((e as { code?: string }).code === 'P2002') {
        return this.prisma.workspace.findUniqueOrThrow({ where: { personalFor: userId } })
      }
      throw e
    }
  }
}
