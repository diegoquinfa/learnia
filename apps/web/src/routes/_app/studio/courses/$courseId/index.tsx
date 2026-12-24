import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/studio/courses/$courseId/')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/courses/$courseId/edit', params, replace: true })
  },
})
