# `apps/web` — TanStack Start & Single Cloudflare Worker Entrypoint

The frontend application and Cloudflare Worker entrypoint for Learnia. It renders the capability-driven workspace UI with TanStack Start and mounts `@learnia/api` (Hono) under `/api/*` so web, API, auth cookies, and MCP run from **one origin and one Worker deploy**.

## Structure

```text
src/
  routes/
    api/$.ts        # Catch-all handler forwarding /api/* to @learnia/api with Cloudflare env
    __root.tsx      # Root layout & providers
    index.tsx       # Default workspace entry
  features/         # UI vertical slices (auth/, courses/, learning/, studio/, admin/)
  components/ui/    # Base shadcn/Tailwind v4 UI primitives
  lib/              # Better Auth client and helpers
```

## Commands

| Command | Description |
|---------|-------------|
| `pnpm --filter web dev` | Start Vite + local Cloudflare Workers dev server on port `3000` |
| `pnpm --filter web build` | Build client assets and Worker SSR bundle (`dist/`) |
| `pnpm --filter web cf-typegen` | Generate `worker-configuration.d.ts` from `wrangler.jsonc` |
| `pnpm --filter web deploy` | Build and deploy the single Worker via Wrangler |
| `pnpm --filter web check-types` | Type-check the app |

## Cloudflare Configuration

Bindings (such as the `DB` D1 database) live in `wrangler.jsonc`. After modifying bindings, run `pnpm --filter web cf-typegen` to keep `Env` types in sync.
