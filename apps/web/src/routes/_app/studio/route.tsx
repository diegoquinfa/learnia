import { createFileRoute } from '@tanstack/react-router'
import { requireStudio } from '#/shared/auth/session'

export const Route = createFileRoute('/_app/studio')({ beforeLoad: requireStudio })
