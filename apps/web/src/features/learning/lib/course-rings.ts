import type { Step } from './outline'

export type Ring = 'done' | 'next' | 'todo'

/** One ring per lesson, first lesson at the center. */
export function courseRings(lessonsDone: boolean[], next: Step | null): Ring[] {
  // The API picks the first unfinished lesson as the next one.
  const nextIndex = next?.kind === 'lesson' ? lessonsDone.indexOf(false) : -1
  return lessonsDone.map((done, index) => (done ? 'done' : index === nextIndex ? 'next' : 'todo'))
}

/** The ring that holds a lesson once the course is folded into at most `max` rings. */
export function ringOf(lesson: number, lessons: number, max: number): number {
  return lessons <= max ? lesson : Math.floor((lesson * max) / lessons)
}

/** Shares rings between neighbouring lessons; a shared ring is done when all of its lessons are. */
export function foldRings(rings: Ring[], max: number): Ring[] {
  if (rings.length <= max) return rings
  return Array.from({ length: max }, (_, index) => {
    const shared = rings.filter((_ring, lesson) => ringOf(lesson, rings.length, max) === index)
    if (shared.includes('next')) return 'next'
    return shared.every((ring) => ring === 'done') ? 'done' : 'todo'
  })
}

const POINTS = 40

/** A closed organic outline, at most 500 units from the origin, always the same for a seed. */
export function contourPath(seed: string): string {
  let hash = 2166136261
  for (const char of seed) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  const random = () => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822519) + 1
    return ((hash ^ (hash >>> 13)) >>> 0) / 2 ** 32
  }
  // Gentle waves: rings of this shape can turn against each other without crossing.
  const waves = [2, 3, 5].map((lobes) => ({
    lobes,
    height: (0.12 + random() * 0.12) / lobes,
    phase: random() * Math.PI * 2,
  }))
  const reach = 1 + waves.reduce((sum, wave) => sum + wave.height, 0)
  const point = (index: number) => {
    const angle = (index / POINTS) * Math.PI * 2
    const wobble = waves.reduce(
      (sum, wave) => sum + wave.height * Math.cos(wave.lobes * angle + wave.phase),
      1,
    )
    const radius = (500 * wobble) / reach
    return [Math.round(radius * Math.cos(angle)), Math.round(radius * Math.sin(angle))] as const
  }
  const middle = (index: number) => {
    const [ax, ay] = point(index)
    const [bx, by] = point(index + 1)
    return `${(ax + bx) / 2} ${(ay + by) / 2}`
  }
  const curves = Array.from({ length: POINTS }, (_, index) => {
    const [x, y] = point(index + 1)
    return `Q${x} ${y} ${middle(index + 1)}`
  })
  return `M${middle(0)}${curves.join('')}Z`
}
