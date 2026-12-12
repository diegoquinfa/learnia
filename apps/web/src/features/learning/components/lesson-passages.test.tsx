import { projectLesson } from '@learnia/domain'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { Markdown } from '#/shared/ui/markdown'
import { LessonPassages, type LessonPassagesProps } from './lesson-passages'

const MARKDOWN = 'Intro.\n\n## Forms\n\nShe is a doctor.'
const projection = projectLesson(MARKDOWN)

function render(props: Partial<LessonPassagesProps> = {}) {
  const callbacks = {
    onAction: vi.fn(),
    onNote: vi.fn(),
    onReturn: vi.fn(),
    onViewport: vi.fn(),
  }
  const html = renderToStaticMarkup(
    <LessonPassages
      markdown={MARKDOWN}
      projection={projection}
      available
      {...callbacks}
      {...props}
    />,
  )
  return { html, callbacks }
}

it('renders the lesson exactly like the reader, with no actions before a selection', () => {
  const { html, callbacks } = render()

  expect(html).toContain(renderToStaticMarkup(<Markdown>{MARKDOWN}</Markdown>))
  expect(html).not.toContain('role="toolbar"')
  expect(html).not.toContain('role="status"')
  for (const callback of Object.values(callbacks)) expect(callback).not.toHaveBeenCalled()
})

it('offers a way back but never claims an unverified source was found', () => {
  const stale = { kind: 'section', revision: 'v1-old', section: 1 } as const
  const { html, callbacks } = render({ source: stale })

  expect(html).toContain('This passage changed. Select it again.')
  expect(html).not.toContain('Passage used')
  expect(html).not.toContain('data-passage="source"')
  expect(html).toContain('Return to answer')
  expect(callbacks.onReturn).not.toHaveBeenCalled()
})
