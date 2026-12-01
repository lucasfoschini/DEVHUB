import { useState } from 'react'
import { DropdownMenu } from 'radix-ui'
import { Check, ChevronsUpDown, Settings } from 'lucide-react'
import { useNavigate } from 'react-router'
import { ROLE_LABEL, request, switchWorkspace, useSession, type Role } from '../session'

export interface WorkspaceRow {
  id: string
  name: string
  role: Role
  personal: boolean
  active: boolean
}

const menuItem =
  'flex h-8 cursor-default items-center gap-2.5 rounded-control px-2.5 text-body outline-none select-none data-disabled:text-tertiary data-highlighted:bg-selected'

/** Active workspace under the brand; the list loads only when the menu opens. */
export function WorkspaceSwitcher() {
  const { workspace } = useSession()
  const navigate = useNavigate()
  const [rows, setRows] = useState<WorkspaceRow[] | null>(null)

  function load(open: boolean) {
    if (!open) return
    void request<WorkspaceRow[]>('GET', '/api/workspaces').then((r) => r.ok && setRows(r.data))
  }

  return (
    <DropdownMenu.Root onOpenChange={load}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Workspace: ${workspace.name}. Trocar workspace`}
          className="flex max-w-full items-center gap-1 truncate rounded-control text-caption text-secondary hover:text-primary"
        >
          <span className="truncate">
            {workspace.personal ? 'Workspace pessoal' : workspace.name}
          </span>
          <ChevronsUpDown size={12} aria-hidden className="shrink-0" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="dh-material-elevated z-(--dh-z-popover) min-w-56 rounded-popover p-1.5"
        >
          <DropdownMenu.Label className="px-2.5 py-1 text-caption text-secondary">
            Workspaces
          </DropdownMenu.Label>
          {rows === null ? (
            <DropdownMenu.Item className={menuItem} disabled>
              Carregando…
            </DropdownMenu.Item>
          ) : (
            rows.map((w) => (
              <DropdownMenu.Item
                key={w.id}
                className={menuItem}
                onSelect={() => !w.active && void switchWorkspace(w.id)}
              >
                <Check size={16} aria-hidden className={w.active ? '' : 'invisible'} />
                <span className="min-w-0 flex-1 truncate">{w.personal ? 'Pessoal' : w.name}</span>
                <span className="text-caption text-tertiary">{ROLE_LABEL[w.role]}</span>
              </DropdownMenu.Item>
            ))
          )}
          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-subtle" />
          <DropdownMenu.Item
            className={menuItem}
            onSelect={() => void navigate('/settings#equipe')}
          >
            <Settings size={16} aria-hidden /> Equipe e convites
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
