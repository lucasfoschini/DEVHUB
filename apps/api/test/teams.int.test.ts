/** Phase 9: team workspaces, invitations and role checks (RBAC). */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { api, signUp } from './server.ts'

const json = async <T>(res: Response) => {
  assert.ok(res.ok, `${res.status} ${res.url}`)
  return (await res.json()) as T
}

async function me(cookie: string) {
  return json<{ user: { id: string; email: string }; workspace: { id: string; role: string } }>(
    await api(cookie, 'GET', '/me'),
  )
}

/** Owner creates a team; `who` is invited with `role` and accepts. */
async function team(role: 'admin' | 'member' | 'viewer') {
  const owner = await signUp('team-owner')
  const guest = await signUp(`team-${role}`)
  const ws = await json<{ id: string }>(await api(owner, 'POST', '/workspaces', { name: 'Time' }))
  const { user } = await me(guest)
  const inv = await json<{ token: string }>(
    await api(owner, 'POST', '/workspaces/current/invitations', { email: user.email, role }),
  )
  assert.equal((await api(guest, 'POST', `/invitations/${inv.token}/accept`)).status, 201)
  return { owner, guest, ws, guestId: user.id, ownerId: (await me(owner)).user.id }
}

test('creating a team switches the session to it; personal stays listed', async () => {
  const cookie = await signUp('team-create')
  const personal = (await me(cookie)).workspace.id
  const ws = await json<{ id: string }>(await api(cookie, 'POST', '/workspaces', { name: 'Acme' }))
  const now = await me(cookie)
  assert.equal(now.workspace.id, ws.id)
  assert.equal(now.workspace.role, 'owner')
  const list = await json<{ id: string; active: boolean; personal: boolean }[]>(
    await api(cookie, 'GET', '/workspaces'),
  )
  assert.deepEqual(
    list.map((w) => [w.id, w.active, w.personal]),
    [
      [personal, false, true],
      [ws.id, true, false],
    ],
  )
  assert.equal(
    (await api(cookie, 'POST', '/workspaces/active', { workspaceId: personal })).status,
    204,
  )
  assert.equal((await me(cookie)).workspace.id, personal)
})

test('data is scoped to the active workspace and shared with members', async () => {
  const { owner, guest, ws } = await team('member')
  const created = await json<{ id: string }>(
    await api(owner, 'POST', '/projects', { name: 'Compartilhado' }),
  )
  assert.equal((await me(guest)).workspace.id, ws.id)
  assert.equal((await api(guest, 'GET', `/projects/${created.id}`)).status, 200)
  // Back in their personal workspace, the project is not visible.
  const personal = (
    await json<{ id: string; personal: boolean }[]>(await api(guest, 'GET', '/workspaces'))
  ).find((w) => w.personal)!
  await api(guest, 'POST', '/workspaces/active', { workspaceId: personal.id })
  assert.equal((await api(guest, 'GET', `/projects/${created.id}`)).status, 404)
})

test('cannot switch to a workspace you are not a member of', async () => {
  const a = await signUp('team-a')
  const b = await signUp('team-b')
  const ws = await json<{ id: string }>(await api(a, 'POST', '/workspaces', { name: 'A' }))
  assert.equal((await api(b, 'POST', '/workspaces/active', { workspaceId: ws.id })).status, 404)
})

test('viewer reads but cannot write; member cannot manage integrations or people', async () => {
  const v = await team('viewer')
  assert.equal((await api(v.guest, 'GET', '/projects')).status, 200)
  assert.equal((await api(v.guest, 'POST', '/projects', { name: 'x' })).status, 403)
  assert.equal((await api(v.guest, 'POST', '/notifications/read-all')).status, 200)

  const m = await team('member')
  assert.equal((await api(m.guest, 'POST', '/projects', { name: 'ok' })).status, 201)
  assert.equal((await api(m.guest, 'DELETE', '/providers/render')).status, 403)
  assert.equal((await api(m.guest, 'POST', '/devices/pairings')).status, 403)
  assert.equal((await api(m.guest, 'GET', '/workspaces/current/invitations')).status, 403)
  assert.equal(
    (await api(m.guest, 'PATCH', `/workspaces/current/members/${m.ownerId}`, { role: 'viewer' }))
      .status,
    403,
  )
})

test('invitation: only the invited email accepts; token works once', async () => {
  const owner = await signUp('team-inv-owner')
  const invited = await signUp('team-inv-target')
  const other = await signUp('team-inv-other')
  await api(owner, 'POST', '/workspaces', { name: 'Convites' })
  const { user } = await me(invited)
  const inv = await json<{ token: string }>(
    await api(owner, 'POST', '/workspaces/current/invitations', {
      email: user.email.toUpperCase(),
      role: 'member',
    }),
  )
  const preview = await json<{ matchesYou: boolean }>(
    await api(other, 'GET', `/invitations/${inv.token}`),
  )
  assert.equal(preview.matchesYou, false)
  assert.equal((await api(other, 'POST', `/invitations/${inv.token}/accept`)).status, 403)
  assert.equal((await api(invited, 'POST', `/invitations/${inv.token}/accept`)).status, 201)
  assert.equal((await api(invited, 'POST', `/invitations/${inv.token}/accept`)).status, 404)
  // Already a member: a new invite is refused.
  assert.equal(
    (
      await api(owner, 'POST', '/workspaces/current/invitations', {
        email: user.email,
        role: 'viewer',
      })
    ).status,
    409,
  )
})

test('personal workspace cannot be shared, renamed or deleted', async () => {
  const cookie = await signUp('team-personal')
  const body = { email: 'x@devhub.test', role: 'member' }
  assert.equal((await api(cookie, 'POST', '/workspaces/current/invitations', body)).status, 400)
  assert.equal((await api(cookie, 'PATCH', '/workspaces/current', { name: 'x' })).status, 400)
  assert.equal(
    (await api(cookie, 'DELETE', '/workspaces/current', { name: 'Pessoal' })).status,
    400,
  )
})

test('roles: admin manages members but not owners; last owner cannot leave', async () => {
  const { owner, guest, guestId, ownerId } = await team('admin')
  const viewer = await signUp('team-extra')
  const { user } = await me(viewer)
  const inv = await json<{ token: string }>(
    await api(guest, 'POST', '/workspaces/current/invitations', {
      email: user.email,
      role: 'viewer',
    }),
  )
  await api(viewer, 'POST', `/invitations/${inv.token}/accept`)
  // Admin promotes the viewer to member, but cannot touch the owner or create admins.
  const path = (id: string) => `/workspaces/current/members/${id}`
  assert.equal((await api(guest, 'PATCH', path(user.id), { role: 'member' })).status, 200)
  assert.equal((await api(guest, 'PATCH', path(user.id), { role: 'admin' })).status, 403)
  assert.equal((await api(guest, 'PATCH', path(ownerId), { role: 'member' })).status, 403)
  assert.equal((await api(guest, 'DELETE', path(ownerId))).status, 403)
  // The only owner cannot leave or demote themself.
  assert.equal((await api(owner, 'DELETE', path(ownerId))).status, 400)
  assert.equal((await api(owner, 'PATCH', path(ownerId), { role: 'admin' })).status, 400)
  // Removed member falls back to the personal workspace.
  assert.equal((await api(guest, 'DELETE', path(user.id))).status, 204)
  const after = await me(viewer)
  assert.equal(after.workspace.role, 'owner')
  // Admin leaves on their own.
  assert.equal((await api(guest, 'DELETE', path(guestId))).status, 204)
})

test('owner deletes a team after confirming its name', async () => {
  const { owner, guest } = await team('member')
  assert.equal((await api(guest, 'DELETE', '/workspaces/current', { name: 'Time' })).status, 403)
  assert.equal((await api(owner, 'DELETE', '/workspaces/current', { name: 'Errado' })).status, 400)
  assert.equal((await api(owner, 'DELETE', '/workspaces/current', { name: 'Time' })).status, 204)
  assert.equal((await me(guest)).workspace.role, 'owner')
})
