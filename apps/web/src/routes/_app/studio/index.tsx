import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { myCoursesQuery } from '#/features/studio/api'
import { StudioPage, StudioPending } from '#/features/studio/studio-page'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/studio/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(myCoursesQuery),
  head: () => pageTitle(m.common_nav_studio()),
  pendingComponent: StudioPending,
  component: StudioPage,
})
