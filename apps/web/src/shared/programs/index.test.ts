import { expect, it } from 'vitest'
import { groupByProgram } from './index'

const course = (id: string, programId: string | null, position = 0) => ({ id, programId, position })

it('groups courses by program in program order and keeps standalone courses apart', () => {
  const groups = groupByProgram([
    course('b2', 'english', 1),
    course('solo', null),
    course('fr', 'french'),
    course('a1', 'english', 0),
  ])
  expect(groups.programs.map(({ id, courses }) => [id, courses.map((c) => c.id)])).toEqual([
    ['english', ['a1', 'b2']],
    ['french', ['fr']],
  ])
  expect(groups.standalone.map((c) => c.id)).toEqual(['solo'])
})
