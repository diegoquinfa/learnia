import { m } from '@learnia/i18n/messages'
import type { TutorStyle } from './tutor-request'

export type TutorStarter = {
  id: 'explain' | 'example' | 'guide' | 'personalize'
  style: TutorStyle
  label: string
  prompt: string
}

const CORE_PREFERENCE_TOPICS = [
  'learning/examples',
  'learning/style',
  'learning/pace',
  'learning/goal',
] as const

/** True when any core learning preference is still missing from the learner's memories. */
export function needsPersonalizeStarter(records: readonly { topicKey: string }[]): boolean {
  const saved = new Set(records.map((record) => record.topicKey))
  return CORE_PREFERENCE_TOPICS.some((topic) => !saved.has(topic))
}

/** Lesson-level openers. Each sends a visible question and picks its style for that turn only. */
export function tutorStarters(
  lessonTitle: string,
  options?: { showPersonalize?: boolean },
): TutorStarter[] {
  const title = lessonTitle.trim()
  const starters: TutorStarter[] = [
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
  if (options?.showPersonalize) {
    starters.push({
      id: 'personalize',
      style: 'socratic',
      label: m.learning_tutor_start_personalize(),
      prompt: m.learning_tutor_prompt_personalize(),
    })
  }
  return starters
}
