import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { LessonNote } from './lesson-note'

vi.mock('react', async (load) => {
  const react = await load<typeof import('react')>()
  return { ...react, useEffect: vi.fn(react.useEffect), useRef: vi.fn(react.useRef) }
})
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: vi.fn(),
  useSuspenseQuery: vi.fn(),
  useMutation: vi.fn(),
}))
vi.mock('@tanstack/react-router', () => ({ useBlocker: vi.fn() }))
vi.mock('#/shared/api/client', () => ({ api: {}, errorMessage: () => '' }))

const focus = vi.fn()

beforeEach(() => {
  focus.mockClear()
  vi.mocked(useQueryClient).mockReturnValue({} as never)
  vi.mocked(useSuspenseQuery).mockReturnValue({
    data: { contentMarkdown: 'My saved note', updatedAt: null },
  } as never)
  vi.mocked(useMutation).mockReturnValue({ mutate: vi.fn(), isPending: false } as never)
  // Server rendering runs no effects: run them now and hand the editor a focusable ref.
  vi.mocked(useEffect).mockImplementation((effect) => void effect())
  vi.mocked(useRef).mockReturnValue({ current: { focus } })
})

const render = (quote?: string) =>
  renderToStaticMarkup(<LessonNote courseId="c1" lessonId="l1" quote={quote} />)

it('previews a lesson quote and focuses the editor without touching the draft', () => {
  const html = render('She is a doctor.')

  expect(html).toContain('From the lesson')
  expect(html).toContain('<blockquote')
  expect(html).toContain('She is a doctor.')
  // The editor still holds the saved note, not the quote.
  expect(html).toMatch(/<textarea[^>]*>My saved note<\/textarea>/)
  expect(focus).toHaveBeenCalledTimes(1)
})

it('keeps the plain note editor when there is no quote', () => {
  const html = render()

  expect(html).not.toContain('From the lesson')
  expect(html).not.toContain('<blockquote')
  expect(html).toMatch(/<textarea[^>]*>My saved note<\/textarea>/)
  expect(focus).not.toHaveBeenCalled()
})
