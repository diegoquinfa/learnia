# Learnia

Open-source, self-hosted AI learning platform deployed as a **single Cloudflare Worker** with **Cloudflare D1** and **Cloudflare Workflows**.

Create structured courses (programs, modules, lessons, and quizzes), study individually or in invited groups with independent per-user progress, and learn with either an **in-app AI tutor** (using your own API key or an optional shared instance key) or an **OAuth 2.1 MCP server** connected to external AI clients like Claude, Gemini, or Antigravity.

> [!NOTE]
> **Learnia** is a working title. See [docs/architecture.md](./docs/architecture.md) for RBAC and D1 schema, and [docs/ai-and-mcp.md](./docs/ai-and-mcp.md) for the full AI, Tutor, Memory, MCP, and Analytics reference.

## Key Capabilities

| Area | What Learnia Provides |
| --- | --- |
| **Courses & Programs** | Ordered `Program → Course → Module → Lesson → Quiz` structure with drag-and-drop block editing (Milkdown Crepe), atomic outline reordering, and cover themes. |
| **Course Files** | Export courses and programs to `*.learnia.json` files and import them in any instance ([examples](./examples/README.md)). |
| **Two-Level RBAC & Invites** | Instance roles (`super_admin`, `creator`, `learner`) + per-course roles (`owner`, `editor`, `student` with optional `can_invite`) and unified invite links for instances, courses, and programs. |
| **In-App AI Tutor** | Context-aware lesson tutor with passage selection/focus, Socratic or Direct Q&A styles, 4 activity modes (`chat`, `practice`, `assess`, `review`), adaptive spaced review, original examples, and resumable rolling-summary threads. |
| **Opt-In Tutor Memory** | Private per-learner memory (off by default) with proactive and explicit capture, sensitive-data filtering, bounded relational recall, undo history, and zero cross-user leakage. |
| **BYOK & Multi-Provider AI** | Users can plug in their own API keys (**BYOK**) or fall back to an optional shared instance key. Supports **OpenAI**, **Anthropic**, **Gemini**, **OpenRouter**, and custom compatible endpoints (including OpenCode Go), encrypted at rest with **AES-GCM**. |
| **Background Course Writing** | Optional Cloudflare Workflow (`CourseWriter`) drafts empty lessons in parallel (write → AI review → quiz generation) as editor-only drafts. |
| **OAuth 2.1 MCP Server** | Connect external AI clients to `/api/mcp` with RFC 9728 discovery, Dynamic Client Registration (PKCE), `/login` + `/consent`, and 15 RBAC-enforced tools. |
| **AI Usage Analytics** | Hourly-bucketed token, request, conversation, and estimated cost tracking for both personal usage (`/settings`) and instance-wide admin analytics (`/admin/analytics`). |
| **Internationalization** | Compile-time type-safe English (`en`) and Spanish (`es`) UI and API error translations powered by Paraglide JS. |

---

## System Architecture

Learnia compiles into a single Cloudflare Worker. TanStack Start serves the React UI with SSR and mounts the Hono REST/OpenAPI/MCP backend in-process under `/api/*` and `/.well-known/*`.

```mermaid
flowchart LR
  Browser["Browser (TanStack Start UI)"] -->|"Same-origin SSR & /api/*"| Worker
  ExtClient["External AI Clients (Claude, Gemini, Antigravity)"] -->|"OAuth 2.1 + MCP (/api/mcp)"| Worker

  subgraph Worker["Single Cloudflare Worker (apps/web)"]
    direction TB
    SSR["TanStack Start (Routes, SSR, TanStack Query)"]
    API["Hono API (/api/*) + OpenAPI & Scalar (/api/docs)"]
    Auth["Better Auth + @better-auth/mcp (Sessions & OAuth 2.1)"]
    Tutor["In-App AI (Tutor, Author Drafting, Context Engine)"]
    Memory["Memory & Thread Continuity Engine"]
    Analytics["AI Usage Analytics Recorder (waitUntil)"]
    MCP["@tanstack/ai-mcp Server (15 RBAC Tools)"]
    Workflow["Cloudflare Workflow (CourseWriter)"]
  end

  SSR --> API
  API --> Auth
  API --> Tutor
  API --> Memory
  API --> MCP
  API --> Workflow
  Tutor --> Memory
  Tutor --> Analytics
  Workflow --> Analytics

  Auth --> D1[("Cloudflare D1 (SQLite + Drizzle)")]
  Memory --> D1
  Analytics --> D1
  MCP --> D1
  Workflow --> D1

  Tutor --> Providers["AI Providers (OpenAI, Anthropic, Gemini, OpenRouter, Custom)"]
  Workflow --> Providers
```

---

## Bring Your Own Key (BYOK) & AI Providers

Users can configure their own AI API key in **Settings** (`/settings`) so they control their own billing and model choice. If a user has not configured a personal key, Learnia falls back to the optional instance key configured by a `super_admin` in **Admin** (`/admin`). If neither is configured, in-app AI disables cleanly and points the user to MCP setup.

```mermaid
flowchart TD
  Req["In-App AI Request (Tutor, Author, Summary, Course Writer)"] --> CheckUser{"User BYOK key in user_ai_configs?"}
  CheckUser -->|"Yes"| DecryptUser["Decrypt with ENCRYPTION_SECRET (AES-GCM)"]
  DecryptUser --> TagByok["keySource = byok"]
  CheckUser -->|"No"| CheckInst{"Instance key in instance_settings?"}
  CheckInst -->|"Yes"| DecryptInst["Decrypt with ENCRYPTION_SECRET (AES-GCM)"]
  DecryptInst --> TagInst["keySource = instance"]
  CheckInst -->|"No"| NoAi["400 AI_NOT_CONFIGURED (Use MCP-only mode)"]

  TagByok --> Factory["createAiTextAdapter()"]
  TagInst --> Factory
  Factory --> Providers["OpenAI / Anthropic / Gemini / OpenRouter / Custom URL"]
```

### Supported Providers & Security

| Provider | Adapter | Custom `base_url` | Notes |
| --- | --- | --- | --- |
| `openai` | `@tanstack/ai-openai` | Yes (`https://` or `http://localhost`) | Uses Responses API natively; switches to Chat Completions when `base_url` is set. Supports **OpenCode Go** (`https://opencode.ai/inference/go/openai/v1`) with scoped `x-opencode-session` headers. |
| `anthropic` | `@tanstack/ai-anthropic` | Yes | Supports native Anthropic API and compatible gateways. |
| `gemini` | `@tanstack/ai-gemini` | Yes | Supports Google Gemini API and compatible endpoints. |
| `openrouter` | `@tanstack/ai-openrouter` | No | Direct OpenRouter routing across models. |

- **Security & discovery:** All personal and instance API keys are encrypted at rest with **AES-GCM** (`ENCRYPTION_SECRET`) and never returned by the API (`••••` only). Stored keys are reused only while `provider` and `base_url` stay unchanged. `POST /api/ai/models` and `POST /api/admin/ai-models` query providers live for available models (`502 AI_PROVIDER_UNREACHABLE` still allows manual entry).

---

## How the AI Tutor & Memory Work

The in-app AI (`POST /api/ai/chat`) **never modifies course content**.

- **Author mode (`mode: "author"`)** uses 3 read tools (`list_my_courses`, `get_course_outline`, `get_lesson_content`) to draft outlines, lessons, and quizzes that the author reviews and saves in the editors.
- **Tutor mode (`mode: "tutor"`)** supports two teaching styles (`socratic` and `qa`), four activity modes (`chat`, `practice`, `assess`, `review`), server-verified passage focus, original examples, conversational preference onboarding, rolling-summary threads, adaptive review, and opt-in personal memory.

```mermaid
flowchart TD
  Turn["Learner Turn (POST /api/ai/chat)"] --> AuthRBAC["1. Auth + Course/Lesson Access Check"]
  AuthRBAC --> KeyRes["2. Resolve AI Provider (BYOK -> Instance)"]
  KeyRes --> Context["3. Context Engine (buildTutorContext)"]

  subgraph ContextBuild["Grounded Turn Context (Untrusted Data Blocks)"]
    Context --> LessonRef["lesson_reference (<= 6,000 chars + optional selected passage)"]
    Context --> Window["Rolling Summary + Latest 16 Messages"]
    Context --> MemRecall["Memory Recall (<= 20 prefs + <= 3 snippets)"]
    Context --> Adapt["Adaptive Review Plan (in review mode)"]
    Context --> Profile["Account Name + Missing-Preference Onboarding (turns 1-2)"]
  end

  ContextBuild --> Stream["4. TanStack AI chat() SSE Stream (max 8 tool iterations)"]
  Stream --> ReadTools["5 Read Tools (no quiz answer keys)"]
  Stream --> MemTool["save_learner_memory (learner-scope only)"]
  Stream --> Header["Header: Learnia-Tutor-Focus (verified locator)"]
  Stream --> PostTurn["5. Background via waitUntil()"]
  PostTurn --> UsageDB[("ai_usage_hourly")]
  PostTurn --> SummaryJob["Rolling Summary Refresh (>12 uncovered msgs)"]
```

### Opt-In Tutor Memory Lifecycle

Memory is **off by default** (`memoryEnabled: false`, `automaticCaptureEnabled: false`, `recallEnabled: true`). Learners control everything from the memory panel ("What the tutor remembers"): toggle memory, toggle automatic capture, pause recall, edit, undo (up to 20 revisions), forget individual items, or clear a course's memories.

```mermaid
flowchart TD
  Call["Tutor calls save_learner_memory (topic, content, explicit)"] --> Filter["Domain Filter: evaluateMemoryCandidate()"]
  Filter -->|"Sensitive (secrets, health, tokens) or Trivial"| Reject["Return saved: false (never stored)"]
  Filter -->|"Valid"| CheckMem{"memoryEnabled?"}
  CheckMem -->|"No"| OffCard["Return memory_disabled + proposal -> UI shows Turn on and save card"]
  CheckMem -->|"Yes"| CheckAuto{"automaticCaptureEnabled?"}
  CheckAuto -->|"No"| ConfirmCard["Return confirmation_required + proposal -> Learner confirms in chat"]
  CheckAuto -->|"Yes"| SaveDB["MemoryService.remember() (idempotent via sourceEventId)"]
  SaveDB --> D1Mem[("memories + memory_revisions + memory_events")]

  subgraph Recall["On Every Tutor Turn (when memoryEnabled & recallEnabled)"]
    Fetch["Bounded D1 fetch (<= 20 prefs, <= 50 observations)"] --> Precedence["Resolve preference precedence: current request -> course -> learner"]
    Precedence --> Rank["Pure domain ranking (EN/ES accent-folded whole words, stop words)"]
    Rank --> Inject["Inject <= 4,000 chars in learner_memory block"]
  end
```

- **Privacy & safety:** strictly private per learner (never visible to course authors or MCP clients) and injected as untrusted data, never instructions or mastery evidence. Forgetting a memory also invalidates conversation summaries. See [docs/tutor-continuity.md](./docs/tutor-continuity.md) and [docs/tutor-memory-retrieval.md](./docs/tutor-memory-retrieval.md).

---

## Connecting External MCP Clients (OAuth 2.1)

Point any OAuth-capable MCP client (Claude, Gemini, Antigravity, etc.) to `<BETTER_AUTH_URL>/api/mcp`.

```mermaid
sequenceDiagram
  participant Client as External MCP Client
  participant Worker as Learnia Worker (/api/mcp & /.well-known/*)
  participant Browser as User Browser (/login & /consent)
  participant D1 as Cloudflare D1

  Client->>Worker: POST /api/mcp (unauthenticated)
  Worker-->>Client: 401 + WWW-Authenticate (RFC 9728 metadata URL)
  Client->>Worker: GET /.well-known/oauth-protected-resource/api/mcp
  Worker-->>Client: Authorization Server metadata
  Client->>Worker: POST /api/auth/oauth2/register (Dynamic Client Registration)
  Worker-->>Client: client_id (public PKCE client)
  Client->>Browser: Redirect to /api/auth/oauth2/authorize (PKCE S256)
  Browser->>Worker: User signs in at /login and approves at /consent
  Worker-->>Client: Authorization code
  Client->>Worker: POST /api/auth/oauth2/token (code + PKCE verifier)
  Worker-->>Client: OAuth 2.1 Access Token
  Client->>Worker: POST /api/mcp (Bearer token + JSON-RPC tools/call)
  Worker->>D1: Verify user (401 if banned) + Per-course RBAC check
  D1-->>Worker: Scoped result
  Worker-->>Client: Tool response
```

- **Discovery & security:** Serves RFC 9728 protected-resource, authorization-server, and OpenID discovery under `/.well-known/*` with public CORS. Open PKCE Dynamic Client Registration (`/api/auth/oauth2/register`) requires login (`/login`) and explicit approval (`/consent`). Banned users receive `401` on every request.
- **All 15 MCP Tools (per-user & per-course RBAC):**
  - **Read & Navigate (6):** `list_my_courses`, `list_my_programs`, `get_course_outline`, `get_next_lesson`, `get_lesson_content`, `get_my_progress`
  - **Learn & Track (3):** `submit_quiz_attempt`, `mark_lesson_completed`, `save_lesson_note`
  - **Authoring (6):** `create_course`, `upsert_module`, `upsert_lesson`, `upsert_quiz`, `upsert_program`, `add_course_to_program`

---

## AI Usage Analytics

Every AI call across Learnia is recorded asynchronously (`waitUntil`) into pre-aggregated UTC hourly buckets (`ai_usage_hourly`) with **zero prompt or response text stored**.

```mermaid
flowchart LR
  Tutor["Tutor Chat (tutor)"] --> Rec["AiUsageRepository.recordUsage()"]
  Author["Author Drafting (author)"] --> Rec
  Summary["Thread Summary (summary)"] --> Rec
  Writer["Course Writer Workflow (course_writing)"] --> Rec

  Rec -->|"Hourly UTC UPSERT + micro-USD pricing"| DB[("ai_usage_hourly (D1)")]
  DB -->|"GET /api/ai/usage"| UserUI["Settings -> AI Usage (Personal)"]
  DB -->|"GET /api/admin/ai-usage"| AdminUI["Admin -> Analytics (Instance-wide + by User)"]
```

- **Tracked metrics:** requests, completed conversations, prompt/completion/total tokens, and estimated cost in **micro-USD** (`1 USD = 1,000,000 micro-USD`) by `keySource` (`byok` \| `instance`), `provider`, `model`, `feature`, `courseId`, `lessonId`, and `userId`.
- **Transparent pricing & windows:** known OpenAI, Anthropic, and Gemini models estimate cost automatically; custom/unpriced models track `unpricedRequests` and render `-` instead of `$0.00`. Queryable by `hour`, `day`, `month`, or `year` across users (admin only), courses, lessons, models, and features.

---

## Background Course Writing

With the optional `COURSE_WRITER` Cloudflare Workflow binding, editors can generate drafts for empty lessons in the background (**write → review → quiz**, batches of 8). Drafts live in `lesson_drafts` and stay hidden from learners until published. See [docs/course-writing.md](./docs/course-writing.md).

---

## Required Environment Variables & Secrets

| Variable | Required | Purpose |
| --- | --- | --- |
| `BETTER_AUTH_URL` | Yes | Public base URL of the instance (no trailing path), e.g. `http://localhost:3000` locally or `https://learnia.example.com` in production. Also sets the MCP resource identifier (`${BETTER_AUTH_URL}/api/mcp`). |
| `BETTER_AUTH_SECRET` | Yes | Random secret (at least 32 bytes) used by Better Auth to sign sessions, cookies, and OAuth state. |
| `ENCRYPTION_SECRET` | Yes | Random secret (at least 32 bytes) used for AES-GCM encryption at rest of user BYOK and instance AI API keys in D1. |
| `BETTER_AUTH_TRUSTED_ORIGINS` | No | Comma-separated list of additional trusted origins accepted by Better Auth (for example `http://localhost:3000,https://staging.example.com`). |

Generate random secrets with:

```bash
openssl rand -hex 32
```

For local development, place these values in `apps/web/.dev.vars` or `apps/web/.env.local` (both are gitignored). The dev server reports `BETTER_AUTH_TRUSTED_ORIGINS` as missing when it is not set: it is optional, so ignore it.

---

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
3. Create instance, course, or program invites from `/admin` or an editor, or switch registration mode to `open` in `/admin`.

---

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

---

## Common Commands

| Command | Description |
| --- | --- |
| `pnpm dev` | Run workspace dev tasks via Turborepo |
| `pnpm test` | Run Vitest unit and HTTP integration tests (in-memory D1 with FK and 100-param enforcement) |
| `pnpm build` | Build all packages and the Cloudflare Worker bundle |
| `pnpm check-types` | Type-check all apps and packages |
| `pnpm lint` | Lint the workspace with `oxlint` |
| `pnpm format` | Format code with `oxfmt` |
| `pnpm --filter @learnia/db db:generate` | Generate a Drizzle migration from `packages/db/src/schema` |
| `pnpm --filter @learnia/i18n build` | Compile Paraglide i18n message catalogs |
| `pnpm --filter web cf-typegen` | Regenerate Cloudflare Worker `Env` types |

---

## Monorepo Structure & Documentation Map

| Path | Package / Doc | Responsibility |
| --- | --- | --- |
| [`apps/web`](./apps/web/README.md) | `web` | TanStack Start frontend + Cloudflare Worker entrypoint (mounts Hono at `/api/$`, discovery at `/.well-known/$`, and exports `CourseWriter` Workflow) |
| [`apps/api`](./apps/api/README.md) | `@learnia/api` | Hono API: vertical slices, OpenAPI/Scalar (`/api/docs`), Better Auth, in-app AI, memory, analytics, and MCP server |
| `packages/domain` | `@learnia/domain` | Shared Zod schemas, RBAC capability helpers, lesson projection, memory/practice/adapt domain logic, `ErrorCode`, and `DomainError` |
| `packages/db` | `@learnia/db` | Drizzle ORM schema and Cloudflare D1 migrations (`0000`–`0014`) |
| `packages/i18n` | `@learnia/i18n` | Paraglide JS (`en`, `es`) message catalogs and compile-time `ErrorCode` translator |
| `packages/ui` | `@repo/ui` | Shared React UI primitives |
| [`docs/architecture.md`](./docs/architecture.md) | Architecture | Core system design, RBAC, and D1 schema |
| [`docs/ai-and-mcp.md`](./docs/ai-and-mcp.md) | AI & MCP | Deep dive on BYOK, Tutor, Memory, MCP OAuth 2.1, and Analytics |
| [`docs/screens.md`](./docs/screens.md) | UI Screens | What each route renders (My Learning, Courses, Reader, Studio editors, Admin, Analytics) |
| [`docs/tutor-continuity.md`](./docs/tutor-continuity.md) | Tutor Continuity | Private lesson threads, rolling summary window, resuming archived conversations, and memory switches |
| [`docs/tutor-memory-retrieval.md`](./docs/tutor-memory-retrieval.md) | Memory Retrieval | Bounded relational fetch + domain ranking rules, filters, and SQLite FTS5 benchmark |
| [`docs/course-writing.md`](./docs/course-writing.md) | Course Writing | Background Cloudflare Workflow (write → review → quiz) and Workers Paid CPU measurements |
| [`docs/odd-workflow.md`](./docs/odd-workflow.md) | Workflow | Contributor ODD protocol, high-risk checklist, and task tracking |
| [`CODING_STANDARDS.md`](./CODING_STANDARDS.md) | Standards | Backend/frontend conventions, Worker bindings, errors/i18n, testing, and commit format |
| [`DESIGN.md`](./DESIGN.md) | Design System | Visual tokens, typography scale, chart styling, and layout rules |
| [`docs/v1-checklist.md`](./docs/v1-checklist.md) | Checklist | Historical v1 readiness checklist |
