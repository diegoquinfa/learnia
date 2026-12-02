# `apps/api` (`@learnia/api`) — Hono Backend & MCP Server

Modular Hono API package mounted at `/api/$` (plus `/.well-known/$` for OAuth/MCP discovery) by `apps/web` in a single Cloudflare Worker.

## Architecture (Vertical Slicing)

```text
src/
  shared/             # Error handler, OpenAPIHono factory (createOpenApiApp), env types, AES-GCM crypto
  modules/
    system/           # Health check
    auth/             # Better Auth (D1), first-run super_admin, /api/me capabilities, auth middleware
    admin/            # Instance settings and user role/ban management (super_admin)
    invites/          # Unified instance and course invite links
    courses/          # Course -> Module -> Lesson -> Quiz CRUD, outline ordering, course members
    learning/         # Per-user lesson progress, quiz attempts (with stored result snapshots), notes, overview
    ai/               # Encrypted BYOK/instance key config and read-only in-app AI chat (tutor + author drafting)
    programs/         # Optional course containers: ordering, members, live access to their courses
    mcp/              # @tanstack/ai-mcp server (all 15 tools) + /.well-known discovery handler
  index.ts            # Composition root: mounts module routes, OpenAPI, Scalar, and exports handleWellKnownRequest
```

Inside each module, dependencies point inward:
`presentation/` → `application/` → `domain/` ← `infrastructure/`

- **`domain/`**: pure rules and policies (no Hono or Drizzle imports).
- **`application/`**: use cases.
- **`infrastructure/`**: Drizzle/D1 repositories and external adapters.
- **`presentation/`**: OpenAPI Hono routes built with `createOpenApiApp()`, Zod schemas, and MCP tool definitions.

## Required Bindings & Secrets

Provided per request via Cloudflare Worker `c.env`:

- `DB`: Cloudflare D1 database binding (`learnia-db`).
- `BETTER_AUTH_URL`: public base URL of the instance (trailing slashes normalized).
- `BETTER_AUTH_SECRET`: random 32+ byte secret for Better Auth sessions and OAuth signing (`openssl rand -hex 32`).
- `ENCRYPTION_SECRET`: random 32+ byte secret for AES-GCM encryption of AI API keys (`openssl rand -hex 32`).
- `BETTER_AUTH_TRUSTED_ORIGINS` (optional): comma-separated trusted origins for Better Auth.

## Endpoints & Surface

| Path | Description |
|------|-------------|
| `GET /api/health` | Service health check |
| `GET /api/openapi.json` | OpenAPI 3.1 specification |
| `GET /api/docs` | Interactive Scalar API reference |
| `ALL /api/auth/*` | Better Auth email/password, session, JWKS, and OAuth 2.1 endpoints |
| `GET /api/me` | Current user profile and capabilities (`canCreateCourses`, `canManageInstance`, `canAccessStudio`, `hasInAppAi`) |
| `GET\|PATCH /api/admin/settings` | Instance registration mode (`super_admin`) |
| `GET /api/admin/users`, `PATCH /api/admin/users/{userId}` | User listing, role changes, and banning with session revocation (`super_admin`) |
| `POST\|GET /api/invites`, `DELETE /api/invites/{id}`, `GET /api/invites/{token}`, `POST /api/invites/{token}/accept` | Instance, course, and program invite lifecycle (`programId` excludes `courseId` and only grants `student`) |
| `GET\|POST /api/courses`, `GET\|PATCH\|DELETE /api/courses/{courseId}`, `PUT /api/courses/{courseId}/order` | Course CRUD, `scope=all` for `super_admin`, and atomic outline reordering |
| `GET\|POST /api/programs`, `GET\|PATCH\|DELETE /api/programs/{programId}`, `PUT .../courses`, `GET .../members`, `DELETE .../members/{userId}` | Program CRUD, complete ordered course list, and program members |
| `GET\|PATCH\|DELETE /api/courses/{courseId}/members` | Course member listing (student email redaction), updates, and self-leave |
| `POST\|PATCH\|DELETE` modules, lessons, and `PUT\|DELETE` quizzes under `/api/courses/{courseId}/...` | Course content authoring |
| `GET /api/learning/overview`, `GET /api/courses/{courseId}/progress`, `PUT .../progress`, `POST\|GET .../quiz/attempts`, `GET\|PUT .../note` | Per-user learning state and persisted quiz attempt snapshots |
| `GET\|PUT\|DELETE /api/ai/config`, `/api/admin/ai-config` | Encrypted BYOK and instance AI configuration |
| `POST /api/ai/chat` | Read-only SSE chat (`mode: "tutor" \| "author"`, `tutorStyle: "socratic" \| "qa"`). Author mode drafts only; no write tools are registered in-app. |
| `ALL /api/mcp` | OAuth 2.1 MCP server exposing all 15 tools; rejects banned users with `401` on every request |
| `GET\|HEAD\|OPTIONS /.well-known/*` | Mounted by `apps/web` via `handleWellKnownRequest`; serves Better Auth protected-resource, AS, and OIDC discovery metadata with public CORS; unknown paths return `404` |

## Error & i18n Contract

Domain and application layers throw `DomainError(code, status, params?)` from `@learnia/domain`. Request validation failures (`createOpenApiApp` `defaultHook`) and malformed JSON (`HTTPException(400)`) are also normalized by `shared/errors.ts` into the same envelope:

```json
{
  "error": {
    "code": "INVITE_MAX_USES_REACHED",
    "params": { "maxUses": 1 },
    "message": "This invitation has reached its maximum number of uses (1)."
  }
}
```

`message` is localized via `@learnia/i18n` using `Accept-Language` (fallback `en`); the frontend translates `code` and `params` using the active Paraglide locale.
