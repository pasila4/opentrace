import { Check, Merge, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'

import { HelpLabel } from '@/components/HelpLabel'
import { Button } from '@/components/ui/button'
import { Toggle } from '@/components/ui/toggle'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { PaletteColor } from '@/lib/palette'
import type { RecolorEdit } from '@/lib/paletteEdits'

interface PaletteInspectorProps {
  /** Colours of the SVG with the finished edits applied. */
  palette: PaletteColor[]
  /** The recolour being picked right now, if any. */
  draft: RecolorEdit | null
  /** The colour input opened on `from` now shows `to`. */
  onPreviewRecolor: (from: string, to: string) => void
  /** The colour input was left: keep the previewed recolour. */
  onCommitRecolor: () => void
  onDelete: (color: string) => void
  /** Give every path of `from` the colour `into`. */
  onMerge: (from: string, into: string) => void
  /** Notes about the palette as a whole, shown between the heading and the colour list. */
  children?: ReactNode
}

/** Lists every colour of the vector and lets the user recolour, delete or merge them. */
export function PaletteInspector({
  palette,
  draft,
  onPreviewRecolor,
  onCommitRecolor,
  onDelete,
  onMerge,
  children,
}: PaletteInspectorProps) {
  const [selected, setSelected] = useState<string[]>([])

  // A swatch keeps its row while its colour is being picked, so the colour input stays open;
  // the row shows the colour picked so far.
  const rows = palette.map((color) => ({
    key: color.hex,
    hex: draft !== null && draft.from === color.hex ? draft.to : color.hex,
    paths: color.paths,
  }))
  const shown = new Set(rows.map((row) => row.hex))
  const marked = selected.filter((hex) => shown.has(hex))
  const [mergeInto, mergeFrom] = marked

  const toggle = (hex: string) => {
    onCommitRecolor()
    // Two colours at most: marking a third lets go of the oldest.
    setSelected(marked.includes(hex) ? marked.filter((other) => other !== hex) : [...marked, hex].slice(-2))
  }

  const merge = () => {
    if (mergeInto === undefined || mergeFrom === undefined) return
    onMerge(mergeFrom, mergeInto)
    setSelected([])
  }

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-l bg-background" aria-label="Palette inspector">
      <div className="flex h-10 shrink-0 items-center justify-between border-b px-3">
        <h2>
          <HelpLabel
            label="Palette"
            tooltip="Every colour used in your result. Here you can change the colours without tracing again."
            points={[
              { term: 'Coloured square', text: 'Click it to pick a new colour. Every shape of that colour changes.' },
              { term: 'Code beside it', text: 'The exact name of the colour: a # sign and six letters or digits. You can type it into Canva and other design tools.' },
              { term: 'Paths', text: 'How many separate shapes use the colour.' },
              { term: 'Tick', text: 'Tick two colours, then press Merge selected, to turn them into one colour.' },
              { term: 'Bin', text: 'Deletes the colour and every shape that uses it.' },
            ]}
          />
        </h2>
        <span className="font-mono text-xs text-muted-foreground">
          {shown.size} {shown.size === 1 ? 'colour' : 'colours'}
        </span>
      </div>

      {children}

      {rows.length === 0 ? (
        <p className="min-h-0 flex-1 p-3 text-xs text-muted-foreground">No colours left in the vector.</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-muted/50">
              <Tooltip>
                <TooltipTrigger asChild>
                  {/* The border is the control grey, which shows on both themes whatever the swatch colour. */}
                  <input
                    type="color"
                    value={row.hex.toLowerCase()}
                    onChange={(event) => onPreviewRecolor(row.key, event.target.value)}
                    onBlur={onCommitRecolor}
                    aria-label={`Recolour ${row.hex}`}
                    className="h-6 w-6 shrink-0 cursor-pointer appearance-none rounded border border-control bg-transparent p-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring [&::-moz-color-swatch]:rounded-sm [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:rounded-sm [&::-webkit-color-swatch]:border-0"
                  />
                </TooltipTrigger>
                <TooltipContent>Click to pick a new colour. Every shape of this colour changes.</TooltipContent>
              </Tooltip>
              <span className="font-mono text-xs text-foreground">{row.hex}</span>
              <span className="ml-auto font-mono text-xs text-muted-foreground">
                {row.paths} {row.paths === 1 ? 'path' : 'paths'}
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Toggle
                    size="sm"
                    className="h-6 min-w-6 px-1 aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary-hover"
                    pressed={marked.includes(row.hex)}
                    onPressedChange={() => toggle(row.hex)}
                    aria-label={`Select ${row.hex} for merging`}
                  >
                    <Check aria-hidden />
                  </Toggle>
                </TooltipTrigger>
                <TooltipContent>Tick two colours, then press Merge selected to turn them into one</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive-text"
                    onClick={() => onDelete(row.hex)}
                    aria-label={`Delete ${row.hex}`}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Delete this colour and every shape that uses it</TooltipContent>
              </Tooltip>
            </li>
          ))}
        </ul>
      )}

      <div className="shrink-0 space-y-1.5 border-t p-3">
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          disabled={mergeFrom === undefined}
          onClick={merge}
        >
          <Merge aria-hidden />
          Merge selected
        </Button>
        <p className="text-xs text-muted-foreground">
          {mergeInto !== undefined && mergeFrom !== undefined ? (
            <>
              <span className="font-mono">{mergeFrom}</span> becomes <span className="font-mono">{mergeInto}</span>.
            </>
          ) : (
            'Select two colours to merge. Both take the colour you selected first.'
          )}
        </p>
      </div>
    </aside>
  )
}
