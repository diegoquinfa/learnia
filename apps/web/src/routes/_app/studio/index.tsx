import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { StudioPage, StudioPending } from '#/features/studio/course/studio-page'
import { myCoursesQuery } from '#/features/studio/queries'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/studio/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(myCoursesQuery),
  head: () => pageTitle(m.common_nav_studio()),
  pendingComponent: StudioPending,
  component: StudioPage,
})
