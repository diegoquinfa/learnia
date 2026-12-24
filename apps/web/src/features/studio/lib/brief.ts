import { m } from '@learnia/i18n/messages'
import type { CourseSize } from './ai-draft'

export type Level = 'any' | 'beginner' | 'intermediate' | 'advanced'

export type Brief = { topic: string; goal: string; level: Level; size: CourseSize }

export const EMPTY_BRIEF: Brief = { topic: '', goal: '', level: 'any', size: 'medium' }

export const LEVELS: Record<Level, () => string> = {
  any: () => m.writer_level_any(),
  beginner: () => m.writer_level_beginner(),
  intermediate: () => m.writer_level_intermediate(),
  advanced: () => m.writer_level_advanced(),
}

/** The brief as one text the author can read and edit later. The size only matters to the outline. */
export function briefText({ topic, goal, level }: Brief): string {
  return [
    topic.trim(),
    goal.trim() && `${m.writer_goal_label()}: ${goal.trim()}`,
    level !== 'any' && `${m.writer_level()}: ${LEVELS[level]()}`,
  ]
    .filter(Boolean)
    .join('\n')
}
