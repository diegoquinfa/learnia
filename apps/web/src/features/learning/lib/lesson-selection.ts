import { MAX_FOCUS_SELECTION, type LessonProjection, type TutorFocus } from '@learnia/domain'

/** A top-level child of the reader's Markdown root, as the browser shows it. */
export type Rendered = { tag: 'heading' | 'paragraph' | 'other'; text: string }

/** Where a rendered child sits in the projection; `block` only for a verified paragraph. */
export type Located = { section: number; block?: number }

/**
 * Reads the root's direct children only: headings nested in quotes or lists and the GFM
 * "Footnotes" heading are not projection headings.
 */
export function readRendered(
  children: Iterable<{ tagName: string; textContent: string | null }>,
): Rendered[] {
  return Array.from(children, ({ tagName, textContent }) => ({
    tag: /^H[1-6]$/.test(tagName) ? 'heading' : tagName === 'P' ? 'paragraph' : 'other',
    text: textContent ?? '',
  }))
}

/**
 * Pairs rendered children with projection ordinals, verified by text, never by substring.
 * Null when the headings disagree, so no passage can be named at all.
 */
export function alignPassages(
  projection: LessonProjection,
  rendered: Rendered[],
): Located[] | null {
  const { sections } = projection
  let section = 0
  const located: Located[] = []
  for (const item of rendered) {
    if (item.tag === 'heading') {
      section += 1
      if (sections[section]?.heading !== item.text) return null
    }
    located.push({ section })
  }
  if (section !== sections.length - 1) return null

  sections.forEach(({ blocks }, s) => {
    const shown = new Map<string, number[]>()
    rendered.forEach(({ tag, text }, i) => {
      if (tag === 'paragraph' && located[i]!.section === s)
        shown.set(text, [...(shown.get(text) ?? []), i])
    })
    const projected = new Map<string, number[]>()
    blocks.forEach(({ text }, b) => {
      if (text !== null) projected.set(text, [...(projected.get(text) ?? []), b])
    })
    // The k-th copy of a sentence maps to the k-th, only when both sides count the same.
    for (const [text, indexes] of projected) {
      const elements = shown.get(text) ?? []
      if (elements.length !== indexes.length) continue
      elements.forEach((element, k) => (located[element] = { section: s, block: indexes[k] }))
    }
  })
  return located
}

const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff
const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff
const splits = (text: string, at: number) =>
  at > 0 && at < text.length && isHigh(text.charCodeAt(at - 1)) && isLow(text.charCodeAt(at))

const hasContent = (projection: LessonProjection, section: number) =>
  (projection.sections[section]?.blocks.length ?? 0) > 0

export type Endpoint = { index: number; offset: number }

/**
 * The focus for a selection: its exact range inside one verified paragraph, otherwise the
 * explicit section that holds both ends (`exact: false`), otherwise nothing.
 */
export function pickFocus(
  projection: LessonProjection,
  located: Located[] | null,
  rendered: Rendered[],
  a: Endpoint,
  b: Endpoint,
): { focus: TutorFocus; exact: boolean; tooLong?: true } | null {
  const first = located?.[a.index]
  const last = located?.[b.index]
  if (!first || !last || first.section !== last.section) return null
  const { revision } = projection
  const { section, block } = first
  if (!hasContent(projection, section)) return null

  const text = rendered[a.index]?.text ?? ''
  const start = Math.min(a.offset, b.offset)
  const end = Math.max(a.offset, b.offset)
  const valid =
    block !== undefined &&
    a.index === b.index &&
    end <= text.length &&
    text.slice(start, end).trim() !== '' &&
    !splits(text, start) &&
    !splits(text, end)
  if (valid && end - start <= MAX_FOCUS_SELECTION) {
    return { focus: { kind: 'selection', revision, section, block, start, end }, exact: true }
  }
  const fallback = { focus: { kind: 'section', revision, section }, exact: false } as const
  // Only length stands between this selection and an exact passage: ask to shorten it.
  return valid ? { ...fallback, tooLong: true } : fallback
}

// Under the 64px top bar with room for the toolbar above the line.
const TOOLBAR_TOP = 120
// Above the 128px phone bottom bar with room for the toolbar below the line.
const TOOLBAR_BOTTOM = 184
// Gap kept from the viewport's sides, and the width the four actions need in one row
// (the longest locale's labels included, so the row never starts past the right edge).
const TOOLBAR_EDGE = 8
const TOOLBAR_ROOM = 360

/**
 * Toolbar lines relative to `origin` (the wrapper's viewport top): above the selection
 * and below its paragraph, clamped so the actions stay on screen.
 */
export function placeToolbar({
  rangeTop,
  blockBottom,
  origin,
  viewport,
  rangeLeft,
  originLeft,
  width,
  viewportWidth,
}: {
  rangeTop: number
  blockBottom: number
  origin: number
  viewport: number
  /** Horizontal viewport coordinates: the selection start and the wrapper's box. */
  rangeLeft: number
  originLeft: number
  width: number
  viewportWidth: number
}) {
  const min = Math.max(originLeft, TOOLBAR_EDGE)
  const max = Math.min(originLeft + width, viewportWidth - TOOLBAR_EDGE) - TOOLBAR_ROOM
  return {
    above: Math.max(rangeTop, TOOLBAR_TOP) - origin,
    below: Math.min(blockBottom, viewport - TOOLBAR_BOTTOM) - origin,
    // At the selection start, pulled back so the four actions fit; never left of the wrapper.
    left: Math.max(min, Math.min(rangeLeft, max)) - originLeft,
  }
}

/** The rendered child to show for a source; null when stale or not verifiable here. */
export function locateSource(
  projection: LessonProjection,
  located: Located[] | null,
  focus: TutorFocus,
): number | null {
  if (!located || focus.revision !== projection.revision) return null
  if (!hasContent(projection, focus.section)) return null
  if (focus.kind === 'selection') {
    const text = projection.sections[focus.section]?.blocks[focus.block]?.text
    if (text == null || focus.end > text.length) return null
    const index = located.findIndex(
      ({ section, block }) => section === focus.section && block === focus.block,
    )
    return index < 0 ? null : index
  }
  const index = located.findIndex(({ section }) => section === focus.section)
  return index < 0 ? null : index
}

/** Headings that get a section control: only sections with content. */
export function offeredSections(projection: LessonProjection, located: Located[] | null) {
  const offered: { index: number; section: number; heading: string }[] = []
  let previous = 0
  located?.forEach(({ section }, index) => {
    if (section !== previous && hasContent(projection, section)) {
      offered.push({ index, section, heading: projection.sections[section]!.heading ?? '' })
    }
    previous = section
  })
  return offered
}

/** A weak hint from the reading position: the section of the last child above the line. */
export function viewportFocus(
  projection: LessonProjection,
  located: Located[] | null,
  index: number | undefined,
): TutorFocus | undefined {
  if (!located) return undefined
  const section = index === undefined ? 0 : located[index]?.section
  if (section === undefined || !hasContent(projection, section)) return undefined
  return { kind: 'viewport', revision: projection.revision, section }
}
