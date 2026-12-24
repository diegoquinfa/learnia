import { expect, it } from 'vitest'
import { fromStudioUrl } from './old-urls'

it.each([
  ['/studio', '/courses'],
  ['/studio/', '/courses'],
  ['/studio/new', '/courses/new'],
  ['/studio/courses/c1', '/courses/c1/edit'],
  ['/studio/courses/c1/', '/courses/c1/edit'],
  ['/studio/courses/c1/lessons/l1', '/courses/c1/lessons/l1/edit'],
  ['/studio/programs/p1', '/programs/p1/edit'],
  ['/studio//evil.example', '/courses'],
])('sends %s to %s', (from, to) => {
  expect(fromStudioUrl(from)).toBe(to)
})
