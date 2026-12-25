import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LessonStudyDock } from './lesson-study-dock'

const render = (props: { available: boolean; hasNote: boolean }) =>
  renderToStaticMarkup(<LessonStudyDock {...props} onTutor={() => {}} onNotes={() => {}} />)

it('starts folded: one named button controlling hidden tutor and notes options', () => {
  const html = render({ available: true, hasNote: false })

  expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*aria-controls="lesson-study-dock"/)
  expect(html).toContain('Study tools')
  expect(html).toMatch(/<div id="lesson-study-dock" hidden=""/)
  expect(html).toContain('Ask the tutor')
  expect(html).toContain('My notes')
  expect(html).not.toContain('has a note')
})

it('disables the tutor with its reason when there is no AI key, and marks an existing note', () => {
  const html = render({ available: false, hasNote: true })

  expect(html).toMatch(/<button type="button" disabled=""[^>]*>.*Ask the tutor/)
  expect(html).toContain('The in-app tutor needs an AI key.')
  expect(html).toContain('has a note')
})
