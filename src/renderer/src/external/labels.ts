/**
 * What Settings → MCP says about the endpoint and the calls made through it.
 *
 * Pure: no React, no `window.api`. Unit-tested.
 */
import type { McpStatus, RemoteScope, RemoteStatus } from '../../../shared/mcp'

/** The tools as the list of calls names them. */
export const TOOL_LABELS: Record<string, string> = {
  search: 'Buscar',
  outline: 'Estrutura',
  read_page: 'Ler uma nota',
  read_database: 'Ler um banco de dados',
  recent: 'Notas recentes',
  audit: 'Verificar o espaço',
  create_page: 'Criar uma nota',
  append_to_page: 'Acrescentar a uma nota',
  add_database_row: 'Adicionar uma linha',
  update_database_row: 'Mudar uma linha',
  list_tasks: 'Listar tarefas',
  add_task: 'Adicionar uma tarefa',
  complete_task: 'Concluir uma tarefa',
  skip_task: 'Pular uma tarefa repetida',
  reschedule_task: 'Remarcar uma tarefa',
  list_projects: 'Listar projetos',
  update_task: 'Mudar uma tarefa',
  reopen_task: 'Reabrir uma tarefa',
  delete_task: 'Apagar uma tarefa',
  list_trash: 'Listar a lixeira',
  update_page: 'Mudar uma nota',
  move_page: 'Mover uma nota',
  delete_page: 'Apagar uma nota',
  restore_page: 'Restaurar da lixeira',
  create_database: 'Criar um banco de dados',
  add_database_property: 'Adicionar uma propriedade',
  add_select_options: 'Adicionar opções',
  unknown: 'Ferramenta desconhecida'
}

/** The line under "Token": whether other apps can connect now. */
export function stateLine(status: McpStatus | null): { text: string; error: boolean } {
  if (!status) return { text: '', error: false }
  if (!status.enabled) return { text: 'Desligado: nenhum app consegue se conectar.', error: false }
  if (status.error) return { text: status.error, error: true }
  if (!status.running) return { text: 'Abrindo…', error: false }
  return { text: 'Ligado: os apps configurados abaixo conectam enquanto o sel está aberto.', error: false }
}

/** When a call was made: the time today, the day and time before. */
export function callTime(at: number, now: Date = new Date(), locale?: string): string {
  const when = new Date(at)
  const time = when.toLocaleTimeString(locale ?? 'pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  return when.toDateString() === now.toDateString()
    ? time
    : `${when.toLocaleDateString(locale ?? 'pt-BR', { day: 'numeric', month: 'short' })} ${time}`
}

/** The line under "Remote connector": whether Claude can reach sel from anywhere now, or what is missing. */
export function remoteLine(status: RemoteStatus): { text: string; error: boolean } {
  if (!status.enabled) return { text: 'Desligado: nada escuta. O Claude de fora não alcança suas notas.', error: false }
  if (status.error) return { text: status.error, error: true }
  if (!status.running) return { text: 'Iniciando…', error: false }
  if (!status.publicUrl)
    return { text: `Ligado, só neste computador (porta ${status.port}). Ponha um endereço público para o celular.`, error: false }
  return { text: `Ligado: escutando na porta ${status.port} para ${status.publicUrl}.`, error: false }
}

const SCOPE_WORDS: Record<RemoteScope, string> = {
  read: 'lê',
  tasks: 'cuida das tarefas',
  write: 'escreve notas'
}

/** What a grant may do, in words: "reads, manages tasks". A scope 1.0.0 removed (finance) says nothing. */
export function scopeWords(scopes: readonly string[]): string {
  return scopes.flatMap((scope) => (Object.hasOwn(SCOPE_WORDS, scope) ? [SCOPE_WORDS[scope as RemoteScope]] : [])).join(', ') || 'nada'
}
