import { createFileRoute, redirect } from '@tanstack/react-router'

/** Courses lists what this page used to; `/studio/*` keeps the editors. */
export const Route = createFileRoute('/_app/studio/')({
  beforeLoad: () => {
    throw redirect({ to: '/courses', replace: true })
  },
})
