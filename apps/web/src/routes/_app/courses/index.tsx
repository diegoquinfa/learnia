import { createFileRoute } from '@tanstack/react-router'
import { CoursesPage } from '#/features/learning/courses-page'
import { overviewQuery } from '#/features/learning/queries'
import { ListPending } from '#/features/learning/states'

export const Route = createFileRoute('/_app/courses/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(overviewQuery),
  component: CoursesPage,
  pendingComponent: ListPending,
})
