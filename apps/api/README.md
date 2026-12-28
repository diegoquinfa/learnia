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
    invites/          # Unified instance, course, and program invite links
    courses/          # Course -> Module -> Lesson -> Quiz CRUD, outline ordering, course members
    programs/         # Optional course containers: ordering, members, live access to their courses
    learning/         # Per-user lesson progress, quiz attempts, notes, overview, practice evidence, flashcards, adaptive review
    ai/               # Encrypted BYOK/instance AI config, live model discovery, in-app chat (tutor + author), background course writing, hourly AI usage analytics
    memory/           # Private per-learner tutor memory (preferences/observations, undo/forget) and resumable lesson threads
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
- `COURSE_WRITER` (optional): Cloudflare Workflow binding (`CourseWriter`) for background course writing. When omitted, `GET /api/courses/{courseId}/writing` reports `available: false`.
- `BETTER_AUTH_URL`: public base URL of the instance (trailing slashes normalized).
- `BETTER_AUTH_SECRET`: random 32+ byte secret for Better Auth sessions and OAuth signing (`openssl rand -hex 32`).
- `ENCRYPTION_SECRET`: random 32+ byte secret for AES-GCM encryption of AI API keys (`openssl rand -hex 32`).
- `BETTER_AUTH_TRUSTED_ORIGINS` (optional): comma-separated trusted origins for Better Auth.

## Endpoints & Surface

| Path | Description |
|------|-------------|
| `GET /api/health` | Service health check |
| `GET /api/openapi.json` | OpenAPI 3.1 specification |
| `GET /api/docs` | Interactive Scalar API reference (Learnia API + Better Auth schema) |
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
| `POST .../practice/evidence`, `GET .../practice/summary`, `POST\|DELETE .../flashcards` | Idempotent practice outcomes and learner flashcards per lesson |
| `GET /api/courses/{courseId}/adapt/plan`, `POST\|DELETE /api/courses/{courseId}/adapt/skip` | Spaced-review recommendations and concept skip controls |
| `GET\|PUT\|DELETE /api/ai/config`, `/api/admin/ai-config` | Encrypted BYOK and instance AI configuration (`openai`, `anthropic`, `gemini`, `openrouter`, custom `base_url`) |
| `POST /api/ai/models`, `POST /api/admin/ai-models` | Live model discovery from configured or supplied provider credentials |
| `POST /api/ai/chat` | SSE chat (`mode: "tutor" \| "author"`, `tutorStyle: "socratic" \| "qa"`, `activityMode: "chat" \| "practice" \| "assess" \| "review"`, optional `focus` & `threadId`). Never writes course content; tutor mode registers 5 read tools + `save_learner_memory` (learner-scope memory only); author mode registers 3 read tools for drafting. |
| `GET /api/ai/usage`, `GET /api/admin/ai-usage` | Hourly-bucketed AI usage analytics (personal vs instance-wide `super_admin` reports with micro-USD pricing) |
| `GET\|POST\|DELETE /api/courses/{courseId}/writing`, `GET\|DELETE .../lessons/{lessonId}/draft`, `POST .../draft/accept` | Background Cloudflare Workflow course writing and editor draft publishing |
| `GET\|PATCH /api/memory/settings`, `GET\|POST /api/memory`, `PATCH\|DELETE /api/memory/{id}`, `POST /api/memory/{id}/undo`, `DELETE /api/memory/courses/{courseId}` | Opt-in per-learner tutor memory settings, CRUD, 20-revision undo, and course-scope clearing |
| `GET .../tutor/thread`, `POST .../messages`, `POST .../reset`, `GET\|DELETE .../history`, `POST .../resume` | Private per-lesson tutor threads, idempotent turn appends, rolling summaries, and archived conversation resumption |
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
