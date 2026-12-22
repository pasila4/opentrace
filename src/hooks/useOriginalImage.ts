import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'

import { errorMessage, originalImage } from '@/lib/api'

interface Loaded {
  imageId: number
  url: string
}

/**
 * An object URL for the original of image `imageId`, or `null` until it has arrived. Change
 * `imageId` whenever a different image is loaded and the original is fetched again.
 */
export function useOriginalImage(imageId: number | null): string | null {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const currentUrl = useRef<string | null>(null)

  useEffect(() => {
    if (imageId === null) return
    let stale = false
    originalImage(imageId)
      .then((blob) => {
        // No blob: a newer image is already loaded, and its own trace will ask again.
        if (stale || blob === null) return
        if (currentUrl.current !== null) URL.revokeObjectURL(currentUrl.current)
        const url = URL.createObjectURL(blob)
        currentUrl.current = url
        setLoaded({ imageId, url })
      })
      .catch((reason: unknown) => {
        if (!stale) toast.error(`The original image could not be shown. ${errorMessage(reason)}`)
      })
    return () => {
      stale = true
    }
  }, [imageId])

  useEffect(
    () => () => {
      if (currentUrl.current !== null) URL.revokeObjectURL(currentUrl.current)
    },
    [],
  )

  // Never pair the previous image's original with the new image's vector.
  return loaded !== null && loaded.imageId === imageId ? loaded.url : null
}
