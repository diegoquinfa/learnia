import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { ReadingLayout } from '#/shared/layout/reading-layout'
import { courseQuery, progressQuery } from '../api/courses.queries'
import type { Step } from '../lib/outline'
import { CourseOutline } from './course-outline'

/** Lesson and quiz pages inside the reading shell, with the course outline at hand. */
export function ReadingPage({
  courseId,
  open,
  children,
}: {
  courseId: string
  open: Pick<Step, 'kind' | 'lessonId'>
  children: ReactNode
}) {
  const { data } = useSuspenseQuery(courseQuery(courseId))
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  return (
    <ReadingLayout
      outline={
        <div className="flex flex-col gap-8">
          <Link
            to="/courses/$courseId"
            params={{ courseId }}
            className="type-heading-sm break-words text-soft transition-colors hover:text-ink"
          >
            {data.course.title}
          </Link>
          <CourseOutline
            courseId={courseId}
            modules={data.modules}
            progress={progress}
            open={open}
          />
        </div>
      }
    >
      {children}
    </ReadingLayout>
  )
}
