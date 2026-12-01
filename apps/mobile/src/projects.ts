import type { ThemeColors } from '@devhub/design-tokens'

export type ProjectStatus =
  'planning' | 'development' | 'testing' | 'production' | 'maintenance' | 'archived'

/** Same labels and status tokens as the web app (apps/web/src/projects/projects.ts). */
export const PROJECT_STATUS: Record<
  ProjectStatus,
  { label: string; color: (c: ThemeColors) => string }
> = {
  planning: { label: 'Planejamento', color: (c) => c.neutral },
  development: { label: 'Desenvolvimento', color: (c) => c.info },
  testing: { label: 'Testes', color: (c) => c.warning },
  production: { label: 'Produção', color: (c) => c.success },
  maintenance: { label: 'Manutenção', color: (c) => c.pending },
  archived: { label: 'Arquivado', color: (c) => c.offline },
}
