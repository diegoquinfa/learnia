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
  })

  expect(html).toContain('Select a shorter passage to ask about it exactly.')
  expect(html).toContain('Use this section: Forms')
  expect(disabled(html, 'Explain')).toBe(false)
  expect(disabled(html, 'Note')).toBe(false)
})

it('labels a plain section fallback without asking to shorten', () => {
  const html = render({ quote: 'x', focus: section, exact: false, above: 0, below: 0 })

  expect(html).toContain('Use this section: Forms')
  expect(html).not.toContain('Select a shorter passage')
})

it('keeps Note when AI is unavailable or nothing can be named', () => {
  const html = render({ quote: 'x', focus: null, exact: false, above: 0, below: 0 }, false)

  expect(disabled(html, 'Explain')).toBe(true)
  expect(disabled(html, 'Ask')).toBe(true)
  expect(disabled(html, 'Note')).toBe(false)
})
