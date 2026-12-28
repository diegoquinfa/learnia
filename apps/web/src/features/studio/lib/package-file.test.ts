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

it('reads what sits between two rules, as the reader does', () => {
  const notes = inspectPackage(
    course('---\n![map](https://maps.example/a) [go](/here) https://other.example\n---\nBody'),
  )
  expect(notes).toMatchObject({
    imageHosts: ['maps.example'],
    linkHosts: ['other.example'],
    localLinks: 1,
  })
})

it('does not freeze on many references to one long address', () => {
  const text = `${'[x][r] '.repeat(35_000)}\n\n[r]: https://long.example/${'a'.repeat(250_000)}`
  expect(inspectPackage(course(text)).linkHosts).toEqual(['long.example'])
}, 3_000)

it('does not freeze when the long address has separators or a blocked scheme', () => {
  const uses = '[x][r] '.repeat(20_000)
  const rest = `${'a'.repeat(999)}|`.repeat(250)
  const hosts = (address: string) =>
    inspectPackage(course(`${uses}\n\n[r]: ${address}${rest} "title"`)).linkHosts
  expect(hosts('https://long.example/')).toEqual(['long.example'])
  expect(hosts('ftp:')).toEqual([])
}, 3_000)

it('names the real site of an address with long credentials', () => {
  const address = `https://first.example:${'a'.repeat(4100)}@second.example`
  const { linkHosts, imageHosts } = inspectPackage(
    course(`[inline](${address})`, `![by reference][r]\n\n[r]: ${address}`),
  )
  expect(linkHosts).toEqual(['second.example'])
  expect(imageHosts).toEqual(['second.example'])
})

it('keeps a long line that only looks like a reference', () => {
  const line = `[r]: see [this](https://a.example/x) and ${'more words '.repeat(300)}`
  expect(inspectPackage(course(line)).linkHosts).toEqual(['a.example'])
})

it('does not freeze when the file starts with a byte order mark', () => {
  const text = `\uFEFF[r]: https://long.example/${'a'.repeat(250_000)}\n\n${'[x][r] '.repeat(35_000)}`
  expect(inspectPackage(course(text)).linkHosts).toEqual(['long.example'])
}, 3_000)

it('reads long footnotes', () => {
  const tail = 'a'.repeat(4100)
  const notes = inspectPackage(
    course(
      `note[^f]\n\n[^f]: ![x](https://img.example/${tail})`,
      `note[^f]\n\n[^f]: [x](/here?${tail})`,
    ),
  )
  expect(notes).toMatchObject({ imageHosts: ['img.example'], localLinks: 1 })
})

it('never takes an address of the file for one of its own', () => {
  const text = `[go](https://0.reference.invalid/)\n\n[r]: https://actual.example/${'a'.repeat(4100)}`
  expect(inspectPackage(course(text)).linkHosts).toEqual(['0.reference.invalid'])
})
