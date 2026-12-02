# `apps/api` (`@learnia/api`) — Hono Backend & MCP Server

Modular Hono API package imported and mounted at `/api/*` by `apps/web` (single Cloudflare Worker), while remaining testable and runnable standalone via Wrangler.

## Architecture (Vertical Slicing + Clean Architecture)

```text
src/
  shared/             # Cross-cutting infra: error handler, Hono env types, crypto, auth middleware
  modules/
    system/           # Health check & system metadata
    auth/             # Better Auth (D1), first-run super_admin, /api/me capabilities
    invites/          # Unified instance & course invite links
    courses/          # Course -> Module -> Lesson -> Quiz authoring & members
    learning/         # Per-user lesson progress, quiz attempts, notes
    ai/               # BYOK/instance key resolution, 2-phase generation, Socratic tutor
    mcp/              # @tanstack/ai-mcp server reusing application use cases
  index.ts            # Composition root: mounts module routes, OpenAPI, and Scalar
```

Inside each module, dependencies point inward:
`presentation/` → `application/` → `domain/` ← `infrastructure/`

- **`domain/`**: pure rules, policies, and repository ports (no Hono or Drizzle imports).
- **`application/`**: one file per use case (vertical slice).
- **`infrastructure/`**: Drizzle/D1 repositories and external adapters.
- **`presentation/`**: thin Hono OpenAPI routes with Zod validation.

## Built-in Endpoints

| Path | Description |
|------|-------------|
| `GET /api/health` | Service health check |
| `GET /api/openapi.json` | OpenAPI 3.1 specification |
| `GET /api/docs` | Interactive Scalar API reference |

## Error & i18n Contract

Use cases throw `DomainError(code, status, params?)` from `@learnia/domain`. `shared/errors.ts` maps every error to:

```json
{
  "error": {
    "code": "INVITE_EXPIRED",
    "params": {},
    "message": "This invitation has expired."
  }
}
```

`message` is localized via `@learnia/i18n` using `Accept-Language` (fallback `en`); the frontend translates `code` + `params` using the active Paraglide locale.
