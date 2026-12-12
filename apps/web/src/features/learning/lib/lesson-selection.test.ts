import { MAX_FOCUS_SELECTION, projectLesson } from '@learnia/domain'
import { describe, expect, it } from 'vitest'
import {
  alignPassages,
  locateSource,
  offeredSections,
  pickFocus,
  placeToolbar,
  readRendered,
  viewportFocus,
  type Rendered,
} from './lesson-selection'

const LESSON = [
  'Intro line[^1].',
  '',
  'Opening paragraph.',
  '',
  '## Forms',
  '',
  'She is a doctor.',
  '',
  '- item',
  '',
  'She is a doctor.',
  '',
  '## Empty',
  '## Forms',
  '',
  'Text ![i](x.png) z.',
  '',
  'Text  z.',
  '',
  'Emoji 👩🏽‍🏫 here.',
  '',
  '[^1]: Note here.',
].join('\n')

const projection = projectLesson(LESSON)

// Top-level children of the reader's Markdown root, as the browser renders them.
const RENDERED: Rendered[] = [
  { tag: 'paragraph', text: 'Intro line1.' },
  { tag: 'paragraph', text: 'Opening paragraph.' },
  { tag: 'heading', text: 'Forms' },
  { tag: 'paragraph', text: 'She is a doctor.' },
  { tag: 'other', text: 'item' },
  { tag: 'paragraph', text: 'She is a doctor.' },
  { tag: 'heading', text: 'Empty' },
  { tag: 'heading', text: 'Forms' },
  { tag: 'paragraph', text: 'Text [Image blocked: i] z.' },
  { tag: 'paragraph', text: 'Text  z.' },
  { tag: 'paragraph', text: 'Emoji 👩🏽‍🏫 here.' },
  // GFM footnotes: a section whose "Footnotes" heading is not top-level.
  { tag: 'other', text: 'Footnotes Note here. ↩' },
]

const located = alignPassages(projection, RENDERED)!
const el = (tagName: string, textContent: string) => ({ tagName, textContent })
const at = (index: number, offset: number) => ({ index, offset })

describe('readRendered', () => {
  it('reads only top-level children, so nested and footnote headings are skipped', () => {
    expect(
      readRendered([
        el('H2', 'Forms'),
        el('P', 'Text'),
        el('BLOCKQUOTE', 'Nested para'),
        el('SECTION', 'Footnotes Note'),
        el('H6', 'Deep'),
      ]),
    ).toEqual([
      { tag: 'heading', text: 'Forms' },
      { tag: 'paragraph', text: 'Text' },
      { tag: 'other', text: 'Nested para' },
      { tag: 'other', text: 'Footnotes Note' },
      { tag: 'heading', text: 'Deep' },
    ])
  })
})

describe('alignPassages', () => {
  it('maps repeated headings and sentences by ordinal, verified by text', () => {
    expect(located).toEqual([
      { section: 0 },
      { section: 0, block: 1 },
      { section: 1 },
      { section: 1, block: 0 },
      { section: 1 },
      { section: 1, block: 2 },
      { section: 2 },
      { section: 3 },
      // The blocked image renders different text: never mapped.
      { section: 3 },
      { section: 3, block: 1 },
      { section: 3, block: 2 },
      { section: 3 },
    ])
  })

  it('gives up when rendered headings disagree with the projection', () => {
    const renamed = RENDERED.map((item, i) => (i === 7 ? { ...item, text: 'Other' } : item))
    expect(alignPassages(projection, renamed)).toBeNull()
    expect(
      alignPassages(
        projection,
        RENDERED.filter((_, i) => i !== 6),
      ),
    ).toBeNull()
    const extra = [...RENDERED, { tag: 'heading', text: 'Raw' } as const]
    expect(alignPassages(projection, extra)).toBeNull()
  })

  it('maps no paragraph whose text appears a different number of times than projected', () => {
    // A raw HTML paragraph repeats a mappable sentence: neither copy can be trusted.
    const lesson = projectLesson('Same.\n\n<p>Same.</p>\n\nOther.')
    const shown: Rendered[] = [
      { tag: 'paragraph', text: 'Same.' },
      { tag: 'paragraph', text: 'Same.' },
      { tag: 'paragraph', text: 'Other.' },
    ]
    expect(alignPassages(lesson, shown)).toEqual([
      { section: 0 },
      { section: 0 },
      { section: 0, block: 2 },
    ])
  })
})

describe('pickFocus', () => {
  const { revision } = projection

  it('names an exact range inside one mapped paragraph, the second repeat by ordinal', () => {
    expect(pickFocus(projection, located, RENDERED, at(5, 7), at(5, 16))).toEqual({
      focus: { kind: 'selection', revision, section: 1, block: 2, start: 7, end: 16 },
      exact: true,
    })
    // Endpoints given backwards still name the same range.
    expect(pickFocus(projection, located, RENDERED, at(5, 16), at(5, 7))?.focus).toEqual({
      kind: 'selection',
      revision,
      section: 1,
      block: 2,
      start: 7,
      end: 16,
    })
  })

  it('falls back to the explicit section for multi-block, unmapped or invalid ranges', () => {
    const section = { focus: { kind: 'section', revision, section: 1 }, exact: false }
    expect(pickFocus(projection, located, RENDERED, at(3, 2), at(5, 4))).toEqual(section)
    expect(pickFocus(projection, located, RENDERED, at(4, 0), at(4, 4))).toEqual(section)
    expect(pickFocus(projection, located, RENDERED, at(2, 0), at(2, 5))).toEqual(section)
    // Blank text and a split emoji are not a passage.
    expect(pickFocus(projection, located, RENDERED, at(9, 4), at(9, 6))?.exact).toBe(false)
    expect(pickFocus(projection, located, RENDERED, at(10, 0), at(10, 7))?.exact).toBe(false)
    expect(pickFocus(projection, located, RENDERED, at(10, 0), at(10, 8))?.exact).toBe(true)
    // The blocked image paragraph sits in section 3.
    expect(pickFocus(projection, located, RENDERED, at(8, 0), at(8, 4))).toEqual({
      focus: { kind: 'section', revision, section: 3 },
      exact: false,
    })
  })

  it('falls back to the section for a selection longer than the tutor accepts', () => {
    const long = `${'a'.repeat(MAX_FOCUS_SELECTION + 1)}.`
    const lesson = projectLesson(long)
    const shown: Rendered[] = [{ tag: 'paragraph', text: long }]
    const map = alignPassages(lesson, shown)!
    expect(pickFocus(lesson, map, shown, at(0, 0), at(0, MAX_FOCUS_SELECTION + 1))).toEqual({
      focus: { kind: 'section', revision: lesson.revision, section: 0 },
      exact: false,
      tooLong: true,
    })
    expect(pickFocus(lesson, map, shown, at(0, 1), at(0, MAX_FOCUS_SELECTION + 1))).toEqual({
      focus: {
        kind: 'selection',
        revision: lesson.revision,
        section: 0,
        block: 0,
        start: 1,
        end: MAX_FOCUS_SELECTION + 1,
      },
      exact: true,
    })
  })

  it('asks for a shorter passage only when length is the reason for the fallback', () => {
    const long = `${'a'.repeat(MAX_FOCUS_SELECTION + 1)}.`
    const lesson = projectLesson(`${long}\n\nSecond.`)
    const shown: Rendered[] = [
      { tag: 'paragraph', text: long },
      { tag: 'paragraph', text: 'Second.' },
    ]
    const map = alignPassages(lesson, shown)!
    // Spanning two blocks is a section fallback, however long.
    expect(pickFocus(lesson, map, shown, at(0, 0), at(1, 3))).not.toHaveProperty('tooLong')
  })

  it('offers nothing across sections, in an empty section or without a map', () => {
    expect(pickFocus(projection, located, RENDERED, at(1, 0), at(3, 3))).toBeNull()
    expect(pickFocus(projection, located, RENDERED, at(6, 0), at(6, 5))).toBeNull()
    expect(pickFocus(projection, located, RENDERED, at(99, 0), at(99, 1))).toBeNull()
    expect(pickFocus(projection, null, RENDERED, at(3, 0), at(3, 3))).toBeNull()
  })
})

describe('locateSource', () => {
  const { revision } = projection

  it('finds the verified block or section heading of the current revision', () => {
    const selection = {
      kind: 'selection',
      revision,
      section: 1,
      block: 2,
      start: 0,
      end: 3,
    } as const
    expect(locateSource(projection, located, selection)).toBe(5)
    expect(locateSource(projection, located, { kind: 'section', revision, section: 3 })).toBe(7)
    expect(locateSource(projection, located, { kind: 'section', revision, section: 0 })).toBe(0)
  })

  it('never navigates to a stale, unmapped or out-of-range source', () => {
    const stale = { kind: 'section', revision: 'v1-old', section: 1 } as const
    expect(locateSource(projection, located, stale)).toBeNull()
    const past = { kind: 'selection', revision, section: 1, block: 2, start: 0, end: 17 } as const
    expect(locateSource(projection, located, past)).toBeNull()
    const unmapped = {
      kind: 'selection',
      revision,
      section: 3,
      block: 0,
      start: 0,
      end: 2,
    } as const
    expect(locateSource(projection, located, unmapped)).toBeNull()
    expect(locateSource(projection, located, { kind: 'section', revision, section: 2 })).toBeNull()
    expect(locateSource(projection, located, { kind: 'section', revision, section: 9 })).toBeNull()
    expect(locateSource(projection, null, { kind: 'section', revision, section: 1 })).toBeNull()
  })
})

describe('placeToolbar', () => {
  const viewport = 800
  // A 600px wrapper starting 100px from the viewport's left edge.
  const base = { rangeLeft: 250, originLeft: 100, width: 600, viewportWidth: 1280 }

  it('keeps the actions beside a visible selection, starting where it starts', () => {
    expect(
      placeToolbar({ ...base, rangeTop: 300, blockBottom: 400, origin: -200, viewport }),
    ).toEqual({ above: 500, below: 600, left: 150 })
  })

  it('keeps the actions on screen when the selection runs past the viewport', () => {
    // Desktop: the selection starts above the top bar; the toolbar sits just below it.
    const { above } = placeToolbar({
      ...base,
      rangeTop: -48,
      blockBottom: 400,
      origin: -1000,
      viewport,
    })
    expect(-1000 + above).toBe(120)
    // Phones: the paragraph ends below the bottom bar; the toolbar stays above it.
    const { below } = placeToolbar({
      ...base,
      rangeTop: 300,
      blockBottom: 2000,
      origin: -1000,
      viewport,
    })
    expect(-1000 + below).toBe(viewport - 184)
  })

  it('anchors to the selection start but keeps room for the actions inside the wrapper', () => {
    const leftAt = (rangeLeft: number, extra = {}) =>
      placeToolbar({
        ...base,
        rangeLeft,
        rangeTop: 300,
        blockBottom: 400,
        origin: 0,
        viewport,
        ...extra,
      }).left
    // A selection near the right edge pulls the toolbar back: 600 - 360 room.
    expect(leftAt(650)).toBe(240)
    // Left of the wrapper (a hanging bullet) is clamped to its edge.
    expect(leftAt(40)).toBe(0)
    // A wrapper narrower than the toolbar starts it at its own edge.
    expect(leftAt(150, { width: 200 })).toBe(0)
    // The viewport's right edge wins over a wider wrapper.
    expect(leftAt(700, { viewportWidth: 600 })).toBe(132)
  })
})

describe('sections offered to the tutor', () => {
  it('offers a control beside each heading with content, never an empty section', () => {
    expect(offeredSections(projection, located)).toEqual([
      { index: 2, section: 1, heading: 'Forms' },
      { index: 7, section: 3, heading: 'Forms' },
    ])
    expect(offeredSections(projection, null)).toEqual([])
  })

  it('hints the section at the reading position, skipping empty ones', () => {
    const { revision } = projection
    expect(viewportFocus(projection, located, 4)).toEqual({
      kind: 'viewport',
      revision,
      section: 1,
    })
    expect(viewportFocus(projection, located, undefined)).toEqual({
      kind: 'viewport',
      revision,
      section: 0,
    })
    expect(viewportFocus(projection, located, 6)).toBeUndefined()
    expect(viewportFocus(projection, null, 4)).toBeUndefined()
  })
})
