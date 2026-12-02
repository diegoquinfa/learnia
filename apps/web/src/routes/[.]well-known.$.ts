import { env } from 'cloudflare:workers'
import { handleWellKnownRequest, type ApiBindings } from '@learnia/api'
import { createFileRoute } from '@tanstack/react-router'

const handleWellKnown = ({ request }: { request: Request }) => {
  return handleWellKnownRequest(request, env as ApiBindings)
}

export const Route = createFileRoute('/.well-known/$')({
  server: {
    handlers: {
      GET: handleWellKnown,
      HEAD: handleWellKnown,
      OPTIONS: handleWellKnown,
    },
  },
})
