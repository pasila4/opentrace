/** Getting the current SVG out of the app: to a file through the native save dialog, or to the clipboard. */
import { invoke } from '@tauri-apps/api/core'
import { writeText } from '@tauri-apps/plugin-clipboard-manager'
import { save } from '@tauri-apps/plugin-dialog'

/** The file name suggested when saving the trace of the image called `name`: `logo.png` gives `logo.svg`. */
export function svgFileName(name: string): string {
  const trimmed = name.trim()
  if (trimmed === '') return 'untitled.svg'
  const dot = trimmed.lastIndexOf('.')
  // A dot at position 0 starts a hidden file's name; it does not start an extension.
  const stem = dot > 0 ? trimmed.slice(0, dot) : trimmed
  return `${stem}.svg`
}

/** `path` with `.svg` appended unless it already ends in it. Some save dialogs return the name as typed. */
export function withSvgExtension(path: string): string {
  return /\.svg$/i.test(path) ? path : `${path}.svg`
}

/**
 * Asks where to save through the native dialog, suggesting `<name>.svg`, then writes `svg` there.
 * Resolves to the chosen path, or `null` when the user cancels. Rejects with a message to show the user.
 */
export async function saveSvg(name: string, svg: string): Promise<string | null> {
  const path = await save({
    defaultPath: svgFileName(name),
    filters: [{ name: 'SVG', extensions: ['svg'] }],
  })
  if (path === null) return null
  const target = withSvgExtension(path)
  await invoke('save_file', { path: target, contents: svg })
  return target
}

/** Puts the SVG code on the system clipboard as text. */
export function copySvg(svg: string): Promise<void> {
  return writeText(svg)
}
