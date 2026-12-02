# Learnia — Product & Architecture Foundations

Learnia (working title) is an open-source, self-hosted AI learning platform deployed as a **single Cloudflare Worker**. Users create structured courses (reading/explanations → quizzes) with AI assistance, study individually or invite small groups, and choose between in-app AI (BYOK) or zero-extra-API-cost learning through an OAuth-protected MCP server connected to external AI clients (Claude, Gemini, Antigravity CLI, etc.).

## Core Decisions

| Area | Decision | Why |
|------|----------|-----|
| **Product model** | Personal & small-group learning workspace, not a public MOOC | Keeps UX focused and self-hosting lightweight while supporting private study groups |
| **Learning loop** | Reading / explanation → quizzes, with optional in-app Q&A & Socratic tutor | Clear progression with measurable state (lesson completion + quiz attempts) |
| **Deployment topology** | **Single Cloudflare Worker** — TanStack Start mounts Hono under `/api/*` | One deploy, same-origin auth cookies, zero CORS friction for self-hosters |
| **Backend & API docs** | Hono + Drizzle ORM (Cloudflare D1) + OpenAPI + Scalar | Type-safe edge API with built-in interactive API reference |
| **Authentication** | Better Auth (Drizzle SQLite adapter, per-request `createAuth(env)`) + `@better-auth/mcp` | Standard session auth for web + OAuth 2.1 / RFC 9728 auth for external MCP clients |
| **AI & MCP** | `@tanstack/ai` + `@tanstack/ai-react` + `@tanstack/ai-mcp` (`createMCPServer`) | Define tools once with `toolDefinition()` and serve both in-app `chat()` and external MCP clients |
| **Frontend ecosystem** | TanStack Start, TanStack Query, TanStack Form, TanStack Table | Cohesive, end-to-end type-safe React stack |
| **Access model** | First visitor creates `super_admin`; closed registration via invite (`invite_only` setting) | Safe default for self-hosted instances; extensible to open registration later via config |
| **Authorization** | Two-level RBAC (Instance role + Course role) + `can_invite` flag | Avoids global role explosion; one user can own Course A and be a student in Course B |
| **AI key resolution** | `User BYOK` → optional `Instance Key` → `MCP-only` mode | Supports both zero-config friend groups and zero-cost self-hosting |
| **Course generation** | Two-phase: generate editable outline first, then lessons/quizzes on demand | Avoids Worker execution limits, reduces token waste, keeps user in control |
| **Dashboard UX** | Single capability-driven workspace (no separate role dashboards) | Prevents duplicated UI; backend `/api/me` drives navigation and route guards |
| **Env & tooling** | Generated Cloudflare Worker `Env` types (no T3Env) + `oxlint` + `oxfmt` | Matches Workers `c.env` runtime model with fast zero-bloat linting/formatting |

## System Overview

```mermaid
flowchart LR
  Browser["Browser (TanStack Start UI)"] -->|"Same-origin SSR & /api/*"| Worker["Single Cloudflare Worker"]
  Client["External AI Clients (Claude, Gemini, Antigravity)"] -->|"OAuth 2.1 + MCP (/api/mcp)"| Worker

  subgraph Worker["Single Cloudflare Worker (apps/web)"]
    SSR["TanStack Start (Routes + SSR)"]
    API["Hono App mounted at /api/*"]
    Auth["Better Auth + @better-auth/mcp"]
    MCP["@tanstack/ai-mcp (createMCPServer)"]
    OpenAPI["OpenAPI + Scalar (/api/docs)"]
    Core["Shared Domain & Use Cases"]
  end

  SSR --> API
  API --> Auth
  API --> MCP
  API --> OpenAPI
  API --> Core
  MCP --> Core
  Core --> D1["Cloudflare D1 (SQLite / Drizzle)"]
  Core --> AI["@tanstack/ai (BYOK / Instance Key)"]
```

## Access Control & Invitations

### 1. Two-Level RBAC

**Instance-level role** (governs server resources and creation rights):

| Role | Capabilities |
|------|-------------|
| `super_admin` | First-run owner. Manages instance settings, users, global invites, and optional instance AI key. |
| `creator` | Creates courses and manages members/invites for their own courses. |
| `learner` | Studies invited courses and tracks personal progress. Cannot create courses. |

**Course-level role** (`course_members`, governs actions inside a specific course):

| Role | Capabilities |
|------|-------------|
| `owner` | Full control over the course: edit structure/content, manage members/invites, delete course. |
| `editor` | Edits modules, lessons, and quizzes; manages course invites. |
| `student` | Reads lessons, takes quizzes, saves personal progress and notes. Can invite others only if `can_invite = true`. |

### 2. Unified Invite Model

A single `invites` table handles both instance onboarding and course sharing:

- **Instance invite** (`course_id = NULL`, created by `super_admin`): registers a new user with `instance_role` (`creator` or `learner`).
- **Course invite** (`course_id != NULL`, created by `owner`, `editor`, or `student` with `can_invite`):
  - Existing user → joins `course_members` immediately.
  - New user → registers as `learner` and joins `course_members` in one flow.
- **Safety controls**: every invite has `token_hash`, `expires_at`, `max_uses`, `uses_count`, and `revoked_at`.

## Domain Model (Cloudflare D1)

Course content (shared template) is strictly separated from per-user learning state so multiple learners can study the same course independently.

| Group | Core Tables | Notes |
|-------|-------------|-------|
| **Identity & Auth** | Better Auth schema (`user`, `session`, `account`, `verification`, `jwks`, OAuth/MCP tables) + `instance_settings`, `invites` | `instance_settings` stores `registration_mode` (`invite_only`) and optional encrypted instance AI config |
| **Course Content** | `courses`, `modules`, `lessons`, `quizzes`, `quiz_questions` | Ordered structure; editable manually or generated via AI / MCP |
| **Collaboration** | `course_members` | `(course_id, user_id, role, can_invite)` |
| **Learning State** | `lesson_progress`, `quiz_attempts`, `lesson_notes` | Always scoped to `user_id`; feeds both Web progress bars and MCP tools |
| **AI Config** | `user_ai_configs` | Per-user provider, model, and encrypted API key |

## AI & MCP Layer

### Key Resolution & Security

`resolveAiProvider(userId)` evaluates in order:
1. User's own BYOK configuration (`user_ai_configs`).
2. Instance-level shared key (`instance_settings`), if enabled by `super_admin`.
3. None → in-app AI actions gracefully disable and point the user to MCP connection setup.

> [!IMPORTANT]
> All stored API keys MUST be encrypted at rest using **AES-GCM** with a Worker secret (`ENCRYPTION_SECRET`). Never store raw keys in D1 or return them in API responses.

### Unified Tool Surface (`@tanstack/ai` + `@tanstack/ai-mcp` + `@better-auth/mcp`)

Tools are authored once using TanStack AI `toolDefinition()` and exposed through:
- **In-app AI (`@tanstack/ai`)**: `chat()` with streaming (`@tanstack/ai-react`) for course generation, lesson Q&A, and Socratic tutoring.
- **External MCP server (`@tanstack/ai-mcp` `createMCPServer`)**: mounted on Hono at `/api/mcp` behind `@better-auth/mcp` OAuth 2.1 authorization (`jwt()` + `mcp()`).

Initial tool surface:
- **Read & Navigate**: `list_my_courses`, `get_course_outline`, `get_next_lesson`, `get_lesson_content`, `get_my_progress`
- **Learn & Track**: `submit_quiz_attempt`, `mark_lesson_completed`, `save_lesson_note`
- **Authoring** (requires `creator`/`super_admin` or course `owner`/`editor`): `create_course`, `upsert_module`, `upsert_lesson`, `upsert_quiz`

## Capability-Driven Workspace UI

Instead of separate role-based dashboards, TanStack Start renders one unified workspace driven by `/api/me`:

```json
{
  "user": { "id": "...", "name": "...", "instanceRole": "creator" },
  "capabilities": {
    "canCreateCourses": true,
    "canManageInstance": false,
    "hasInAppAi": true
  }
}
```

- **My Learning (`/`)** — default view for all users: "Continue learning", enrolled courses with progress, and MCP/API setup.
- **Studio (`/studio/*`)** — visible when `canCreateCourses` or user is `editor` on any course. Guarded by route `beforeLoad`.
- **Admin (`/admin/*`)** — visible only when `canManageInstance` (`super_admin`). Guarded by route `beforeLoad`.
- **Course View (`/courses/:courseId`)** — unified lesson/quiz reader; exposes **Edit** mode for `owner`/`editor` and **Invite** action when permitted.
- **Security rule**: frontend hides UI for UX; Hono middleware and domain use cases enforce every permission check.

## Target Monorepo Layout

Clean package boundaries that compile and deploy as **one Cloudflare Worker**, organized with **Modular Vertical Slicing + Clean Architecture** and shared **Paraglide JS** i18n:

```text
apps/
  web/          # TanStack Start app (Cloudflare Worker entrypoint, mounts Hono on /api/*)
    src/
      routes/   # Thin TanStack Router definitions & beforeLoad guards
      features/ # UI vertical slices (auth/, courses/, learning/, studio/, admin/)
      shared/   # Auth client, layout, base UI components
  api/          # Hono app (@learnia/api: REST + OpenAPI/Scalar + Better Auth + MCP server)
    src/
      shared/   # Cross-cutting infra (error handler, crypto, Hono factory, middlewares)
      modules/  # Business vertical slices (system/, auth/, invites/, courses/, learning/, ai/, mcp/)
                # Each module: domain/ -> application/ -> infrastructure/ -> presentation/
packages/
  domain/       # Shared types, Zod schemas, RBAC capabilities, ErrorCode & DomainError
  i18n/         # Paraglide JS (@learnia/i18n): en/es catalogs + type-safe ErrorCode translator
  db/           # Drizzle ORM schema & Cloudflare D1 migrations
  ui/           # Shared React UI components
docs/
  architecture.md
```

### Error & Internationalization Contract

- **Domain emits codes, never UI copy**: use cases throw `DomainError(code, status, params?)` using the closed `ErrorCode` union in `@learnia/domain`.
- **Uniform API error envelope**: `{ error: { code, params?, message } }` where `message` is resolved via `@learnia/i18n` using `Accept-Language` (fallback `en`) for Scalar, logs, and MCP clients, while the Web UI translates `code + params` using the active Paraglide locale.
- **Compile-time coverage**: `@learnia/i18n` maps `Record<ErrorCode, ...>` directly to Paraglide compiled message functions so missing translations fail TypeScript checks.

## v1 Readiness Checklist

- [ ] Replace starter `apps/web` with TanStack Start (Cloudflare Workers) and remove unused starter `apps/docs`
- [ ] Configure `oxlint` and `oxfmt` at the monorepo root
- [ ] Create `packages/db` (Drizzle + local D1) and `packages/domain` (Zod + RBAC capabilities)
- [ ] Create `packages/api` (Hono + OpenAPI/Scalar + Better Auth + `@better-auth/mcp`) and mount it at `apps/web` `/api/$`
- [ ] Implement first-run Super Admin setup, `/api/me`, unified `invites`, and two-level RBAC middleware
- [ ] Build Course → Module → Lesson → Quiz CRUD + per-user progress tracking
- [ ] Add encrypted BYOK / Instance AI layer (`@tanstack/ai`) with 2-phase course generation + Socratic tutor
- [ ] Expose shared `toolDefinition()` tools via `@tanstack/ai-mcp` (`createMCPServer`) behind `@better-auth/mcp`

## Next Step

Scaffold the monorepo foundation: `oxlint`/`oxfmt`, TanStack Start in `apps/web`, Hono mounted on `/api/*` from `packages/api`, and Drizzle + D1 in `packages/db`.
