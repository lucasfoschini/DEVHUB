import { useId, useState, type FormEvent } from 'react'
import { useParams } from 'react-router'
import { Copy, Trash2, UserMinus } from 'lucide-react'
import { inputClass, primaryButton, secondaryButton } from '../components/formStyles'
import { formatDate, rowButton, useApi } from '../components/page-utils'
import { reloadAt, request, switchWorkspace, useSession, ROLE_LABEL, type Role } from '../session'

const RANK: Record<Role, number> = { viewer: 0, member: 1, admin: 2, owner: 3 }

interface Member {
  id: string
  name: string
  email: string
  role: Role
}
interface Invitation {
  id: string
  email: string
  role: Role
  expiresAt: string
}
type Result = { ok: boolean; text: string } | null

function Status({ value }: { value: Result }) {
  if (!value) return <span role="status" className="sr-only" />
  return (
    <span
      role={value.ok ? 'status' : 'alert'}
      className={`text-footnote ${value.ok ? 'text-success' : 'text-error'}`}
    >
      {value.text}
    </span>
  )
}

const fail = (message?: string) => ({ ok: false, text: message ?? 'Não foi possível concluir.' })

/** Settings › Equipe: the active workspace's people, invitations and lifecycle (Phase 9). */
export function TeamSettings() {
  const { workspace } = useSession()
  return (
    <div className="flex flex-col gap-6">
      <p className="text-body">
        Workspace ativo: <strong>{workspace.personal ? 'Pessoal' : workspace.name}</strong> ·{' '}
        {ROLE_LABEL[workspace.role]}
        {workspace.personal && (
          <span className="block text-footnote text-secondary">
            O workspace pessoal é só seu. Crie um workspace de equipe para convidar pessoas.
          </span>
        )}
      </p>
      {!workspace.personal && <Members />}
      {!workspace.personal && RANK[workspace.role] >= RANK.admin && <Invitations />}
      <CreateWorkspace />
      {!workspace.personal && workspace.role === 'owner' && <DeleteWorkspace />}
    </div>
  )
}

function Members() {
  const { user, workspace } = useSession()
  const members = useApi<Member[]>('/api/workspaces/current/members')
  const [result, setResult] = useState<Result>(null)
  const canManage = RANK[workspace.role] >= RANK.admin

  async function setRole(m: Member, role: Role) {
    const res = await request('PATCH', `/api/workspaces/current/members/${m.id}`, { role })
    setResult(res.ok ? { ok: true, text: `${m.name}: ${ROLE_LABEL[role]}.` } : fail(res.message))
    members.reload()
  }

  async function remove(m: Member) {
    const self = m.id === user.id
    const res = await request('DELETE', `/api/workspaces/current/members/${m.id}`)
    if (!res.ok) return setResult(fail(res.message))
    if (self) reloadAt('/')
    else members.reload()
  }

  return (
    <div>
      <h3 className="text-callout font-medium">Membros</h3>
      {members.error !== null && <p className="text-footnote text-error">Erro ao carregar.</p>}
      <ul className="mt-2 divide-y divide-subtle">
        {members.data?.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-body">
                {m.name} {m.id === user.id && <span className="text-secondary">(você)</span>}
              </span>
              <span className="block truncate text-footnote text-secondary">{m.email}</span>
            </span>
            {canManage && m.id !== user.id ? (
              <select
                aria-label={`Papel de ${m.name}`}
                className={inputClass}
                value={m.role}
                onChange={(e) => void setRole(m, e.target.value as Role)}
              >
                {Object.entries(ROLE_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-footnote text-secondary">{ROLE_LABEL[m.role]}</span>
            )}
            {(m.id === user.id || canManage) && (
              <button type="button" className={rowButton} onClick={() => void remove(m)}>
                <UserMinus size={14} aria-hidden />
                {m.id === user.id ? 'Sair' : `Remover ${m.name}`}
              </button>
            )}
          </li>
        ))}
      </ul>
      <Status value={result} />
    </div>
  )
}

function Invitations() {
  const { workspace } = useSession()
  const pending = useApi<Invitation[]>('/api/workspaces/current/invitations')
  const [link, setLink] = useState<string | null>(null)
  const [result, setResult] = useState<Result>(null)
  const emailId = useId()
  const roleId = useId()

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const el = e.currentTarget
    const form = new FormData(el)
    const res = await request<{ token: string }>('POST', '/api/workspaces/current/invitations', {
      email: form.get('email'),
      role: form.get('role'),
    })
    if (!res.ok) return setResult(fail(res.message))
    setLink(`${window.location.origin}/invite/${res.data.token}`)
    setResult({ ok: true, text: 'Convite criado. Copie o link agora: ele não aparece de novo.' })
    el.reset()
    pending.reload()
  }

  async function revoke(id: string) {
    const res = await request('DELETE', `/api/workspaces/current/invitations/${id}`)
    if (!res.ok) setResult(fail(res.message))
    pending.reload()
  }

  return (
    <div>
      <h3 className="text-callout font-medium">Convites</h3>
      <p className="text-footnote text-secondary">
        O DevHub não envia e-mail: compartilhe o link. Só quem entrar com o e-mail convidado pode
        aceitar. Vale 7 dias.
      </p>
      <form onSubmit={(e) => void submit(e)} className="mt-2 flex flex-wrap items-end gap-2">
        <div className="flex min-w-56 flex-1 flex-col gap-1.5">
          <label htmlFor={emailId} className="text-footnote font-medium">
            E-mail
          </label>
          <input id={emailId} name="email" type="email" required className={inputClass} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={roleId} className="text-footnote font-medium">
            Papel
          </label>
          <select id={roleId} name="role" defaultValue="member" className={inputClass}>
            {(['member', 'viewer', 'admin'] as const)
              .filter((r) => r !== 'admin' || workspace.role === 'owner')
              .map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABEL[r]}
                </option>
              ))}
          </select>
        </div>
        <button type="submit" className={primaryButton}>
          Convidar
        </button>
      </form>
      {link && (
        <div className="mt-2 flex items-center gap-2 rounded-control border border-subtle bg-canvas p-2">
          <code className="min-w-0 flex-1 truncate text-footnote">{link}</code>
          <button
            type="button"
            className={rowButton}
            onClick={() => void navigator.clipboard.writeText(link)}
          >
            <Copy size={14} aria-hidden /> Copiar link
          </button>
        </div>
      )}
      <Status value={result} />
      {pending.data && pending.data.length > 0 && (
        <ul className="mt-2 divide-y divide-subtle">
          {pending.data.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-2">
              <span className="min-w-0 flex-1 truncate text-body">{i.email}</span>
              <span className="text-footnote text-secondary">
                {ROLE_LABEL[i.role]} · expira {formatDate(i.expiresAt)}
              </span>
              <button type="button" className={rowButton} onClick={() => void revoke(i.id)}>
                <Trash2 size={14} aria-hidden /> Revogar convite de {i.email}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function CreateWorkspace() {
  const [result, setResult] = useState<Result>(null)
  const id = useId()

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = new FormData(e.currentTarget).get('name')
    const res = await request('POST', '/api/workspaces', { name })
    if (res.ok) reloadAt('/settings#equipe')
    else setResult(fail(res.message))
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-wrap items-end gap-2">
      <div className="flex min-w-56 flex-1 flex-col gap-1.5">
        <label htmlFor={id} className="text-footnote font-medium">
          Novo workspace de equipe
        </label>
        <input id={id} name="name" required maxLength={60} className={inputClass} />
      </div>
      <button type="submit" className={secondaryButton}>
        Criar e entrar
      </button>
      <Status value={result} />
    </form>
  )
}

function DeleteWorkspace() {
  const { workspace } = useSession()
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState<Result>(null)
  const id = useId()

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const res = await request('DELETE', '/api/workspaces/current', { name: typed })
    if (res.ok) reloadAt('/')
    else setResult(fail(res.message))
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="flex flex-col gap-2 border-t border-subtle pt-4"
    >
      <label htmlFor={id} className="text-footnote font-medium">
        Apagar este workspace e tudo nele (projetos, monitores, segredos…). Digite{' '}
        <strong>{workspace.name}</strong> para confirmar.
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          className={`${inputClass} min-w-56 flex-1`}
        />
        <button
          type="submit"
          disabled={typed !== workspace.name}
          className={`${secondaryButton} text-error`}
        >
          Apagar workspace
        </button>
      </div>
      <Status value={result} />
    </form>
  )
}

interface Preview {
  workspace: string
  role: Role
  email: string
  expiresAt: string
  matchesYou: boolean
}

/** /invite/:token — the invitee reviews and accepts. */
export function InvitePage() {
  const { token = '' } = useParams()
  const { user } = useSession()
  const preview = useApi<Preview>(`/api/invitations/${encodeURIComponent(token)}`)
  const [result, setResult] = useState<Result>(null)

  async function accept() {
    const res = await request<{ workspaceId: string }>(
      'POST',
      `/api/invitations/${encodeURIComponent(token)}/accept`,
    )
    if (res.ok) await switchWorkspace(res.data.workspaceId)
    else setResult(fail(res.message))
  }

  const p = preview.data
  return (
    <div className="mx-auto w-full max-w-lg px-5 py-10">
      <h1 tabIndex={-1} data-page-title className="text-title1 outline-none">
        Convite
      </h1>
      <div className="mt-4 rounded-surface border border-subtle bg-surface p-5">
        {preview.error !== null && (
          <p role="alert" className="text-error">
            Convite inválido ou expirado. Peça um novo link a quem convidou.
          </p>
        )}
        {p && (
          <>
            <p className="text-body">
              Você foi convidado para <strong>{p.workspace}</strong> como{' '}
              <strong>{ROLE_LABEL[p.role]}</strong>.
            </p>
            {p.matchesYou ? (
              <button
                type="button"
                className={`${primaryButton} mt-4`}
                onClick={() => void accept()}
              >
                Aceitar e entrar
              </button>
            ) : (
              <p role="alert" className="mt-2 text-footnote text-error">
                Este convite é para {p.email}. Você entrou como {user.email}.
              </p>
            )}
            <Status value={result} />
          </>
        )}
      </div>
    </div>
  )
}
