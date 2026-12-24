import { createFileRoute, redirect } from '@tanstack/react-router'
import { fromStudioUrl } from '#/features/studio/lib/old-urls'

/** Links from before the editors moved next to what they edit. */
export const Route = createFileRoute('/_app/studio/$')({
  beforeLoad: ({ location }) => {
    throw redirect({ href: fromStudioUrl(location.pathname), replace: true })
  },
})
