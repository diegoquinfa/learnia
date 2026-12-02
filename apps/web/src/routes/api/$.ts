import { env } from 'cloudflare:workers'
import { api, type ApiBindings } from '@learnia/api'
import { createFileRoute } from '@tanstack/react-router'

const handleApi = ({ request }: { request: Request }) => {
  return api.fetch(request, env as ApiBindings)
}

export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      GET: handleApi,
      POST: handleApi,
      PUT: handleApi,
      PATCH: handleApi,
      DELETE: handleApi,
      OPTIONS: handleApi,
      HEAD: handleApi,
    },
  },
})
