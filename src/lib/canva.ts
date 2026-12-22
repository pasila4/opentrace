/**
 * Whether an SVG suits Canva. Canva is reported to let the user recolour an uploaded SVG only
 * when it has five colours or fewer, and it lists 3 MB as the largest SVG it accepts. Both are
 * outside this app's control, so the wording says what to expect and promises nothing.
 */

import { formatBytes, MEGABYTE } from '@/lib/bytes'

/** The most colours an SVG may have and still be fully recolourable in Canva. */
export const CANVA_MAX_COLORS = 5
/** The largest SVG file Canva accepts, in megabytes. */
const CANVA_MAX_MEGABYTES = 3
const CANVA_MAX_BYTES = CANVA_MAX_MEGABYTES * MEGABYTE

export interface CanvaCheck {
  /** The SVG has five colours or fewer. */
  friendly: boolean
  /** The badge text. */
  label: string
  /** One sentence on what the colour count means in Canva. */
  detail: string
  /** A warning about the file size, or `null` when the SVG is no larger than Canva accepts. */
  sizeWarning: string | null
}

/** Checks the colour count and size of an SVG (see `svgStats`) against Canva's limits. */
export function canvaCheck({ colors, bytes }: { colors: number; bytes: number }): CanvaCheck {
  const friendly = colors <= CANVA_MAX_COLORS
  return {
    friendly,
    label: friendly
      ? `Canva-friendly: ${colors}/${CANVA_MAX_COLORS} colours`
      : `${colors} colours, over Canva's ${CANVA_MAX_COLORS}`,
    detail: friendly
      ? 'Canva is a popular online design tool. With five colours or fewer, Canva should let you change every colour of this file after you upload it.'
      : `Canva is a popular online design tool. It may not let you change the colours of a file with more than ${CANVA_MAX_COLORS}.`,
    sizeWarning:
      bytes > CANVA_MAX_BYTES
        ? `This SVG is ${formatBytes(bytes)}. Canva may refuse uploads over ${CANVA_MAX_MEGABYTES} MB.`
        : null,
  }
}
