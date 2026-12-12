import { projectLesson } from '@learnia/domain'
import { expect, it } from 'vitest'
import { alignPassages, pickFocus, readRendered } from './lesson-selection'

const LONG = 'x'.repeat(2299)
const MARKDOWN = [
  'Ella **es** médica. Ellos son *amigos* 😀 de [la escuela](/glosario).',
  '',
  '## Práctica',
  '',
  'Completa: Nosotros ___ felices.',
  '',
  '## Práctica',
  '',
  'Completa: Nosotros ___ felices.',
  '',
  'Ver [doc](HTTPS://example.com/doc) externa.',
  '',
  '## Largo',
  '',
  LONG,
  '',
  'Línea uno  ',
  'línea dos.',
].join('\n')
// Top-level children exactly as headless Chromium rendered this Markdown through <Markdown>.
const DOM = [
  ['P', 'Ella es médica. Ellos son amigos 😀 de la escuela.'],
  ['H2', 'Práctica'],
  ['P', 'Completa: Nosotros ___ felices.'],
  ['H2', 'Práctica'],
  ['P', 'Completa: Nosotros ___ felices.'],
  ['P', 'Ver doc [blocked] externa.'],
  ['H2', 'Largo'],
  ['P', LONG],
  ['P', 'Línea uno\nlínea dos.'],
].map(([tagName, textContent]) => ({ tagName: tagName!, textContent: textContent! }))

const projection = projectLesson(MARKDOWN)
const rendered = readRendered(DOM)
const located = alignPassages(projection, rendered)
const pick = (index: number, start: number, end: number) =>
  pickFocus(projection, located, rendered, { index, offset: start }, { index, offset: end })

it('aligns the browser DOM, telling duplicate headings and sentences apart', () => {
  expect(located).toEqual([
    { section: 0, block: 0 },
    { section: 1 },
    { section: 1, block: 0 },
    { section: 2 },
    { section: 2, block: 0 },
    { section: 2 },
    { section: 3 },
    { section: 3, block: 0 },
    { section: 3, block: 1 },
  ])
})

it('maps emphasis, emoji, link labels and hard breaks to exact projected ranges', () => {
  const text = rendered[0]!.text
  for (const needle of ['es médica', 'amigos 😀', 'la escuela']) {
    const start = text.indexOf(needle)
    const { focus, exact } = pick(0, start, start + needle.length)!
    expect(exact).toBe(true)
    if (focus.kind !== 'selection') throw new Error(focus.kind)
    expect(projection.sections[0]!.blocks[0]!.text!.slice(focus.start, focus.end)).toBe(needle)
  }
  const emoji = text.indexOf('😀')
  expect(pick(0, emoji + 1, emoji + 4)).toMatchObject({ exact: false, focus: { kind: 'section' } })
  expect(pick(8, 6, 15)).toMatchObject({ exact: true, focus: { start: 6, end: 15 } })
})

it('falls back to the labeled section for blocked links and selections over the limit', () => {
  expect(pick(5, 0, 3)).toMatchObject({ exact: false, focus: { kind: 'section', section: 2 } })
  expect(pick(7, 0, 2000)).toMatchObject({ exact: true, focus: { kind: 'selection', end: 2000 } })
  expect(pick(7, 0, 2001)).toMatchObject({ exact: false, focus: { kind: 'section', section: 3 } })
  expect(pick(4, 10, 18)).toMatchObject({ focus: { section: 2, block: 0 } })
})
