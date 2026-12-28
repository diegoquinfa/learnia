import { m } from '@learnia/i18n/messages'
import { useState } from 'react'
import { cn } from '#/shared/lib/utils'
import { buttonVariants } from './button'

// `https:host` is relative on an https page and another site on an http one: try both.
const OWN = ['https://own.invalid', 'http://own.invalid']

/** The other site an image could be fetched from; empty for an image of this one. */
export function externalHost(src: string) {
  try {
    // Parsed as the browser does: `//host` and `/\host` also leave this site.
    const urls = OWN.map((own) => new URL(src, own))
    return urls.find(({ host }) => host !== 'own.invalid')?.host ?? ''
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
