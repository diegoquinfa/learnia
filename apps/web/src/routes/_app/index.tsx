import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { LearningPage } from '#/features/learning/learning-page'
import { overviewQuery } from '#/features/learning/queries'
import { ListPending } from '#/features/learning/states'
import { pageTitle } from '#/shared/lib/page-title'

export const Route = createFileRoute('/_app/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery),
  head: () => pageTitle(m.common_nav_learning()),
  component: LearningPage,
  pendingComponent: ListPending,
})
