import type { LearniaPackage } from '@learnia/domain'
import { expect, it } from 'vitest'
import { inspectPackage } from './package-file'

const course = (...lessons: string[]): LearniaPackage => ({
  format: 'learnia.course',
  schemaVersion: 1,
  course: {
    title: 'c',
    description: '',
    coverColor: 'ink',
    modules: [
      {
        title: 'm',
        lessons: lessons.map((contentMarkdown) => ({ title: 'l', contentMarkdown })),
      },
    ],
  },
})

it('names every other site a file points to, once', () => {
  const { imageHosts, linkHosts } = inspectPackage(
    course(
      '![a](https://img.example/1.png)\n\n- > [x](https://b.example/p)\n\n| t |\n| - |\n| ![b](//cdn.example/2.png) |',
      '[![c](https://img.example/3.png)](https://a.example) and https://bare.example/x',
    ),
  )
  expect(imageHosts).toEqual(['cdn.example', 'img.example'])
  expect(linkHosts).toEqual(['a.example', 'b.example', 'bare.example'])
})

it('counts the addresses that only work in the instance they come from', () => {
  const { localLinks, linkHosts } = inspectPackage(
    course(
      '[a](/courses/1) ![b](/i.png) [c](#here) [d](mailto:a@b.example) [e](https://b.example/)',
      '`[a](/no)`\n\n```\n[a](/no)\n```',
    ),
  )
  expect(localLinks).toBe(2)
  expect(linkHosts).toEqual(['b.example'])
})

it('counts lessons without text', () => {
  expect(inspectPackage(course('', ' \n', 'text')).emptyLessons).toBe(2)
})

it('reads a lesson with more marks than a call can take as arguments', () => {
  expect(inspectPackage(course('*a '.repeat(170_000))).linkHosts).toEqual([])
})
