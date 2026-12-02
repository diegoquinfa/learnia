import { createFileRoute } from '@tanstack/react-router'
import { LearningPage } from '#/features/learning/learning-page'
import { overviewQuery } from '#/features/learning/queries'
import { ListPending } from '#/features/learning/states'

export const Route = createFileRoute('/_app/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery),
  component: LearningPage,
  pendingComponent: ListPending,
})
