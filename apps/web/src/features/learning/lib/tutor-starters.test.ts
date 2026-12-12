import { getLocale, overwriteGetLocale } from '@learnia/i18n/runtime'
import { afterEach, expect, it } from 'vitest'
import { tutorStarters } from './tutor-starters'

const locale = getLocale
afterEach(() => overwriteGetLocale(locale))

const title = 'Present tense of "to be"'

it('offers three lesson-level starters about the actual lesson, each with its own style', () => {
  expect(tutorStarters(title)).toEqual([
    {
      id: 'explain',
      style: 'qa',
      label: 'Explain this lesson',
      prompt: 'Explain the key ideas of the lesson “Present tense of "to be"”.',
    },
    {
      id: 'example',
      style: 'qa',
      label: 'Give me an example',
      prompt: 'Give me an example that applies the lesson “Present tense of "to be"”.',
    },
    {
      id: 'guide',
      style: 'socratic',
      label: 'Guide me with a question',
      prompt: 'Guide me through the lesson “Present tense of "to be"” one question at a time.',
    },
  ])
})

it('speaks the learner language', () => {
  overwriteGetLocale(() => 'es')
  expect(tutorStarters('El verbo ser').map(({ label, prompt }) => [label, prompt])).toEqual([
    ['Explica esta lección', 'Explica las ideas clave de la lección “El verbo ser”.'],
    ['Dame un ejemplo', 'Dame un ejemplo que aplique la lección “El verbo ser”.'],
    ['Guíame con una pregunta', 'Guíame por la lección “El verbo ser” con una pregunta a la vez.'],
  ])
})
