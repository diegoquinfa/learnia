import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { Button } from '#/shared/ui/button'
import { Progress } from '#/shared/ui/feedback'
import { Section } from '#/shared/ui/page'
import type { OverviewCourse } from '../api/courses.queries'
import { courseRings } from '../lib/course-rings'
import { courseState } from '../lib/course-state'
import { CoursePlate } from './course-plate'

const LIMIT = 6

/** Gallery of the latest course plates, a swipeable row on phones. Courses holds all of them, in program order. */
export function MyCourses({ courses }: { courses: OverviewCourse[] }) {
  return (
    <Section
      title={m.learning_my_courses()}
      action={
        <Button asChild variant="link" size="inline">
          <Link to="/courses" viewTransition>
            {m.learning_view_all()} <span aria-hidden>→</span>
          </Link>
        </Button>
      }
    >
      <ul className="-mx-5 flex snap-x scroll-px-5 gap-4 overflow-x-auto px-5 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-12 md:overflow-visible md:px-0 lg:grid-cols-3">
        {courses.slice(0, LIMIT).map((course) => (
          <li
            key={course.id}
            className="w-[64%] max-w-72 shrink-0 snap-start md:w-auto md:max-w-none"
          >
            <Link
              to="/courses/$courseId"
              params={{ courseId: course.id }}
              viewTransition
              className="group flex flex-col gap-4 md:gap-5"
            >
              <CoursePlate
                course={course}
                rings={courseRings(course.lessonsDone, course.next)}
                morph
                className="aspect-[4/3] w-full"
                artClassName="inset-x-0 -bottom-[45%] mx-auto w-[92%]"
              />
              <span className="flex min-w-0 flex-col gap-2">
                <span className="label-mono truncate text-muted-foreground">
                  {course.programTitle ?? m.common_course()}
                </span>
                <span className="truncate text-base md:type-heading-sm md:whitespace-normal md:break-words">
                  {course.title}
                </span>
                <span className="truncate text-sm text-muted-foreground">
                  {course.next ? (
                    m.learning_next_up({ title: course.next.title })
                  ) : courseState(course) === 'completed' ? (
                    <span className="text-correct">
                      <span aria-hidden>✓ </span>
                      {m.learning_course_done_short()}
                    </span>
                  ) : (
                    m.learning_no_lessons_short()
                  )}
                </span>
              </span>
              {course.totalLessons > 0 ? (
                <Progress
                  value={course.completedCount}
                  max={course.totalLessons}
                  label={course.title}
                />
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  )
}
