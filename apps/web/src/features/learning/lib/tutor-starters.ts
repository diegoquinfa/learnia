import { m } from '@learnia/i18n/messages'
import type { TutorStyle } from './tutor-request'

export type TutorStarter = {
  id: 'explain' | 'example' | 'guide'
  style: TutorStyle
  label: string
  prompt: string
}

/** Lesson-level openers. Each sends a visible question and picks its style for that turn only. */
export function tutorStarters(lessonTitle: string): TutorStarter[] {
  const title = lessonTitle.trim()
  return [
    {
      id: 'explain',
      style: 'qa',
      label: m.learning_tutor_start_explain(),
      prompt: m.learning_tutor_prompt_explain({ title }),
    },
    {
      id: 'example',
      style: 'qa',
      label: m.learning_tutor_start_example(),
      prompt: m.learning_tutor_prompt_example({ title }),
    },
    {
      id: 'guide',
      style: 'socratic',
      label: m.learning_tutor_start_guide(),
      prompt: m.learning_tutor_prompt_guide({ title }),
    },
  ]
}
