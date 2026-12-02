# Learnia

Open-source, self-hosted AI learning platform built to deploy as a **single Cloudflare Worker**. Create structured courses (reading/explanations → quizzes) with AI, study alone or invite small groups with independent per-user progress, and choose between in-app AI (BYOK) or zero-extra-API-cost learning through an OAuth-protected MCP server.

> [!NOTE]
> **Learnia** is a working title. See [docs/architecture.md](./docs/architecture.md) for the full product vision, RBAC model, domain schema, and MCP design.

## Quick Start

```bash
# 1. Install workspace dependencies
pnpm install

# 2. Compile Paraglide i18n messages
pnpm --filter @learnia/i18n build

# 3. Start local development (TanStack Start + Hono on Cloudflare Workers runtime)
pnpm --filter web dev
```

## Common Commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Run workspace dev tasks via Turborepo |
| `pnpm build` | Build all packages and the Cloudflare Worker bundle |
| `pnpm check-types` | Type-check all apps and packages |
| `pnpm lint` | Lint the workspace with `oxlint` |
| `pnpm format` | Format code with `oxfmt` |
| `pnpm --filter web cf-typegen` | Regenerate Cloudflare Worker `Env` types |

## Monorepo Structure

| Path | Package | Responsibility |
|------|---------|----------------|
| [`apps/web`](./apps/web/README.md) | `web` | TanStack Start frontend + single Cloudflare Worker entrypoint (mounts Hono at `/api/*`) |
| [`apps/api`](./apps/api/README.md) | `@learnia/api` | Hono backend: modular vertical slices, OpenAPI/Scalar, Better Auth, and MCP server |
| `packages/domain` | `@learnia/domain` | Shared Zod schemas, two-level RBAC/capability rules, `ErrorCode` and `DomainError` |
| `packages/db` | `@learnia/db` | Drizzle ORM schema and Cloudflare D1 migrations |
| `packages/i18n` | `@learnia/i18n` | Paraglide JS (`en`, `es`) split by module + compile-time `ErrorCode` translator |
| `packages/ui` | `@repo/ui` | Shared React UI primitives |
| [`docs/architecture.md`](./docs/architecture.md) | — | Product foundations, RBAC, D1 schema, AI/MCP design, and v1 checklist |

## Tech Stack

- **Runtime & Deployment:** Cloudflare Workers (single Worker) + Cloudflare D1
- **Frontend:** TanStack Start, TanStack Query, TanStack Form, TanStack Table, Tailwind CSS v4
- **Backend:** Hono, `@hono/zod-openapi`, Scalar (`/api/docs`), Drizzle ORM
- **Auth & MCP:** Better Auth + `@better-auth/mcp` (OAuth 2.1) + `@tanstack/ai` / `@tanstack/ai-mcp`
- **i18n & Tooling:** Paraglide JS, Turborepo, `oxlint`, `oxfmt`
