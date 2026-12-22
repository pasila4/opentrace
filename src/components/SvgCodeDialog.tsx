import { Code, Copy } from 'lucide-react'
import { useMemo, useRef } from 'react'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatBytes } from '@/lib/bytes'
import { highlightSvg, type SvgTokenKind } from '@/lib/highlight'
import type { SvgStats } from '@/lib/stats'

const TOKEN_CLASS: Record<SvgTokenKind, string> = {
  punctuation: 'text-muted-foreground',
  tag: 'font-semibold text-foreground',
  attribute: 'text-secondary-foreground',
  value: 'text-foreground',
  color: 'font-semibold text-foreground',
  comment: 'italic text-muted-foreground',
  text: '',
}

/** The highlighted code. Tokenising happens only while the dialog is open, because this mounts with it. */
function HighlightedSvg({ svg }: { svg: string }) {
  const tokens = useMemo(() => highlightSvg(svg), [svg])
  return (
    <pre
      tabIndex={0}
      aria-label="SVG code"
      className="max-h-[65vh] min-w-0 overflow-auto rounded-md border bg-canvas p-4 font-mono text-xs leading-5 text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
    >
      <code>
        {tokens.map((token, index) =>
          token.kind === 'text' ? (
            token.text
          ) : (
            <span key={index} className={TOKEN_CLASS[token.kind]}>
              {token.text}
            </span>
          ),
        )}
      </code>
    </pre>
  )
}

interface SvgCodeDialogProps {
  /** The current SVG text: exactly what Save writes and Copy copies. */
  svg: string
  /** Size, paths and colours of `svg`. */
  stats: SvgStats
  onCopy: () => void
}

/** A button that opens the raw SVG code, syntax highlighted, in a dialog. */
export function SvgCodeDialog({ svg, stats, onCopy }: SvgCodeDialogProps) {
  // A closing dialog hands the focus back to this button. A tooltip opens on focus, so without
  // this it would pop up again over the export bar and stay until the focus moved elsewhere.
  // Focus that the user moves here with the keyboard still opens it.
  const focusReturning = useRef(false)
  const returnFocusQuietly = () => {
    focusReturning.current = true
    // The dialog moves the focus right after this handler; if it has nowhere to move it, forget.
    queueMicrotask(() => {
      focusReturning.current = false
    })
  }

  return (
    <Dialog>
      <Tooltip>
        <TooltipTrigger
          asChild
          onFocus={(event) => {
            // Radix leaves the tooltip closed when its trigger's focus event is prevented.
            if (focusReturning.current) event.preventDefault()
          }}
        >
          <DialogTrigger asChild>
            <Button variant="ghost" size="sm">
              <Code aria-hidden />
              View code
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent>Show the SVG code that will be exported</TooltipContent>
      </Tooltip>
      <DialogContent className="max-w-4xl" onCloseAutoFocus={returnFocusQuietly}>
        <DialogHeader>
          <DialogTitle>SVG code</DialogTitle>
          <DialogDescription className="font-mono text-xs">
            {formatBytes(stats.bytes)} · {stats.paths} {stats.paths === 1 ? 'path' : 'paths'} · {stats.colors}{' '}
            {stats.colors === 1 ? 'colour' : 'colours'}
          </DialogDescription>
        </DialogHeader>
        <HighlightedSvg svg={svg} />
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onCopy}>
            <Copy aria-hidden />
            Copy code
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
