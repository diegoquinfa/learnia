import { cn } from '#/shared/lib/utils'

export const COVER_COLORS = [
  'ink',
  'signal',
  'sand',
  'moss',
  'clay',
  'ocean',
] as const
export type CoverColor = (typeof COVER_COLORS)[number]

// The only raw colors outside styles.css (DESIGN.md, Color).
export const COVER_PALETTE: Record<CoverColor, string> = {
  ink: '#22221f',
  signal: '#2d2547',
  sand: '#3a3222',
  moss: '#24331f',
  clay: '#412620',
  ocean: '#1b3140',
}

/** Decorative. Size it with `className`; the title must appear as text next to it. */
export function CourseCover({
  color = 'ink',
  title,
  className,
}: {
  color?: CoverColor
  title: string
  className?: string
}) {
  return (
    <div
      aria-hidden
      className={cn(
        'label-mono flex size-14 shrink-0 items-end p-2 text-soft',
        className,
      )}
      style={{ backgroundColor: COVER_PALETTE[color] }}
    >
      {Array.from(title.trim())[0]}
    </div>
  )
}
