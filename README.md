# Learnia

Open-source, self-hosted AI learning platform deployed as a single Cloudflare Worker with Cloudflare D1. Users create structured courses (reading/explanations and quizzes), study individually or in invited groups with independent per-user progress, and use either in-app AI (BYOK or an optional instance key) or an OAuth 2.1 MCP server connected to external AI clients.

> [!NOTE]
> **Learnia** is a working title. See [docs/architecture.md](./docs/architecture.md) for the RBAC model, D1 schema, and AI/MCP design.

## Required Environment Variables & Secrets

| Variable | Required | Purpose |
|----------|----------|---------|
| `BETTER_AUTH_URL` | Yes | Public base URL of the instance (no trailing path), e.g. `http://localhost:3000` locally or `https://learnia.example.com` in production. Also sets the MCP resource identifier (`${BETTER_AUTH_URL}/api/mcp`). |
| `BETTER_AUTH_SECRET` | Yes | Random secret (at least 32 bytes) used by Better Auth to sign sessions, cookies, and OAuth state. |
| `ENCRYPTION_SECRET` | Yes | Random secret (at least 32 bytes) used for AES-GCM encryption at rest of user BYOK and instance AI API keys in D1. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | No | Comma-separated list of additional trusted origins accepted by Better Auth (for example `http://localhost:3000,https://staging.example.com`). |

Generate random secrets with:

```bash
openssl rand -hex 32
```

For local development, place these values in `apps/web/.dev.vars` or `apps/web/.env.local` (both are gitignored). The dev server reports `BETTER_AUTH_TRUSTED_ORIGINS` as missing when it is not set: it is optional, so ignore it.

## Local Development

```bash
# 1. Install dependencies
pnpm install

# 2. Compile Paraglide i18n messages
pnpm --filter @learnia/i18n build

# 3. Apply D1 migrations locally and start the dev server (TanStack Start + Hono on Cloudflare Workers runtime, port 3000)
pnpm --filter web dev
```

Local data lives in `apps/web/.cloudflare/state`. Data from before the move to `cf`, in `apps/web/.wrangler/state`, is not read.

### First-Run Setup

1. Open `http://localhost:3000/setup` (an empty instance redirects there automatically).
2. Create the first account. It is assigned the `super_admin` role automatically, while `registration_mode` defaults to `invite_only`.
3. Create instance or course invites from `/admin` or a course or program editor, or switch registration mode to `open` in `/admin`.

## Self-Hosting on Cloudflare Workers

Learnia needs the **Workers Paid** plan. The Free plan allows 10 ms of CPU per request, and signing in or opening a page takes more: see the [measurements](./docs/course-writing.md#cloudflare-plan).

Run these steps once to deploy your own instance:

```bash
# 0. Sign in to the Cloudflare account that will host it, and check which one it is
pnpm --filter web exec cf auth login
pnpm --filter web exec cf auth whoami

# 1. Create a D1 database
pnpm --filter web exec cf d1 create --name learnia-db

# 2. Paste the returned ID into DATABASE_ID in apps/web/cloudflare.config.ts,
#    and replace the hostname in `domains` with yours (its zone must be in the same account)

# 3. Apply D1 migrations to the remote database
pnpm --filter web exec cf d1 migrations apply <DATABASE_ID> --dir ../../packages/db/migrations

# 4. Write the required secrets, and any optional one, one NAME=value per line, in apps/web/.env.production.local (gitignored)

# 5. Build i18n catalogs and deploy the single Worker with its secrets
pnpm --filter @learnia/i18n build
pnpm --filter web run deploy --secrets-file .env.production.local
```

Later deploys keep the secrets: `pnpm --filter web run deploy` is enough, after applying any new migration (step 3).

Then open `https://<your-domain>/setup` to create the `super_admin` account.

## Connecting External MCP Clients

Point MCP clients (Claude, Gemini, Antigravity, etc.) to `<BETTER_AUTH_URL>/api/mcp`.

- Unauthenticated requests return `401` with an RFC 9728 `WWW-Authenticate` header referencing `/.well-known/oauth-protected-resource/api/mcp`.
- The Worker serves `/.well-known/oauth-protected-resource`, `/.well-known/oauth-protected-resource/api/mcp`, `/.well-known/oauth-authorization-server`, `/.well-known/oauth-authorization-server/api/auth`, `/.well-known/openid-configuration`, and `/.well-known/openid-configuration/api/auth` with public CORS.
- Dynamic client registration (`/api/auth/oauth2/register`) is open for public PKCE clients so external clients do not need manual pre-registration. Every token grant still requires PKCE, user login at `/login`, and explicit user approval at `/consent`.
- MCP exposes all 15 tools (read, learning, and authoring), enforced per user and per course role. Banned users are rejected with `401` on every request even if they hold an unexpired token.

## In-App AI

In-app chat (`POST /api/ai/chat`) is read-only in all modes:

- **Tutor mode** (`mode: "tutor"`, `tutorStyle: "socratic" | "qa"`): uses only the 5 read tools (`list_my_courses`, `get_course_outline`, `get_next_lesson`, `get_lesson_content`, `get_my_progress`). Quiz answer keys are never returned to students.
- **Author mode** (`mode: "author"`): uses only 3 read tools (`list_my_courses`, `get_course_outline`, `get_lesson_content`). It only drafts outlines, lessons, and quizzes; the author reviews and saves them in the editors.

The course editor can also write every empty lesson in the background with a Cloudflare Workflow, which the deploy creates. It produces drafts that learners do not see until an editor publishes them. See [docs/course-writing.md](./docs/course-writing.md).

## Common Commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Run workspace dev tasks via Turborepo |
| `pnpm test` | Run Vitest unit and HTTP integration tests (in-memory D1 with FK and 100-param enforcement) |
| `pnpm build` | Build all packages and the Cloudflare Worker bundle |
| `pnpm check-types` | Type-check all apps and packages |
| `pnpm lint` | Lint the workspace with `oxlint` |
| `pnpm format` | Format code with `oxfmt` |
| `pnpm --filter @learnia/db db:generate` | Generate a Drizzle migration from `packages/db/src/schema` |
| `pnpm --filter @learnia/i18n build` | Compile Paraglide i18n message catalogs |
| `pnpm --filter web cf-typegen` | Regenerate Cloudflare Worker `Env` types |

## Monorepo Structure

| Path | Package | Responsibility |
|------|---------|----------------|
| [`apps/web`](./apps/web/README.md) | `web` | TanStack Start frontend + Cloudflare Worker entrypoint (mounts Hono at `/api/$` and discovery at `/.well-known/$`) |
| [`apps/api`](./apps/api/README.md) | `@learnia/api` | Hono API: vertical slices, OpenAPI/Scalar, Better Auth, in-app AI, and MCP server |
| `packages/domain` | `@learnia/domain` | Shared Zod schemas, RBAC capability helpers, `ErrorCode`, and `DomainError` |
| `packages/db` | `@learnia/db` | Drizzle ORM schema and Cloudflare D1 migrations |
| `packages/i18n` | `@learnia/i18n` | Paraglide JS (`en`, `es`) message catalogs and compile-time `ErrorCode` translator |
| `packages/ui` | `@repo/ui` | Shared React UI primitives |
| [`docs/architecture.md`](./docs/architecture.md) | — | Product architecture, RBAC, D1 schema, and AI/MCP design |
| [`docs/v1-checklist.md`](./docs/v1-checklist.md) | — | What v1 had to include |
