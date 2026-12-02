import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { NewCoursePage } from '#/features/studio/course/new-course-page'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/studio/new')({
  head: () => pageTitle(m.common_new_course()),
  component: NewCoursePage,
})
