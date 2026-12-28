# Learnia — Product & Architecture Foundations

Learnia (working title) is an open-source, self-hosted AI learning platform deployed as a **single Cloudflare Worker** with **Cloudflare D1** and **Cloudflare Workflows**. Users create structured courses (programs → courses → modules → lessons → quizzes) with AI assistance, study individually or invite small groups, and choose between in-app AI (BYOK or an optional shared instance key) or zero-extra-API-cost learning through an OAuth 2.1 MCP server connected to external AI clients (Claude, Gemini, Antigravity CLI, etc.).

## Core Decisions

| Area | Decision | Why |
|------|----------|-----|
| **Product model** | Personal & small-group learning workspace, not a public MOOC | Keeps UX focused and self-hosting lightweight while supporting private study groups |
| **Learning loop** | Reading / explanation → quizzes, plus in-app Q&A/Socratic tutor, interactive practice, and adaptive spaced review | Clear progression with measurable state (lesson completion, quiz attempts, and practice evidence) |
| **Deployment topology** | **Single Cloudflare Worker** — TanStack Start mounts Hono under `/api/*` and exports `CourseWriter` | One deploy, same-origin auth cookies, zero CORS friction for self-hosters |
| **Backend & API docs** | Hono + Drizzle ORM (Cloudflare D1) + OpenAPI + Scalar | Type-safe edge API with built-in interactive API reference (`/api/docs`) |
| **Authentication** | Better Auth (Drizzle SQLite adapter, per-request `createAuth(env)`) + `@better-auth/mcp` | Standard session auth for web + OAuth 2.1 / RFC 9728 auth for external MCP clients |
| **AI & MCP** | `@tanstack/ai` + `@tanstack/ai-react` + `@tanstack/ai-mcp` (`createMCPServer`) | Define tools once with `toolDefinition()` and serve both in-app `chat()` and external MCP clients |
| **Frontend ecosystem** | TanStack Start, TanStack Query, TanStack Form, TanStack Table | Cohesive, end-to-end type-safe React stack |
| **Access model** | First visitor creates `super_admin`; closed registration via invite (`invite_only` setting) | Safe default for self-hosted instances; switchable to `open` registration in `/admin` |
| **Authorization** | Two-level RBAC (Instance role + Course role) + `can_invite` flag + live program access | Avoids global role explosion; one user can own Course A and be a student in Course B |
| **AI key resolution** | `User BYOK` → optional `Instance Key` → `MCP-only` mode (all keys encrypted at rest with AES-GCM) | Supports personal billing, shared friend groups, and zero-API-cost self-hosting |
| **In-app AI vs. MCP** | In-app AI never writes course content (its only write is the learner's own tutor memory); full 15-tool read/write surface over OAuth 2.1 MCP | In-app AI drafts content for author review; external MCP clients keep the full 15-tool surface behind per-request RBAC |
| **Tutor memory** | Opt-in, private per learner, bounded relational fetch + pure domain ranking (no FTS5 / vector DB) | Fast (~0.25 ms), preserves D1 exports, zero cross-user leakage, and full learner control (edit/undo/forget) |
| **AI usage analytics** | Pre-aggregated UTC hourly buckets (`ai_usage_hourly`) recorded via `waitUntil`, storing metrics only | Fast dashboards for personal (`/settings`) and admin (`/admin/analytics`) views without storing prompt text |
| **Dashboard UX** | Single capability-driven workspace (no separate role dashboards) | Prevents duplicated UI; backend `/api/me` drives navigation and route guards |
| **Env & tooling** | Generated Cloudflare Worker `Env` types (no T3Env) + `oxlint` + `oxfmt` + `cf` CLI | Matches Workers `c.env` runtime model with fast zero-bloat linting/formatting |

## System Overview

```mermaid
flowchart LR
  Browser["Browser (TanStack Start UI)"] -->|"Same-origin SSR & /api/*"| Worker
  Client["External AI Clients (Claude, Gemini, Antigravity)"] -->|"OAuth 2.1 + MCP (/api/mcp)"| Worker

  subgraph Worker["Single Cloudflare Worker (apps/web)"]
    direction TB
    SSR["TanStack Start (Routes + SSR)"]
    API["Hono App mounted at /api/*"]
    Auth["Better Auth + @better-auth/mcp"]
    MCP["@tanstack/ai-mcp (createMCPServer)"]
    OpenAPI["OpenAPI + Scalar (/api/docs)"]
    Core["Backend Modules (Policies, Use Cases, Memory, Analytics)"]
    Repos["Persistence Adapters (Repositories)"]
    Workflow["CourseWriter Workflow (COURSE_WRITER)"]
  end

  SSR --> API
  API --> Auth
  API --> MCP
  API --> OpenAPI
  API --> Core
  API --> Workflow
  MCP --> Core
  Core --> Repos
  Workflow --> Repos
  Repos --> D1[("Cloudflare D1 (SQLite / Drizzle)")]
  Core --> AI["@tanstack/ai (OpenAI, Anthropic, Gemini, OpenRouter, Custom)"]
  Workflow --> AI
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
| `super_admin` | First-run owner. Manages instance settings, users, global invites, optional instance AI key, and instance-wide AI analytics. |
| `creator` | Creates courses and programs, and manages members/invites for their own courses/programs. |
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

Course content (shared template) is strictly separated from per-user learning state, memory, and analytics so multiple learners can study the same course independently. Migrations `0000`–`0015` live in `packages/db/migrations/`.

| Group | Core Tables | Notes |
|-------|-------------|-------|
| **Identity & Auth** | Better Auth schema (`user`, `session`, `account`, `verification`, `jwks`, OAuth/MCP tables) + `instance_settings`, `invites` | `instance_settings` stores `registration_mode` (`invite_only` \| `open`) and optional encrypted instance AI config |
| **Course Content** | `programs`, `courses`, `modules`, `lessons`, `quizzes`, `quiz_questions` | Ordered structure; editable manually or generated via AI / MCP. `lessons.objective` is editor-only |
| **Course Writing** | `course_briefs`, `lesson_drafts` | Author brief and Workflow-generated drafts (`queued`, `writing`, `ready`, `failed`), for editors only |
| **Course Packages** | `package_installations` | One receipt per imported `*.learnia.json` file: credits, digests and the install ID that makes retries safe. `source_key` in `courses`, `modules` and `lessons` keeps the package keys for later exports and never reaches API responses |
| **Collaboration** | `course_members`, `program_members`, `course_access` (view) | `(course_id, user_id, role, can_invite)`, `(program_id, user_id)` |
| **Learning State** | `lesson_progress`, `quiz_attempts`, `lesson_notes` | Always scoped to `user_id`; feeds both Web progress bars and MCP tools |
| **Practice & Adaptive Review** | `practice_evidence`, `flashcards`, `review_skips` | Idempotent practice outcomes (`source_event_id`), learner-created flashcards, and concept review skips |
| **Tutor Memory** | `memories`, `memory_revisions`, `memory_events`, `memory_settings` | Private per-learner preferences/observations, 20-revision undo history, idempotency receipts, and opt-in switches |
| **Tutor Continuity** | `tutor_threads`, `tutor_thread_messages` | Private per-lesson threads, one active thread per `(user, course, lesson)`, rolling summary JSON, and turn idempotency |
| **AI Config** | `user_ai_configs` | Per-user BYOK provider, optional custom `base_url`, model, and AES-GCM encrypted API key |
| **AI Usage Analytics** | `ai_usage_hourly` | Hourly UTC pre-aggregated tokens, requests, conversations, and micro-USD cost; no prompt text; no FK cascade deletes so historical totals persist |

## AI, Tutor, Memory, MCP & Analytics

Detailed architecture, security rules, and Mermaid diagrams for every AI subsystem live in **[docs/ai-and-mcp.md](ai-and-mcp.md)**:

- **Key resolution & BYOK:** `user_ai_configs` → `instance_settings` → MCP-only; AES-GCM encryption (`ENCRYPTION_SECRET`); `openai`, `anthropic`, `gemini`, `openrouter`, custom `base_url` / OpenCode Go; live model discovery.
- **In-app AI tutor pipeline:** context engine (`<lesson_reference>`, ≤6,000 chars), server-verified passage focus (`Learnia-Tutor-Focus`), activity modes (`chat`, `practice`, `assess`, `review`), original examples, `<account_name>`, conversational onboarding, and adaptive review.
- **Tutor memory & continuity:** opt-in `save_learner_memory`, sensitive/trivial write filters, `TutorMemoryOff` card, bounded relational retrieval (~0.25 ms), and rolling-summary threads ([tutor-continuity.md](tutor-continuity.md), [tutor-memory-retrieval.md](tutor-memory-retrieval.md)).
- **Background course writing:** `CourseWriter` Cloudflare Workflow (write → review → quiz) in batches of 8 ([course-writing.md](course-writing.md)).
- **External MCP server:** `/api/mcp` behind `@better-auth/mcp` OAuth 2.1 (RFC 9728 discovery, open PKCE DCR, `/login` + `/consent`) exposing all 15 RBAC-enforced tools.
- **AI usage analytics:** `ai_usage_hourly` recorded via `waitUntil` across `tutor`, `author`, `summary`, and `course_writing`, exposed at `/api/ai/usage` and `/api/admin/ai-usage`.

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

- **My Learning (`/`)** — default view for all users: "Continue learning", study rhythm, enrolled courses with progress, quizzes to review, and MCP setup.
- **Courses (`/courses`)** — study and manage programs and standalone courses.
- **New course (`/courses/new`)** — needs `canCreateCourses`.
- **Import (`/courses/import`)** — needs `canCreateCourses`; previews and installs a `*.learnia.json` file. The browser reads the same file with `parsePackage` from `@learnia/domain` to draw it and to list other sites; the API validates it again.
- **Course & Program editing** — `/courses/:id/edit`, `/courses/:id/people`, lesson/quiz editors, and `/programs/:id/edit` (old `/studio/*` URLs redirect here; `features/studio` holds these editors).
- **Admin (`/admin/*`)** — instance settings, users, global invites, and AI analytics (`/admin/analytics`), visible only when `canManageInstance` (`super_admin`). Guarded by route `beforeLoad`.
- **Settings (`/settings`)** — profile, language, personal AI config (BYOK), MCP connections, and personal AI usage.
- **Course View (`/courses/:courseId`)** — unified lesson/quiz reader; exposes **Edit** and **People** tabs for `owner`/`editor` and **Invite** when permitted.
- **Security rule**: frontend hides UI for UX; Hono middleware and domain use cases enforce every permission check.

See [screens.md](screens.md) for the complete screen-by-screen UI specification.

## Monorepo Layout

Clean package boundaries that compile and deploy as **one Cloudflare Worker**, organized with **Modular Vertical Slicing + Clean Architecture** and shared **Paraglide JS** i18n:

```text
apps/
  web/          # TanStack Start app (Cloudflare Worker entrypoint, mounts Hono on /api/*, exports CourseWriter)
    src/
      routes/   # Thin TanStack Router definitions & beforeLoad guards
      features/ # UI vertical slices (admin/, ai-usage/, auth/, learning/, settings/, studio/)
      shared/   # API client, auth client, i18n, layout, base UI components
  api/          # Hono app (@learnia/api: REST + OpenAPI/Scalar + Better Auth + AI + Memory + MCP)
    src/
      index.ts  # Composes module routers under /api
      shared/   # Cross-cutting API plumbing (error handler, OpenAPI factory, crypto, types)
      modules/  # Feature slices (admin/, ai/, auth/, course-packages/, courses/, invites/, learning/, mcp/, memory/, programs/, system/)
packages/
  domain/       # Shared types, Zod schemas, RBAC capabilities, lesson projection, memory/practice/adapt rules, ErrorCode & DomainError
  i18n/         # Paraglide JS (@learnia/i18n): en/es catalogs + type-safe ErrorCode translator
  db/           # Drizzle ORM schema & Cloudflare D1 migrations (0000-0015)
  ui/           # Shared React UI components
examples/       # Licensed `*.learnia.json` files to import, with their SHA-256 digests (validated by the tests)
docs/
  architecture.md            # Core system foundations, RBAC, and D1 schema
  ai-and-mcp.md              # AI/BYOK, Tutor, Memory, MCP OAuth 2.1, and Analytics deep dive
  screens.md                 # Screen-by-screen UI specification
  course-writing.md          # Background AI course writing Workflow & CPU measurements
  tutor-continuity.md        # Lesson threads, rolling summaries, and memory toggles
  tutor-memory-retrieval.md  # Memory retrieval rules, write filters, and FTS5 benchmark
  odd-workflow.md            # Contributor ODD protocol and high-risk checklist
  lesson-tutor-plan.md       # Historical design proposal (Phases 1-4 implemented)
  tutor-context-engine.md    # Phase 1 context engine design reference (implemented)
  tutor-reader-experience.md # Phase 1 reader/tutor UX design reference (implemented)
  v1-checklist.md            # Historical v1 readiness checklist
```

### Error & Internationalization Contract

For authoring error codes and translations, follow the [errors and i18n standards](../CODING_STANDARDS.md#errors--internationalization).

- **Uniform API error envelope**: `{ error: { code, params?, message } }` where `message` is resolved via `@learnia/i18n` using `Accept-Language` (fallback `en`) for Scalar, logs, and MCP clients, while the Web UI translates `code` and `params` using the active Paraglide locale.
- **Compile-time coverage**: `@learnia/i18n` maps `Record<ErrorCode, ...>` directly to Paraglide compiled message functions so missing translations fail TypeScript checks.
