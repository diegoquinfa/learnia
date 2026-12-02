import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { PlaceholderPage } from '#/shared/layout/status-pages'

export const Route = createFileRoute('/_app/courses/$courseId/lessons/$lessonId/quiz/attempts')({
  staticData: { reading: true },
  component: () => <PlaceholderPage title={m.common_attempts()} />,
})
