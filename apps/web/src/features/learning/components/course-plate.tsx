import { cn } from '#/shared/lib/utils'
import { COVER_PALETTE, type CoverColor } from '#/shared/ui/course-cover'
import { contourPath, foldRings, type Ring } from '../lib/course-rings'

const STROKE: Record<Ring, string> = {
  done: 'stroke-ink',
  next: 'stroke-signal',
  todo: 'stroke-ink/20',
}

/**
 * The course cover: a relief of its own with one ring per lesson, inked as lessons are completed.
 * Decorative: the title and the progress numbers must appear as text next to it.
 */
export function CoursePlate({
  course,
  rings,
  maxRings = 40,
  morph = false,
  className,
  artClassName = 'inset-[8%]',
}: {
  course: { id: string; coverColor: CoverColor }
  rings: Ring[]
  /** Small plates share rings between lessons to stay legible. */
  maxRings?: number
  /** Travels between pages; at most one plate per course and page. */
  morph?: boolean
  className?: string
  artClassName?: string
}) {
  const path = contourPath(course.id)
  const shown = foldRings(rings, maxRings)
  return (
    <div
      aria-hidden
      className={cn('relative shrink-0 overflow-hidden', className)}
      style={{
        backgroundColor: COVER_PALETTE[course.coverColor],
        viewTransitionName: morph ? `course-${course.id}` : undefined,
      }}
    >
      <svg viewBox="-500 -500 1000 1000" className={cn('absolute fill-none', artClassName)}>
        {shown.map((ring, index) => (
          <path
            // Rings never reorder.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            d={path}
            vectorEffect="non-scaling-stroke"
            className={cn('ring-contour', STROKE[ring])}
            style={{ '--ring': (index + 1) / shown.length } as React.CSSProperties}
          />
        ))}
      </svg>
    </div>
  )
}
