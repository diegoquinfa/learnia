import { packageCourses, parsePackage } from '@learnia/domain'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const folder = fileURLToPath(new URL('../../../../../../examples/', import.meta.url))
const names = readdirSync(folder).filter((name) => name.endsWith('.learnia.json'))

it('publishes the digest of every example', () => {
  const lines = names.toSorted().map((name) => [
    createHash('sha256')
      .update(readFileSync(folder + name))
      .digest('hex'),
    name,
  ])
  expect(lines).not.toEqual([])
  expect(readFileSync(`${folder}SHA256SUMS`, 'utf8')).toBe(
    lines.map((line) => `${line.join('  ')}\n`).join(''),
  )
})

it.each(names)('%s can be installed, is licensed and is complete', (name) => {
  const result = parsePackage(readFileSync(folder + name, 'utf8'))
  if (!result.ok) throw new Error(JSON.stringify(result.problem))
  const { metadata } = result.package
  expect(metadata).toMatchObject({
    credit: expect.any(String),
    license: expect.any(String),
    release: expect.any(String),
    language: expect.any(String),
  })
  const lessons = packageCourses(result.package)
    .flatMap((course) => course.modules)
    .flatMap((mod) => mod.lessons)
  expect(lessons.filter((lesson) => !lesson.contentMarkdown.trim() || !lesson.quiz)).toEqual([])
})
