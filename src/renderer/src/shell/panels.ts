// Showing and hiding the sidebar, the same from a shortcut, the menu or a button.
import { toggleSidebar } from '@/store/ui'

export function showOrHideSidebar(): void {
  toggleSidebar()
}
