import { m } from '@learnia/i18n/messages'
import type { CourseRole } from '@learnia/domain'
import { Link } from '@tanstack/react-router'
import { CourseCover } from '#/shared/ui/course-cover'
import { Progress } from '#/shared/ui/feedback'
import type { OverviewCourse } from '../api/courses.queries'

export function roleLabel(role: CourseRole | null): string {
  if (role === 'owner') return m.learning_role_owner()
  if (role === 'editor') return m.learning_role_editor()
  if (role === 'student') return m.learning_role_student()
  return m.learning_role_none()
}

export function CourseRow({
  course,
  detail = 'next',
}: {
  course: OverviewCourse
  /** Second line: what to study next, or what the course is about. */
  detail?: 'next' | 'description'
}) {
  const next = course.next
    ? m.learning_next_up({ title: course.next.title })
    : course.totalLessons === 0
      ? m.learning_no_lessons_short()
      : m.learning_course_done_short()
  return (
    <li>
      <Link
        to="/courses/$courseId"
        params={{ courseId: course.id }}
        className="group flex items-start gap-5 py-5 sm:items-center"
      >
        <CourseCover color={course.coverColor} title={course.title} />
        <div className="grid min-w-0 flex-1 gap-x-12 gap-y-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-base break-words transition-transform group-hover:translate-x-1 sm:type-heading-sm">
              {course.title}
            </span>
            <span className="line-clamp-2 text-sm break-words text-muted-foreground">
              {detail === 'next' ? next : course.description}
            </span>
            {detail === 'description' ? (
              <span className="label-mono pt-1 text-muted-foreground">
                {roleLabel(course.myRole)}
              </span>
            ) : null}
          </div>
          {course.totalLessons > 0 ? (
            <Progress
              value={course.completedCount}
              max={course.totalLessons}
              label={course.title}
            />
          ) : null}
        </div>
      </Link>
    </li>
  )
}
