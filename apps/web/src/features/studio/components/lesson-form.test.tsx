// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { LessonDraft } from '../api/writing.queries'
import { draftKey } from '../lib/lesson-draft'
import { LessonForm } from './lesson-form'

const calls: unknown[][] = []
vi.mock('#/shared/api/client', () => {
  const record =
    (method: string) =>
    async (...args: unknown[]) =>
      void calls.push([method, ...args])
  return {
    api: { patch: record('patch'), post: record('post'), delete: record('delete') },
    ApiError: class extends Error {},
  }
})
vi.mock('../api/courses.queries', () => ({ useRefresh: () => async () => {} }))
vi.mock('../hooks/use-ai-draft', () => ({
  useAiDraft: () => ({ text: '', isLoading: false }),
}))
vi.mock('./status', () => ({ AiUnavailable: () => null, SaveStatus: () => null }))
vi.mock('./markdown-editor', () => ({
  MarkdownEditor: ({ value }: { value: string }) => <output>{value}</output>,
}))

const items = new Map<string, string>()
const storage = {
  getItem: (key: string) => items.get(key) ?? null,
  setItem: (key: string, value: string) => void items.set(key, value),
  removeItem: (key: string) => void items.delete(key),
}
const key = draftKey('u', 'l')
const saved = { title: 'Saved title', contentMarkdown: 'Saved text' }
const unsaved = { title: 'Draft title', contentMarkdown: 'Draft text' }

let host: HTMLDivElement
let unmount = () => {}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  // Missing in jsdom.
  Element.prototype.scrollIntoView = () => {}
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get: () => storage,
  })
  items.clear()
  calls.length = 0
})
afterEach(() => act(async () => unmount()))

async function mount(written?: LessonDraft) {
  host = document.createElement('div')
  // A form outside the page does not submit.
  document.body.appendChild(host)
  const root = createRoot(host)
  unmount = () => {
    root.unmount()
    host.remove()
  }
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <LessonForm
          written={written}
          userId="u"
          courseId="c"
          lessonId="l"
          lesson={saved as never}
          hasAi={false}
          context={{} as never}
          onDirtyChange={() => {}}
          header={null}
        />
      </QueryClientProvider>,
    ),
  )
}

const click = (label: string) =>
  act(async () =>
    [...host.querySelectorAll('button')].find((button) => button.textContent === label)!.click(),
  )
const shown = () => [
  host.querySelector<HTMLTextAreaElement>('textarea[name=title]')!.value,
  host.querySelector('output')!.textContent,
]
const locked = () => host.querySelector('form')!.closest('[inert]') !== null
const offerDraft = () => items.set(key, JSON.stringify({ value: unsaved, base: saved }))

it('locks the lesson until the offered draft is answered, so no typing goes unsaved', async () => {
  offerDraft()
  await mount()
  expect(locked()).toBe(true)
  expect(shown()).toEqual(['Saved title', 'Saved text'])
})

it('restores the offered draft and keeps it stored', async () => {
  offerDraft()
  await mount()
  await click('Restore changes')
  expect(locked()).toBe(false)
  expect(shown()).toEqual(['Draft title', 'Draft text'])
  expect(JSON.parse(items.get(key)!).value).toEqual(unsaved)
})

it('keeps the text of a draft stored without the run it came from', async () => {
  items.set(key, JSON.stringify({ value: unsaved, base: saved, taken: true }))
  await mount()
  await click('Restore changes')
  expect(shown()).toEqual(['Draft title', 'Draft text'])
})

it('discards the offered draft', async () => {
  offerDraft()
  await mount()
  await click('Discard them')
  expect(locked()).toBe(false)
  expect(shown()).toEqual(['Saved title', 'Saved text'])
  expect(items.has(key)).toBe(false)
})

it('opens the lesson when the browser denies storage', async () => {
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get: () => {
      throw new DOMException('denied', 'SecurityError')
    },
  })
  await mount()
  expect(locked()).toBe(false)
  expect(shown()).toEqual(['Saved title', 'Saved text'])
})

const written: LessonDraft = {
  runId: 'run-a',
  status: 'ready',
  contentMarkdown: 'Written by AI',
  quiz: { title: 'Quiz', questions: [] },
}

it('publishes a written draft only when the author uses it and saves', async () => {
  await mount(written)
  expect(shown()).toEqual(['Saved title', 'Saved text'])
  expect(host.textContent).toContain('Written by AI')
  await click('Replace content with draft')
  expect(shown()).toEqual(['Saved title', 'Written by AI'])
  expect(calls).toEqual([])

  await act(async () => host.querySelector('form')!.requestSubmit())
  expect(calls).toEqual([
    [
      'post',
      '/courses/c/lessons/l/draft/accept',
      { runId: 'run-a', replace: true, contentMarkdown: 'Written by AI' },
    ],
    [
      'patch',
      '/courses/c/lessons/l',
      expect.objectContaining({ contentMarkdown: 'Written by AI' }),
    ],
  ])
})

it('does not publish a written draft that was not used', async () => {
  await mount(written)
  await act(async () => host.querySelector('form')!.requestSubmit())
  expect(calls.map(([method]) => method)).toEqual(['patch'])
})

it('discards a written draft without touching the lesson', async () => {
  await mount(written)
  await click('Discard draft')
  expect(calls).toEqual([['delete', '/courses/c/lessons/l/draft']])
  expect(shown()).toEqual(['Saved title', 'Saved text'])
})

it('restores an edited draft over the original one, and still publishes it on save', async () => {
  await mount(written)
  await click('Replace content with draft')
  const stored = JSON.parse(items.get(key)!)
  stored.value.contentMarkdown = 'Edited by the author'
  await act(async () => unmount())
  items.set(key, JSON.stringify(stored))

  // Discarded and written again meanwhile: the text still belongs to the first draft.
  await mount({ ...written, runId: 'run-b' })
  await click('Restore changes')
  expect(host.querySelector('output')!.closest('[hidden]')).toBeNull()
  expect(shown()).toEqual(['Saved title', 'Edited by the author'])
  await act(async () => host.querySelector('form')!.requestSubmit())
  expect(calls[0]).toEqual([
    'post',
    '/courses/c/lessons/l/draft/accept',
    { runId: 'run-a', replace: true, contentMarkdown: 'Edited by the author' },
  ])
})

it('never hides unsaved text behind a draft that arrives later', async () => {
  offerDraft()
  await mount(written)
  await click('Restore changes')
  expect(host.querySelector('output')!.closest('[hidden]')).toBeNull()
  expect(host.textContent).not.toContain('Replace content with draft')
  await act(async () => host.querySelector('form')!.requestSubmit())
  expect(calls.map(([method]) => method)).toEqual(['patch'])
})
