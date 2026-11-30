// Where "Claude on your phone" stands, in words. Pure: no React, no DOM.
import type { RemoteStatus, TunnelStatus } from '../../../shared/mcp'

/** Where "Claude on your phone" stands, in one line, and the one thing to do about it. */
export function phoneLine(status: RemoteStatus): { text: string; error: boolean; action: 'install' | 'approve' | 'retry' | null } {
  if (!status.enabled) return { text: 'Desligado: o Claude não alcança o sel de fora deste computador.', error: false, action: null }
  if (status.error) return { text: status.error, error: true, action: 'retry' }
  const tunnel: TunnelStatus = status.tunnelStatus
  switch (tunnel.state) {
    case 'on':
      return { text: 'Ligado. Começa junto com o sel, sozinho.', error: false, action: null }
    case 'no-tailscale':
      return {
        text: 'Falta uma coisa: o Tailscale, o programa gratuito que o sel usa para ser alcançado de fora. Instale, entre e tente de novo.',
        error: true,
        action: 'install'
      }
    case 'signed-out':
      return {
        text: 'O Tailscale está instalado mas sem login. Abra-o pela área de notificação, entre e tente de novo.',
        error: true,
        action: 'retry'
      }
    case 'needs-approval':
      return {
        text: 'O Tailscale pede, uma vez, que você permita o acesso público a este computador. Permita lá e tente de novo.',
        error: true,
        action: 'approve'
      }
    case 'failed':
      return { text: 'Não foi possível abrir o acesso de fora.', error: true, action: 'retry' }
    default:
      // On with an address typed by hand (Advanced), or still starting.
      if (!status.running) return { text: 'Iniciando…', error: false, action: null }
      return status.publicUrl
        ? { text: 'Ligado, no endereço definido em Avançado.', error: false, action: null }
        : { text: 'Ligado, só neste computador. Para o celular, desligue e ligue de novo aqui.', error: false, action: 'retry' }
  }
}
