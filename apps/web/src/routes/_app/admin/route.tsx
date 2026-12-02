import { createFileRoute } from '@tanstack/react-router'
import { requireAdmin } from '#/shared/auth/session'

export const Route = createFileRoute('/_app/admin')({ beforeLoad: requireAdmin })
