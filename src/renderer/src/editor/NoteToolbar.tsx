import { useEffect, useState } from 'react'
import type { JSX, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from '@/ui/Button'
import { Heading, SubPage, TableGrid, TaskList, TextStyle } from '@/ui/icons'
import { NOTE_TOOLS_ID } from '@/shell/TopBar'
import type { ToolbarInsert } from './blockTypes'
import { useEditor } from './context'

const TOOLS: { kind: ToolbarInsert; label: string; icon: ReactNode }[] = [
  { kind: 'text', label: 'Texto', icon: <TextStyle size={18} /> },
  { kind: 'heading', label: 'Título', icon: <Heading size={18} /> },
  { kind: 'tasks', label: 'Lista de tarefas', icon: <TaskList size={18} /> },
  { kind: 'table', label: 'Tabela', icon: <TableGrid size={18} /> },
  { kind: 'subpage', label: 'Subpágina', icon: <SubPage size={18} /> }
]

/**
 * The note's toolbar, at the right of the top bar as in Notes: text, heading, task list, table,
 * sub-page. Each inserts where the caret is, or at the end of the note.
 */
export function NoteToolbar(): JSX.Element | null {
  const { ctrl } = useEditor()
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useEffect(() => setSlot(document.getElementById(NOTE_TOOLS_ID)), [])
  if (!slot) return null
  return createPortal(
    <div className="note-toolbar" role="toolbar" aria-label="Inserir">
      {TOOLS.map((tool) => (
        <IconButton
          key={tool.kind}
          label={tool.label}
          // Keeps the caret where it is: the insert goes after the block being edited.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => ctrl.insertFromToolbar(tool.kind)}
        >
          {tool.icon}
        </IconButton>
      ))}
    </div>,
    slot
  )
}
