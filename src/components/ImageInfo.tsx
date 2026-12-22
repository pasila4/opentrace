import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ImageMeta } from '@/lib/api'
import { formatBytes } from '@/lib/bytes'
import { downscaleNotice, formatDimensions, transparencyLabel } from '@/lib/imageInfo'

interface ImageInfoProps {
  image: ImageMeta
  /** True when the image was too large and a reduced copy was traced. */
  downscaled: boolean
}

/** Monospace readouts about the original image: pixel dimensions, file size and transparency. */
export function ImageInfo({ image, downscaled }: ImageInfoProps) {
  return (
    <dl className="flex shrink-0 items-center gap-3 font-mono text-xs text-muted-foreground">
      <div>
        <dt className="sr-only">Dimensions</dt>
        <dd>{formatDimensions(image)}</dd>
      </div>
      <div>
        <dt className="sr-only">File size</dt>
        <dd>{formatBytes(image.fileSize)}</dd>
      </div>
      <div>
        <dt className="sr-only">Transparency</dt>
        <dd>{transparencyLabel(image.hasTransparency)}</dd>
      </div>
      {downscaled && (
        <div>
          <dt className="sr-only">Notice</dt>
          <dd>
            <Tooltip>
              <TooltipTrigger asChild>
                <Badge
                  variant="outline"
                  tabIndex={0}
                  className="border-warning/50 font-mono font-normal text-warning-text"
                >
                  Traced at reduced size
                </Badge>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs">{downscaleNotice(image)}</TooltipContent>
            </Tooltip>
          </dd>
        </div>
      )}
    </dl>
  )
}
