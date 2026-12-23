import { projectLesson } from '@learnia/domain'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { PassageToolbar } from './lesson-passages-toolbar'

const projection = projectLesson('Intro.\n\n## Forms\n\nShe is a doctor.')
const section = { kind: 'section', revision: projection.revision, section: 1 } as const

const render = (pick: Parameters<typeof PassageToolbar>[0]['pick'], available = true) =>
  renderToStaticMarkup(
    <PassageToolbar
      pick={pick}
      projection={projection}
      available={available}
      onAction={vi.fn()}
      onNote={vi.fn()}
    />,
  )
const disabled = (html: string, label: string) =>
  new RegExp(`<button[^>]*disabled=""[^>]*>${label}</button>`).test(html)

it('asks for a shorter passage beside the labeled section fallback, keeping Note', () => {
  const html = render({
    quote: 'long',
    focus: section,
    exact: false,
    tooLong: true,
    above: 0,
    below: 0,
    left: 0,
  })

  expect(html).toContain('Select a shorter passage to ask about it exactly.')
  expect(html).toContain('Use this section: Forms')
  expect(disabled(html, 'Explain')).toBe(false)
  expect(disabled(html, 'Note')).toBe(false)
})

it('labels a plain section fallback without asking to shorten', () => {
  const html = render({ quote: 'x', focus: section, exact: false, above: 0, below: 0, left: 0 })

  expect(html).toContain('Use this section: Forms')
  expect(html).not.toContain('Select a shorter passage')
})

it('stays one compact row anchored at the selection, truncating a long section name', () => {
  const long = projectLesson(`## ${'Frases útiles para describir '.repeat(4)}\n\nTexto.`)
  const focus = { kind: 'section', revision: long.revision, section: 1 } as const
  const html = renderToStaticMarkup(
    <PassageToolbar
      pick={{ quote: 'x', focus, exact: false, above: 10, below: 20, left: 42 }}
      projection={long}
      available
      onAction={vi.fn()}
      onNote={vi.fn()}
    />,
  )
  const row = /<div role="toolbar"[^>]*class="([^"]*)"/.exec(html)?.[1] ?? ''
  const heading = long.sections[1]!.heading!

  expect(html).toContain('--left:42px')
  expect(html).not.toContain('flex-wrap')
  expect(row.split(' ')).toEqual(expect.arrayContaining(['flex-nowrap', 'overflow-x-auto']))
  // The label is cut visually, never in its text, and keeps the full name on hover.
  expect(html).toMatch(
    new RegExp(
      `<span[^>]*class="[^"]*\\btruncate\\b[^"]*"[^>]*title="Use this section: ${heading}"`,
    ),
  )
  expect(html).not.toContain('label-mono')
  for (const label of ['Explain', 'Example', 'Ask', 'Note']) {
    expect(html).toMatch(
      new RegExp(`<button[^>]*class="[^"]*\\bshrink-0\\b[^"]*"[^>]*>${label}</button>`),
    )
  }
})

it('puts the shorten request on its own line, outside the action row', () => {
  const html = render({
    quote: 'x',
    focus: section,
    exact: false,
    tooLong: true,
    above: 0,
    below: 0,
    left: 0,
  })
  const row = html.slice(html.indexOf('role="toolbar"'))

  expect(html.indexOf('Select a shorter passage')).toBeLessThan(html.indexOf('role="toolbar"'))
  expect(row).not.toContain('Select a shorter passage')
})

it('keeps Note when AI is unavailable or nothing can be named', () => {
  const html = render({ quote: 'x', focus: null, exact: false, above: 0, below: 0, left: 0 }, false)

  expect(disabled(html, 'Explain')).toBe(true)
  expect(disabled(html, 'Ask')).toBe(true)
  expect(disabled(html, 'Note')).toBe(false)
})
