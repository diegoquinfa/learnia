import { m } from '@learnia/i18n/messages'
import { useState } from 'react'
import { cn } from '#/shared/lib/utils'
import { buttonVariants } from './button'

const OWN = 'https://own.invalid'

/** The other site an image would be fetched from; empty for an image of this one. */
export function externalHost(src: string) {
  try {
    // Parsed as the browser does: `//host` and `/\host` also leave this site.
    const url = new URL(src, OWN)
    return url.origin === OWN ? '' : url.host
  } catch {
    return ''
  }
}

// Stable, so a later render never takes the focus again.
const focus = (image: HTMLImageElement | null) => image?.focus({ preventScroll: true })

/** An external image waits for a click: loading it tells its host who is reading. */
export function MarkdownImage({ src, alt, title }: { src: string; alt?: string; title?: string }) {
  const [allowed, setAllowed] = useState<string>()
  const host = externalHost(src)
  if (host && allowed !== src) {
    return (
      <button
        type="button"
        // The label is drawn by CSS: as text it would shift the passages the tutor points at.
        aria-label={[alt, m.common_load_image({ host })].filter(Boolean).join(' - ')}
        className={cn(
          buttonVariants({ variant: 'outline' }),
          'h-auto min-h-11 max-w-full shrink py-2 text-left wrap-anywhere whitespace-normal before:content-[attr(aria-label)]',
        )}
        onClick={() => setAllowed(src)}
      />
    )
  }
  return (
    <img
      src={src}
      alt={alt ?? ''}
      title={title}
      loading="lazy"
      // The click removed the focused button, so the image takes its place.
      {...(host && { ref: focus, tabIndex: -1, referrerPolicy: 'no-referrer' })}
    />
  )
}
