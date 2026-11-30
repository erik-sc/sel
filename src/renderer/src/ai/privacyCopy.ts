// The words of "Hide from the assistant (MCP)": the page menu's toggle, the lock by a title and on
// a project of Tasks. Since 1.0.0 the assistant lives outside sel and reads it through MCP; what is
// hidden from it is never read, listed or found there (shared/aiPrivate.ts). English and Brazilian
// Portuguese, chosen like the home's. Pure: no React, no DOM.
import type { AiPrivacyReason } from '@shared/aiPrivate'
import type { HomeLocale } from '@/home/copy'

export interface PrivacyCopy {
  /** The menu toggle, the lock's label. */
  private: string
  /** Why it is hidden, said on the lock (tooltip and screen readers). */
  privateWhy: Record<AiPrivacyReason, string>
  privateOn: string
  privateOff: string
  privateFailed: string
  /** A project of Tasks: the toggle and its lock. */
  projectPrivate: string
}

export const PRIVACY_COPY: Record<HomeLocale, PrivacyCopy> = {
  en: {
    private: 'Hide from the assistant (MCP)',
    privateWhy: {
      self: 'Hidden from the assistant: nothing of it reaches the apps connected to sel (MCP).',
      ancestor: 'Hidden from the assistant: it is inside a page that is.',
      project: 'Hidden from the assistant: its project is.',
      source: 'Hidden from the assistant: it shows a database that is.'
    },
    privateOn: 'Hidden from the assistant. Nothing of it reaches the apps connected to sel (MCP).',
    privateOff: 'No longer hidden from the assistant.',
    privateFailed: 'Could not change "Hide from the assistant".',
    projectPrivate: 'Project hidden from the assistant (MCP)'
  },
  'pt-BR': {
    private: 'Esconder do assistente (MCP)',
    privateWhy: {
      self: 'Escondido do assistente: nada disso chega aos apps conectados ao sel (MCP).',
      ancestor: 'Escondido do assistente: está dentro de uma nota que está.',
      project: 'Escondido do assistente: o projeto está.',
      source: 'Escondido do assistente: mostra um banco de dados que está.'
    },
    privateOn: 'Escondido do assistente. Nada disso chega aos apps conectados ao sel (MCP).',
    privateOff: 'Não está mais escondido do assistente.',
    privateFailed: 'Não foi possível mudar "Esconder do assistente".',
    projectPrivate: 'Projeto escondido do assistente (MCP)'
  }
}
