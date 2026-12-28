// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, expect, it, vi } from 'vitest'
import { ImportPackage } from './import-package'

const { upload, navigate, ApiError } = vi.hoisted(() => ({
  upload: vi.fn(),
  navigate: vi.fn(async () => {}),
  ApiError: class extends Error {
    constructor(readonly code: string) {
      super(code)
    }
  },
}))
vi.mock('#/shared/api/client', () => ({
  api: { upload },
  ApiError,
  errorMessage: (error: Error) => error.message,
}))
vi.mock('../api/courses.queries', () => ({ useRefresh: () => async () => {} }))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigate,
  Link: ({ children }: { children: string }) => <a href="/">{children}</a>,
}))

const text = JSON.stringify({
  format: 'learnia.course',
  schemaVersion: 1,
  course: { title: 'Bread', modules: [] },
})
const preview = {
  kind: 'course',
  title: 'Bread',
  metadata: {},
  counts: { courses: 1, modules: 0, lessons: 0, quizzes: 0, questions: 0 },
  hasAiNotes: false,
  contentDigest: 'c',
  previewDigest: 'p',
  duplicate: null as object | null,
}

const host = document.createElement('div')
const button = (label: string) =>
  [...host.querySelectorAll('button')].find((item) => item.textContent === label)!
const click = (label: string) =>
  act(async () => {
    button(label).click()
    await new Promise((done) => setTimeout(done, 20))
  })
const installs = () =>
  upload.mock.calls
    .filter(([path]) => path.includes('/install'))
    .map(([path, body, headers]) => ({ path, body, id: headers['Learnia-Install-Id'] }))

/** Answers each install in turn; every preview returns the current `preview`. */
function answer(...results: Array<object | Error>) {
  upload.mockImplementation(async (path: string) => {
    if (path.endsWith('/preview')) return { ...preview }
    const result = results.shift()
    if (result instanceof Error) throw result
    return result
  })
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  preview.duplicate = null
  const root = createRoot(host)
  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <ImportPackage />
      </QueryClientProvider>,
    ),
  )
  return () => act(async () => root.unmount())
})

const choose = () =>
  act(async () => {
    const input = host.querySelector('input')!
    Object.defineProperty(input, 'files', { value: [new File([text], 'a.json')], writable: true })
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await new Promise((done) => setTimeout(done, 20))
  })

it('repeats the same install after a lost answer', async () => {
  answer(new TypeError('offline'), { kind: 'course', courseId: 'new' })
  await choose()
  expect(host.querySelector('h1')!.textContent).toBe('Bread')
  expect(installs()).toEqual([])

  await click('Install course')
  expect(host.querySelector('[role=alert]')!.textContent).toContain('offline')
  await click('Try again')

  const [first, second] = installs()
  expect(first).toMatchObject({ body: text, path: expect.stringContaining('allowDuplicate=false') })
  expect(second).toEqual(first)
  expect(navigate).toHaveBeenCalledExactlyOnceWith({
    to: '/courses/$courseId',
    params: { courseId: 'new' },
  })
})

it('asks again when the content was installed meanwhile', async () => {
  answer(new ApiError('COURSE_PACKAGE_DUPLICATE'), { kind: 'course', courseId: 'copy' })
  await choose()
  await click('Install course')
  preview.duplicate = { kind: 'course', id: 'old' }
  await click('Try again')

  expect(installs()).toHaveLength(1)
  expect(host.textContent).toContain('You already installed this content.')
  await click('Install another copy')
  const [first, second] = installs()
  expect(second!.path).toContain('allowDuplicate=true')
  expect(second!.id).not.toBe(first!.id)
})

it('refuses a file over the limit without sending it', async () => {
  const input = host.querySelector('input')!
  const file = new File(['x'.repeat(512 * 1024 + 1)], 'a.json')
  await act(async () => {
    Object.defineProperty(input, 'files', { value: [file], writable: true })
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await new Promise((done) => setTimeout(done, 20))
  })
  expect(host.querySelector('[role=alert]')!.textContent).toContain('COURSE_PACKAGE_TOO_LARGE')
  expect(upload).not.toHaveBeenCalled()
})
