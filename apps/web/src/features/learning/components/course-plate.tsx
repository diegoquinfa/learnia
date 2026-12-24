import { cn } from '#/shared/lib/utils'
import { COVER_PALETTE, type CoverColor } from '#/shared/ui/course-cover'
import { contourPath, foldRings, ringOf, type Ring } from '../lib/course-rings'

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
  lit = null,
  onPoint,
  onPick,
  morph = false,
  className,
  artClassName = 'inset-[8%]',
}: {
  course: { id: string; coverColor: CoverColor }
  rings: Ring[]
  /** Small plates share rings between lessons to stay legible. */
  maxRings?: number
  /** Lesson index to single out. */
  lit?: number | null
  /** Pointer shortcuts for a plate used as a map; every lesson also needs a real link nearby. */
  onPoint?: (lesson: number | null) => void
  onPick?: (lesson: number) => void
  /** Travels between pages; at most one plate per course and page. */
  morph?: boolean
  className?: string
  artClassName?: string
}) {
  const path = contourPath(course.id)
  const shown = foldRings(rings, maxRings)
  const litRing = lit === null ? -1 : ringOf(lit, rings.length, maxRings)
  const lessonOf = (ring: number) =>
    rings.findIndex((_, lesson) => ringOf(lesson, rings.length, maxRings) === ring)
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
        {/* Outermost first, so each ring takes the pointer over the ones around it. */}
        {shown
          .map((ring, index) => (
            <path
              // Rings never reorder.
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              onMouseEnter={() => onPoint?.(lessonOf(index))}
              onMouseLeave={() => onPoint?.(null)}
              onClick={() => onPick?.(lessonOf(index))}
              d={path}
              vectorEffect="non-scaling-stroke"
              className={cn(
                'ring-contour',
                // On small screens the plate is a banner, not a map.
                onPick && 'pointer-events-none lg:cursor-pointer lg:[pointer-events:all]',
                STROKE[ring],
                litRing === index && 'stroke-signal stroke-2',
                litRing !== -1 && litRing !== index && 'opacity-40',
              )}
              style={{ '--ring': (index + 1) / shown.length } as React.CSSProperties}
            />
          ))
          .toReversed()}
      </svg>
    </div>
  )
}
