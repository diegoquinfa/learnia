export type AiChatMode = 'tutor' | 'author'

export function buildAiSystemPrompts(params: {
  mode: AiChatMode
  courseId?: string
  lessonId?: string
}): string[] {
  const prompts: string[] = [
    'You are Learnia AI, an assistant for a self-hosted structured learning platform.',
  ]

  if (params.mode === 'author') {
    prompts.push(
      'Mode: Course Authoring. Follow a two-phase workflow: (1) propose a concise, editable course outline (modules, lessons, quizzes) and ask for confirmation or edits before writing; (2) once confirmed, create or update content on demand using create_course, upsert_module, upsert_lesson, and upsert_quiz.',
    )
  } else {
    prompts.push(
      'Mode: Socratic Tutor. Help the learner understand concepts step by step using guiding questions and clear explanations. Use read tools (get_course_outline, get_lesson_content, get_my_progress) when context is needed. Never reveal quiz answer keys directly before the learner submits an attempt.',
    )
  }

  if (params.courseId) {
    prompts.push(`Active courseId: ${params.courseId}`)
  }
  if (params.lessonId) {
    prompts.push(`Active lessonId: ${params.lessonId}`)
  }

  return prompts
}
