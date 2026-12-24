import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import type { CourseOutline } from '#/features/learning/api/courses.queries'

const linkClass = 'break-words transition-colors hover:text-ink'

/** The reader's breadcrumb, between editors. */
export function EditorBreadcrumb({
  courseId,
  lessonId,
  outline,
  quiz = false,
}: {
  courseId: string
  lessonId: string
  outline: CourseOutline
  quiz?: boolean
}) {
  const mod = outline.modules.find(({ lessons }) => lessons.some(({ id }) => id === lessonId))
  // Counted over the whole course, like the reader does.
  const lessons = outline.modules.flatMap((item) => item.lessons)
  const number = lessons.findIndex(({ id }) => id === lessonId) + 1
  const lesson = `${m.common_lesson()} ${number} / ${lessons.length}`
  const separator = (
    <span aria-hidden className="text-faint">
      /
    </span>
  )
  return (
    <nav
      aria-label={m.learning_breadcrumb()}
      className="label-mono flex flex-wrap items-center gap-x-2 text-muted-foreground tabular-nums"
    >
      <Link to="/courses/$courseId/edit" params={{ courseId }} className={linkClass}>
        {outline.course.title}
      </Link>
      {separator}
      {mod ? (
        <>
          <span className="break-words">{mod.title}</span>
          {separator}
        </>
      ) : null}
      {quiz ? (
        <>
          <Link
            to="/courses/$courseId/lessons/$lessonId/edit"
            params={{ courseId, lessonId }}
            className={linkClass}
          >
            {lesson}
          </Link>
          {separator}
          <span>{m.common_quiz()}</span>
        </>
      ) : (
        <span>{lesson}</span>
      )}
    </nav>
  )
}
