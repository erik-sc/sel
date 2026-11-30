/**
 * The colour a window is created with, so the frame the OS shows before the renderer has painted
 * already matches the page (no white flash). It mirrors `--wall-base`, the grouped grey ground behind the
 * page, from the renderer's styles/tokens.css. Since 1.0.0 the tokens are not user-editable, so a
 * stored `appearance` setting no longer changes it. Free of Electron imports so it can be
 * unit-tested.
 */

const DEFAULTS = { light: '#f2f2f7', dark: '#000000' } as const

/** @param dark whether the window is about to render the dark theme */
export function windowBackground(dark: boolean): string {
  return DEFAULTS[dark ? 'dark' : 'light']
}
