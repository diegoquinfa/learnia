import { createFileRoute } from '@tanstack/react-router'
import { myCoursesQuery } from '#/features/studio/api'
import { StudioPage } from '#/features/studio/studio-page'

export const Route = createFileRoute('/_app/studio/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(myCoursesQuery),
  component: StudioPage,
})
