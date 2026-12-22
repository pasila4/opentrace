/** Byte counts as text. Every size the app shows goes through here, so they all read alike. */

export const KILOBYTE = 1024
export const MEGABYTE = 1024 * KILOBYTE

/** A byte count as `B`, `KB` or `MB` (1024-based), with one decimal above bytes. */
export function formatBytes(bytes: number): string {
  if (bytes < KILOBYTE) return `${bytes} B`
  const kilobytes = bytes / KILOBYTE
  // Compare the rounded value so 1023.96 KB reads as 1.0 MB, not 1024.0 KB.
  if (Number(kilobytes.toFixed(1)) < KILOBYTE) return `${kilobytes.toFixed(1)} KB`
  return `${(bytes / MEGABYTE).toFixed(1)} MB`
}
