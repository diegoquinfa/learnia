import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_app/studio/new')({
  beforeLoad: () => {
    throw redirect({ to: '/courses/new', replace: true })
  },
})
