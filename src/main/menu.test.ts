/**
 * The menu bar as main builds it from the command specs (src/shared/commands.ts): every item, its
 * shortcut and the separators, on Windows and Linux and on macOS. Electron is replaced by a recorder.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

const built = vi.hoisted(() => ({ template: [] as unknown[] }))

vi.mock('electron', () => ({
  app: { name: 'sel', isPackaged: false },
  BrowserWindow: class {},
  Menu: {
    buildFromTemplate: (template: unknown[]) => {
      built.template = template
      return template
    },
    setApplicationMenu: () => undefined
  }
}))

interface Item {
  label?: string
  role?: string
  type?: string
  accelerator?: string
  visible?: boolean
  submenu?: Item[]
}

/** A menu as lines: `label (keys)`, a role by name, `—` for a separator; a hidden item ends in `, hidden`. */
function lines(items: Item[]): string[] {
  return items.map((item) =>
    item.type === 'separator'
      ? '—'
      : item.role
        ? `[${item.role}]${item.accelerator ? ` (${item.accelerator})` : ''}`
        : `${item.label}${item.accelerator ? ` (${item.accelerator})` : ''}${item.visible === false ? ', hidden' : ''}`
  )
}

async function menuOn(platform: NodeJS.Platform): Promise<Record<string, string[]>> {
  const original = process.platform
  Object.defineProperty(process, 'platform', { value: platform })
  try {
    vi.resetModules()
    const { buildMenu } = await import('./menu')
    buildMenu()
  } finally {
    Object.defineProperty(process, 'platform', { value: original })
  }
  return Object.fromEntries((built.template as Item[]).map((menu) => [menu.label, lines(menu.submenu ?? [])]))
}

afterEach(() => vi.resetModules())

const VIEW = [
  'Paleta de comandos… (CmdOrCtrl+K)',
  '—',
  'Início (CmdOrCtrl+Alt+H)',
  'Hoje (CmdOrCtrl+Alt+T)',
  'Calendário (CmdOrCtrl+Alt+C)',
  'Tarefas (CmdOrCtrl+Alt+K)',
  'Nova tarefa… (CmdOrCtrl+Alt+A)',
  '—',
  'Mostrar/ocultar barra lateral (CmdOrCtrl+\\)',
  'Alternar tema claro/escuro (CmdOrCtrl+Shift+L)',
  '—',
  'Voltar (Alt+Left)',
  'Avançar (Alt+Right)',
  '—',
  'Próxima aba (Control+Tab)',
  'Aba anterior (Control+Shift+Tab)',
  '—',
  '[reload]',
  '[forceReload]',
  '[toggleDevTools]',
  '—',
  // Remembered per device (zoom.ts); the hidden ones are the other keys that mean the same.
  'Tamanho real (CmdOrCtrl+0)',
  'Tamanho real (CmdOrCtrl+num0), hidden',
  'Aumentar (CmdOrCtrl+Plus)',
  'Aumentar (CmdOrCtrl+=), hidden',
  'Aumentar (CmdOrCtrl+numadd), hidden',
  'Diminuir (CmdOrCtrl+-)',
  'Diminuir (CmdOrCtrl+numsub), hidden',
  '—',
  '[togglefullscreen]'
]

const EDIT = [
  '[undo]',
  '[redo]',
  '—',
  '[cut]',
  '[copy]',
  '[paste]',
  '[pasteAndMatchStyle]',
  '[delete]',
  '—',
  '[selectAll]',
  '—',
  'Buscar na nota… (CmdOrCtrl+F)'
]

const HELP = ['Atalhos de teclado (CmdOrCtrl+/)']

describe('the menu bar', () => {
  it('on Windows and Linux', async () => {
    expect(await menuOn('win32')).toEqual({
      Arquivo: [
        'Nova nota (CmdOrCtrl+N)',
        'Nova aba (CmdOrCtrl+T)',
        '—',
        'Buscar… (CmdOrCtrl+P)',
        '—',
        'Fechar aba (CmdOrCtrl+W)',
        '—',
        'Ajustes… (CmdOrCtrl+,)',
        '—',
        '[quit]'
      ],
      Editar: EDIT,
      Exibir: VIEW,
      Janela: ['[minimize]'],
      Ajuda: HELP
    })
  })

  it('on macOS, with Settings in the application menu and its own Back and Forward keys', async () => {
    const menu = await menuOn('darwin')
    expect(menu.sel).toEqual([
      '[about]',
      '—',
      'Ajustes… (CmdOrCtrl+,)',
      '—',
      '[services]',
      '—',
      '[hide]',
      '[hideOthers]',
      '[unhide]',
      '—',
      '[quit]'
    ])
    expect(menu.Arquivo).toEqual([
      'Nova nota (CmdOrCtrl+N)',
      'Nova aba (CmdOrCtrl+T)',
      '—',
      'Buscar… (CmdOrCtrl+P)',
      '—',
      'Fechar aba (CmdOrCtrl+W)',
      '[close] (Cmd+Shift+W)'
    ])
    expect(menu.Editar).toEqual(EDIT)
    expect(menu.Exibir).toEqual(
      VIEW.map((line) => line.replace('Voltar (Alt+Left)', 'Voltar (Cmd+[)').replace('Avançar (Alt+Right)', 'Avançar (Cmd+])'))
    )
    expect(menu.Janela).toEqual(['[minimize]', '[zoom]', '—', '[front]'])
    expect(menu.Ajuda).toEqual(HELP)
  })
})
