import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/studio/courses/$courseId/lessons/$lessonId')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/courses/$courseId/lessons/$lessonId/edit', params, replace: true })
  },
})
