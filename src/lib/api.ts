/** Typed wrappers around the backend commands and native dialogs. */
import { invoke } from '@tauri-apps/api/core'
import { open } from '@tauri-apps/plugin-dialog'

import { SUPPORTED_EXTENSIONS } from '@/lib/files'
import type { TraceSettings } from '@/lib/settings'

export interface ImageMeta {
  width: number
  height: number
  /** Size of the encoded file in bytes. */
  fileSize: number
}

export interface TraceStats {
  /** Size of the SVG text in bytes. */
  bytes: number
  paths: number
  /** Number of unique fill colours. */
  colors: number
  traceMs: number
}

export interface TraceResult {
  svg: string
  stats: TraceStats
  image: ImageMeta
}

/** Decodes the image at `path` and keeps it in backend state. Rejects with a message to show the user. */
export function loadImage(path: string): Promise<ImageMeta> {
  return invoke<ImageMeta>('load_image', { path })
}

export interface TraceOptions {
  /** Redo the whole trace instead of reusing work cached from the previous one. */
  fresh?: boolean
}

/** Traces the loaded image. Rejects with a message to show the user. */
export function traceImage(settings: TraceSettings, options: TraceOptions = {}): Promise<TraceResult> {
  return invoke<TraceResult>('trace', { settings, fresh: options.fresh ?? false })
}

/** Opens the native file picker. Resolves to `null` when the user cancels. */
export function pickImage(): Promise<string | null> {
  return open({
    multiple: false,
    directory: false,
    filters: [{ name: 'Images', extensions: [...SUPPORTED_EXTENSIONS] }],
  })
}

/** Turns whatever a rejected command threw into text for the user. */
export function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  return 'Something went wrong.'
}
