/** Image file extensions the app opens, lower case. */
export const SUPPORTED_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'] as const

/** The last segment of a macOS or Windows path. */
export function fileName(path: string): string {
  const segments = path.split(/[\\/]/).filter((segment) => segment !== '')
  return segments.length > 0 ? segments[segments.length - 1] : path
}
