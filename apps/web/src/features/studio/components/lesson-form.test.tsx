// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { draftKey } from '../lib/lesson-draft'
import { LessonForm } from './lesson-form'

vi.mock('#/shared/api/client', () => ({ api: { patch: vi.fn() } }))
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
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    get: () => storage,
  })
  items.clear()
})
afterEach(() => act(async () => unmount()))

async function mount() {
  host = document.createElement('div')
  const root = createRoot(host)
  unmount = () => root.unmount()
  await act(async () =>
    root.render(
      <LessonForm
        userId="u"
        courseId="c"
        lessonId="l"
        lesson={saved as never}
        hasAi={false}
        context={{} as never}
        onDirtyChange={() => {}}
        header={null}
      />,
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
