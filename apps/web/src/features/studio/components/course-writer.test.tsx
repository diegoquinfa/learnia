// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { writingQuery } from '../api/writing.queries'
import { CourseWriter } from './course-writer'

vi.mock('#/shared/api/client', () => ({ api: {}, ApiError: Error }))
vi.mock('../api/courses.queries', () => ({ useRefresh: () => async () => {} }))

it('follows the brief another editor saved, unless this author is changing it', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
  client.setQueryData(writingQuery('c').queryKey, { available: true, lessons: [] })
  const modules = [{ id: 'm', lessons: [{ id: 'l', hasContent: false }] }] as never
  const host = document.createElement('div')
  const root = createRoot(host)
  const show = (brief: string) =>
    act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <CourseWriter courseId="c" brief={brief} modules={modules} hasAi />
        </QueryClientProvider>,
      ),
    )
  const field = () => host.querySelector('textarea')!
  const canSave = () => host.querySelector('button[type=submit]') !== null

  await show('Old brief')
  await show('New brief')
  expect(field().value).toBe('New brief')
  expect(canSave()).toBe(false)

  await act(async () => {
    const { set } = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!
    set!.call(field(), 'Mine')
    field().dispatchEvent(new Event('input', { bubbles: true }))
  })
  await show('Newer brief')
  expect(field().value).toBe('Mine')
  expect(canSave()).toBe(true)
  await act(async () => root.unmount())
})
