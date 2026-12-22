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
  /** True when any pixel of the original is not fully opaque. */
  hasTransparency: boolean
  /** False when the image is over 2048 px on its longest side, too large for the 2x upscale. */
  canUpscale: boolean
}

/**
 * What the backend measured. Size, paths and colours are not read from here: they are worked out
 * from the SVG text (see `svgStats`), so they also follow palette edits.
 */
export interface TraceStats {
  /** How long the trace took, in milliseconds. */
  traceMs: number
}

/** What background removal did for a trace. Mirrors `Background` in `src-tauri/src/vectorizer.rs`. */
export type BackgroundOutcome =
  /** The settings did not ask for removal. */
  | { status: 'notRequested' }
  /** The backdrop was cleared: its colour as `#RRGGBB`, and the tolerance used, asked for or measured. */
  | { status: 'removed'; color: string; tolerance: number }
  /** The image has transparency of its own, so it was left as it is. */
  | { status: 'alreadyTransparent' }
  /** The border of the image has no dominant colour, so there is no flat backdrop to remove. */
  | { status: 'notFound' }

export interface TraceResult {
  svg: string
  stats: TraceStats
  image: ImageMeta
  /** True when the image was over 4096 px on its longest side and a reduced copy was traced. */
  downscaled: boolean
  background: BackgroundOutcome
}

/**
 * Decodes the image at `path` and keeps it in backend state under the caller's number `imageId`.
 * Rejects with a message to show the user.
 */
export function loadImage(path: string, imageId: number): Promise<ImageMeta> {
  return invoke<ImageMeta>('load_image', { path, imageId })
}

/**
 * Takes the image on the system clipboard as the loaded image, under the caller's number
 * `imageId`. Rejects with a message to show the user when the clipboard holds no image.
 */
export function pasteImage(imageId: number): Promise<ImageMeta> {
  return invoke<ImageMeta>('paste_image', { imageId })
}

export interface TraceOptions {
  /** Redo the whole trace instead of reusing work cached from the previous one. */
  fresh?: boolean
}

/** Traces the loaded image. Rejects with a message to show the user. */
export function traceImage(settings: TraceSettings, options: TraceOptions = {}): Promise<TraceResult> {
  return invoke<TraceResult>('trace', { settings, fresh: options.fresh ?? false })
}

/**
 * Image `imageId` as the tracer sees it, as a PNG. It comes straight from backend state, so it
 * works the same for an image that never had a file path. Resolves to `null` when the backend
 * has moved on to a newer image.
 */
export async function originalImage(imageId: number): Promise<Blob | null> {
  const bytes = await invoke<ArrayBuffer>('original_image', { imageId })
  return bytes.byteLength === 0 ? null : new Blob([bytes], { type: 'image/png' })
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
