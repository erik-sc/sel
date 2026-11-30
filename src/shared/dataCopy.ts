// The words of the start-up whose database does not open, in English and in Brazilian Portuguese
// (native dialogs of the main process), and the language rule the export's words share
// (./transferCopy.ts). Pure: no Electron, no DOM.

export type DataLocale = 'en' | 'pt-BR'

/** The stored language when it is one of the two (the AI's answer language, until 1.0.0), else the system's. */
export function dataLocale(stored: unknown, systemLocale: string | undefined): DataLocale {
  if (stored === 'pt-BR' || stored === 'en') return stored
  return typeof systemLocale === 'string' && /^pt\b/i.test(systemLocale) ? 'pt-BR' : 'en'
}

export interface DataCopy {
  couldNotOpen: string
  /** The database is damaged: where it is, kept as it was. */
  damaged: (file: string) => string
  /** The same, and where the copy made before 1.0.0 is. */
  damagedWithCopy: (file: string, copy: string) => string
  showTheFolder: string
  quit: string
  newerTitle: string
  newerDetail: string
  otherDetail: (reason: string, folder: string) => string
}

export const DATA_COPY: Record<DataLocale, DataCopy> = {
  en: {
    couldNotOpen: 'sel could not open its database.',
    damaged: (file) => `The file looks damaged. Nothing was deleted: it is here, as it was.\n\n${file}`,
    damagedWithCopy: (file, copy) =>
      `The file looks damaged. Nothing was deleted: it is here, as it was.\n\n${file}\n\nA copy of your notes from before sel 1.0.0 is next to it. To go back to it, quit sel, keep the damaged file somewhere else and rename the copy to sel.db.\n\n${copy}`,
    showTheFolder: 'Show the folder',
    quit: 'Quit',
    newerTitle: 'This database was written by a newer version of sel.',
    newerDetail: 'Update sel to open it. Nothing was changed.',
    otherDetail: (reason, folder) =>
      `${reason}\n\nNothing was deleted. If another program is using the file, close it and start sel again. The file is in this folder:\n\n${folder}`
  },
  'pt-BR': {
    couldNotOpen: 'O sel não conseguiu abrir o banco de dados.',
    damaged: (file) => `O arquivo parece danificado. Nada foi apagado: ele está aqui, como estava.\n\n${file}`,
    damagedWithCopy: (file, copy) =>
      `O arquivo parece danificado. Nada foi apagado: ele está aqui, como estava.\n\n${file}\n\nUma cópia das suas notas de antes do sel 1.0.0 está ao lado. Para voltar a ela, feche o sel, guarde o arquivo danificado em outro lugar e renomeie a cópia para sel.db.\n\n${copy}`,
    showTheFolder: 'Mostrar a pasta',
    quit: 'Sair',
    newerTitle: 'Este banco de dados foi escrito por uma versão mais nova do sel.',
    newerDetail: 'Atualize o sel para abri-lo. Nada foi mudado.',
    otherDetail: (reason, folder) =>
      `${reason}\n\nNada foi apagado. Se outro programa estiver usando o arquivo, feche-o e abra o sel de novo. O arquivo está nesta pasta:\n\n${folder}`
  }
}
