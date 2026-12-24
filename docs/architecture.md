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
| **In-app AI vs. MCP** | In-app AI never writes course content (its only write is the learner's own tutor memory); full 15-tool read/write surface over OAuth 2.1 MCP | In-app AI drafts outlines, lessons, and quizzes that the author reviews and saves in Studio; external MCP clients keep the full 15-tool surface behind per-request RBAC |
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
    Core["Backend Modules (Policies & Use Cases)"]
    Repos["Persistence Adapters (Repositories)"]
  end

  SSR --> API
  API --> Auth
  API --> MCP
  API --> OpenAPI
  API --> Core
  MCP --> Core
  Core --> Repos
  Repos --> D1["Cloudflare D1 (SQLite / Drizzle)"]
  Core --> AI["@tanstack/ai (BYOK / Instance Key)"]
```

## Backend Structure

**Trace a request:** [TanStack Start `/api/$`](../apps/web/src/routes/api/%24.ts) → [Hono router](../apps/api/src/index.ts) → feature route. `apps/web` passes the request and Worker bindings to `@learnia/api` through `api.fetch`. SSR can call Hono in-process; there is no second service.

**Find code by feature:** start at `apps/api/src/modules/<feature>/`. A feature has only the folders it needs; `system/` has just `presentation/`.

| Looking for… | Start in… |
|--------------|-----------|
| HTTP contracts, middleware, or MCP tools | `presentation/` |
| A workflow shared across entry points | `application/` |
| A business rule, such as who can add a course | `domain/` |
| A query, repository, or external adapter | `infrastructure/` |
| API-wide plumbing, shared contracts, or persistence schema | `apps/api/src/shared/`, `packages/domain/`, or `packages/db/`, respectively |

**Change a backend module:** use the [backend coding standards](../CODING_STANDARDS.md#backend) for dependency direction, Worker bindings, and when to introduce a use case.

### Follow a request: replace a program's course list

1. **Route:** [`PUT /api/programs/{programId}/courses`](../apps/api/src/modules/programs/presentation/program.routes.ts) authenticates, validates, and creates the repository from `c.env.DB`.
2. **Use case:** [`setProgramCourses`](../apps/api/src/modules/programs/application/set-program-courses.ts), also called by the [MCP program tool](../apps/api/src/modules/mcp/presentation/program-tools.ts), checks permissions through [program policies](../apps/api/src/modules/programs/domain/program.policy.ts).
3. **Repository:** [`setCourses`](../apps/api/src/modules/programs/infrastructure/program.repository.ts) writes the ordered list in a D1 batch. The route reloads and returns the program. See the [HTTP tests](../apps/api/src/modules/programs/presentation/program.routes.test.ts) for the observable behavior.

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

**Program access** (`programs`, `program_members`): a program is an optional, ordered container of courses (English → A1, A2). Courses can also stand alone.

- Only its creator or a `super_admin` manages a program. Adding a course requires being its direct `owner` (or `super_admin`), because it opens the course to every program member.
- Program members are `student` in every course of the program. Access is live: courses added later are included, and removed courses are lost while progress is kept.
- A direct `course_members` role always wins over program access.
- Read access from the `course_access` SQL view; write to `course_members` or `program_members`.

### 2. Unified Invite Model

A single `invites` table handles instance onboarding, course sharing, and program sharing:

- **Instance invite** (`course_id` and `program_id` are `NULL`, created by `super_admin`): registers a new user with `instance_role` (`creator` or `learner`).
- **Course invite** (`course_id != NULL`, created by `owner`, `editor`, or `student` with `can_invite`):
  - Existing user → joins `course_members` immediately.
  - New user → registers as `learner` and joins `course_members` in one flow.
- **Program invite** (`program_id != NULL`, never together with `course_id`; created by the program manager): joins `program_members`; always `student`.
- **Safety controls**: every invite has `token_hash`, `expires_at`, `max_uses`, `uses_count`, and `revoked_at`.

## Domain Model (Cloudflare D1)

Course content (shared template) is strictly separated from per-user learning state so multiple learners can study the same course independently.

| Group | Core Tables | Notes |
|-------|-------------|-------|
| **Identity & Auth** | Better Auth schema (`user`, `session`, `account`, `verification`, `jwks`, OAuth/MCP tables) + `instance_settings`, `invites` | `instance_settings` stores `registration_mode` (`invite_only`) and optional encrypted instance AI config |
| **Course Content** | `programs`, `courses`, `modules`, `lessons`, `quizzes`, `quiz_questions` | Ordered structure; editable manually or generated via AI / MCP |
| **Collaboration** | `course_members`, `program_members`, `course_access` (view) | `(course_id, user_id, role, can_invite)`, `(program_id, user_id)` |
| **Learning State** | `lesson_progress`, `quiz_attempts`, `lesson_notes` | Always scoped to `user_id`; feeds both Web progress bars and MCP tools |
| **AI Config** | `user_ai_configs` | Per-user provider, optional custom base URL, model, and encrypted API key |

## AI & MCP Layer

### Key Resolution & Security

`resolveAiProvider(userId)` evaluates in order:
1. User's own BYOK configuration (`user_ai_configs`).
2. Instance-level shared key (`instance_settings`), if enabled by `super_admin`.
3. None → in-app AI actions gracefully disable and point the user to MCP connection setup.

A custom provider is a `provider` (`openai`, `anthropic`, or `gemini`) plus a `base_url` that speaks that API: `https`, or `http` on localhost for development. A stored key is reused only while provider and base URL stay the same, so it never reaches a new endpoint.

`POST /api/ai/models` (own key) and `POST /api/admin/ai-models` (instance key, `super_admin`) ask the provider live which models a key can use; with no key in the body they use the stored key under the same rule. A failed listing returns `502 AI_PROVIDER_UNREACHABLE`, and the model ID can still be typed by hand.

For OpenCode Go, choose OpenAI as the compatible API and enter `https://opencode.ai/inference/go/openai/v1` without `/chat/completions`. Model discovery uses Go's `/inference/go/v1/models` catalog. Chat sends an opaque `x-opencode-session` scoped to the authenticated conversation; other endpoints do not receive that header. Use a Console key for a workspace with Go access.

> [!IMPORTANT]
> All stored API keys MUST be encrypted at rest using **AES-GCM** with a Worker secret (`ENCRYPTION_SECRET`). Never store raw keys in D1 or return them in API responses.

### Tutor continuity

Thread persistence, the bounded context window with its rolling summary, resuming an earlier conversation and the remember tool: see [tutor-continuity.md](tutor-continuity.md).

### Unified Tool Surface (`@tanstack/ai` + `@tanstack/ai-mcp` + `@better-auth/mcp`)

Tools are authored once using TanStack AI `toolDefinition()` in `apps/api/src/modules/mcp/presentation/learnia-tools.ts` and exposed through:
- **In-app AI (`POST /api/ai/chat`)**: never writes course content. `mode: "tutor"` (`tutorStyle: "socratic" | "qa"`) registers the 5 read tools plus `save_learner_memory`; `mode: "author"` registers only 3 read tools (`list_my_courses`, `get_course_outline`, `get_lesson_content`) and drafts content for the author to review and save in Studio.
  - **Tutor memory write:** [`save_learner_memory`](../apps/api/src/modules/ai/application/remember-tool.ts) is defined outside the shared MCP catalog and offered only to the lesson tutor. It writes learner-scope memory only (`profile/name`, the six `learning/*` preference topics, or a `learning/note` observation; any scope or course in the arguments is dropped) through `MemoryService.remember`, so the memory switches, the sensitive-data filter and the 🧠 panel's edit/undo/forget apply. With automatic capture on, `explicit: true` (the learner asked) saves as `confirmed` and `explicit: false` (a detected preference) as `automatic`. With it off nothing is written: the tool returns `confirmation_required` with a proposal the learner saves from the chat. Refusals return `{ saved: false, reason }` to the model instead of failing the turn; a retried turn saves once (`sourceEventId` from the thread, topic and content). Preferences load into every tutor turn regardless of the question, so a saved name reaches a new conversation.
  - **Lesson cold start:** a tutor request with `courseId` and `lessonId` gets the lesson on its first inference, so the model need not look it up. After the access checks and provider resolution, [`buildTutorContext`](../apps/api/src/modules/ai/application/build-tutor-context.ts) reads the course outline and lesson. The pure [tutor context policy](../apps/api/src/modules/ai/domain/tutor-context.policy.ts) returns at most 6,000 characters: titles, then the whole lesson if it fits, otherwise a heading outline and the opening passage. Tags that could open or close the block are escaped before measuring, so hostile text cannot exceed the budget. The evidence is reference data, never privileged instructions. It is placed once, in a `<lesson_reference>` block at the start of the latest learner message and followed by the learner's question. Earlier turns are sent unchanged. System prompts carry only static guidance on how to treat the block, with no lesson text or course titles. Evidence never includes quiz answers, explanations, private notes or progress. Author mode, lessonless requests and external MCP are unchanged; a history without a learner message gets no evidence.
  - **Lesson focus:** a tutor request with both IDs may add an optional `focus` (`selection` with `revision`, `section`, `block`, `start`, `end`; or `section`/`viewport` with `revision` and `section`). Coordinates refer to the shared, versioned [lesson projection](../packages/domain/src/lesson-projection.ts) in `@learnia/domain`: the lesson parsed like the reader (CommonMark + GFM), with blocks grouped under the nearest heading (section 0 is the introduction) and selection offsets counted in UTF-16 units of a prose paragraph's visible text. `revision` fingerprints the source and the projection version. The server rebuilds the projection from the stored lesson, never from client text, and the [focus policy](../apps/api/src/modules/ai/domain/tutor-focus.policy.ts) puts the section in the evidence with the selection wrapped in `<selected>` tags, within the same 6,000-character budget. Focus outside tutor mode, without both IDs, or with a malformed range is `400 VALIDATION_ERROR`. Stale, unmappable or pair-splitting explicit focus is `409 TUTOR_FOCUS_STALE`, and a selection over 2,000 characters or a section that cannot fit is `400 TUTOR_FOCUS_TOO_LONG`, both before any model call; a stale `viewport` hint is discarded. A grounded turn returns its verified focus as JSON in the `Learnia-Tutor-Focus` response header of the stream.
- **External MCP server (`@tanstack/ai-mcp` `createMCPServer`)**: mounted at `/api/mcp` behind `@better-auth/mcp` OAuth 2.1 authorization (`jwt()` + `mcp()`), with `/.well-known/*` discovery routes served by the Worker with public CORS. Dynamic client registration (`/api/auth/oauth2/register`) is open for public PKCE clients; every token grant requires PKCE, login (`/login`), and explicit user consent (`/consent`), and banned users receive `401` on every request.

Tool surface (15 tools on MCP; read-only subset in-app):
- **Read & Navigate**: `list_my_courses`, `get_course_outline`, `get_next_lesson`, `get_lesson_content`, `get_my_progress`, `list_my_programs` (MCP only)
- **Learn & Track** (MCP): `submit_quiz_attempt`, `mark_lesson_completed`, `save_lesson_note`
- **Authoring** (MCP, requires `creator`/`super_admin` or course `owner`/`editor`): `create_course`, `upsert_module`, `upsert_lesson`, `upsert_quiz`, `upsert_program`, `add_course_to_program` (program manager and course `owner`)

## Capability-Driven Workspace UI

Instead of separate role-based dashboards, TanStack Start renders one unified workspace driven by `/api/me`:

```json
{
  "user": { "id": "...", "name": "...", "instanceRole": "creator" },
  "capabilities": {
    "canCreateCourses": true,
    "canManageInstance": false,
    "canAccessStudio": true,
    "hasInAppAi": true
  }
}
```

- **My Learning (`/`)** — default view for all users: "Continue learning", enrolled courses with progress, and MCP/API setup.
- **Courses (`/courses`)** — study and manage.
- **Studio (`/studio/*`)** — the editors; `/studio` opens Courses. Needs `canAccessStudio`; guarded by `beforeLoad`.
- **Admin (`/admin/*`)** — visible only when `canManageInstance` (`super_admin`). Guarded by route `beforeLoad`.
- **Course View (`/courses/:courseId`)** — unified lesson/quiz reader; exposes **Edit** mode for `owner`/`editor` and **Invite** action when permitted.
- **Security rule**: frontend hides UI for UX; Hono middleware and domain use cases enforce every permission check.

## Monorepo Layout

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
      index.ts  # Composes module routers under /api
      shared/   # Cross-cutting API plumbing (error handler, OpenAPI factory, crypto, types)
      modules/  # Feature slices (system/, auth/, admin/, invites/, courses/, programs/, learning/, ai/, mcp/)
packages/
  domain/       # Shared types, Zod schemas, RBAC capabilities, ErrorCode & DomainError
  i18n/         # Paraglide JS (@learnia/i18n): en/es catalogs + type-safe ErrorCode translator
  db/           # Drizzle ORM schema & Cloudflare D1 migrations
  ui/           # Shared React UI components
docs/
  architecture.md
```

### Error & Internationalization Contract

For authoring error codes and translations, follow the [errors and i18n standards](../CODING_STANDARDS.md#errors--internationalization).

- **Uniform API error envelope**: `{ error: { code, params?, message } }` where `message` is resolved via `@learnia/i18n` using `Accept-Language` (fallback `en`) for Scalar, logs, and MCP clients, while the Web UI translates `code + params` using the active Paraglide locale.
- **Compile-time coverage**: `@learnia/i18n` maps `Record<ErrorCode, ...>` directly to Paraglide compiled message functions so missing translations fail TypeScript checks.

## v1 Readiness Checklist

- [x] Replace starter `apps/web` with TanStack Start (Cloudflare Workers) and remove unused starter `apps/docs`
- [x] Configure `oxlint` and `oxfmt` at the monorepo root
- [x] Create `packages/db` (Drizzle + local D1) and `packages/domain` (Zod + RBAC capabilities)
- [x] Create `apps/api` (Hono + OpenAPI/Scalar + Better Auth + `@better-auth/mcp`) and mount it at `apps/web` `/api/$` and `/.well-known/$`
- [x] Implement first-run Super Admin setup, `/api/me` (with `canAccessStudio`), unified `invites`, admin settings/users, and two-level RBAC middleware
- [x] Build Course → Module → Lesson → Quiz CRUD, atomic outline reordering, course members, and per-user progress, persisted quiz attempts, and notes tracking
- [x] Add encrypted BYOK / Instance AI layer (`@tanstack/ai`) with read-only in-app drafting + Socratic/Q&A tutor
- [x] Expose shared `toolDefinition()` tools (all 15) via `@tanstack/ai-mcp` (`createMCPServer`) behind `@better-auth/mcp` with open PKCE DCR and explicit user consent
