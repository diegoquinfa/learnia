# Learnia — AI, Tutor, Memory, MCP & Analytics

Deep technical reference for Learnia's AI layer, Bring Your Own Key (BYOK) provider resolution, lesson tutor pipeline, opt-in learner memory, OAuth 2.1 MCP server, and hourly AI usage analytics. For overall system topology, RBAC, and D1 tables, see [architecture.md](architecture.md).

## Key Resolution, BYOK & Security

[`resolveAiProviderConfig(env, userId)`](../apps/api/src/modules/ai/application/resolve-ai-provider.ts) evaluates in order:

1. User's own BYOK configuration (`user_ai_configs`) → `source: "user"` (`keySource: "byok"`).
2. Instance-level shared key (`instance_settings`), if enabled by `super_admin` → `source: "instance"` (`keySource: "instance"`).
3. None → in-app AI actions gracefully disable (`400 AI_NOT_CONFIGURED`) and point the user to MCP connection setup.

```mermaid
flowchart TD
  Call["AI Call (Tutor / Author / Summary / Course Writer)"] --> LookupUser{"user_ai_configs row for userId?"}
  LookupUser -->|"Yes"| DecUser["AES-GCM Decrypt (ENCRYPTION_SECRET)"] --> BYOK["Resolved (source: user / byok)"]
  LookupUser -->|"No"| LookupInst{"instance_settings AI config?"}
  LookupInst -->|"Yes"| DecInst["AES-GCM Decrypt (ENCRYPTION_SECRET)"] --> Inst["Resolved (source: instance)"]
  LookupInst -->|"No"| Disabled["400 AI_NOT_CONFIGURED -> MCP-only fallback"]

  BYOK --> Adapter["createAiTextAdapter()"]
  Inst --> Adapter
  Adapter --> OAI["openai (Responses API, or Chat Completions with custom baseUrl / OpenCode Go)"]
  Adapter --> ANT["anthropic (native or custom baseUrl)"]
  Adapter --> GEM["gemini (native or custom baseUrl)"]
  Adapter --> OR["openrouter (@tanstack/ai-openrouter)"]
```

- **Supported providers:** `openai`, `anthropic`, `gemini`, and `openrouter`.
- **Custom providers:** a `provider` (`openai`, `anthropic`, or `gemini`) plus a `base_url` that speaks that API (`https://`, or `http://localhost` for development). A stored key is reused only while `provider` and `base_url` stay the same, so it never reaches a new endpoint.
- **Live model discovery:** `POST /api/ai/models` (own key) and `POST /api/admin/ai-models` (instance key, `super_admin`) ask the provider live which models a key can use; with no key in the body they use the stored key under the same rule. A failed listing returns `502 AI_PROVIDER_UNREACHABLE`, and the model ID can still be typed by hand.
- **OpenCode Go:** choose `openai` as the compatible API and enter `https://opencode.ai/inference/go/openai/v1` without `/chat/completions`. Model discovery uses Go's `/inference/go/v1/models` catalog. Chat sends an opaque `x-opencode-session` scoped to the authenticated conversation; other endpoints do not receive that header.

> [!IMPORTANT]
> All stored API keys MUST be encrypted at rest using **AES-GCM** with a Worker secret (`ENCRYPTION_SECRET`). Never store raw keys in D1 or return them in API responses.

## In-App AI Tutor Pipeline

[`POST /api/ai/chat`](../apps/api/src/modules/ai/presentation/ai-chat.routes.ts) serves both `mode: "tutor"` (`tutorStyle: "socratic" | "qa"`, `activityMode: "chat" | "practice" | "assess" | "review"`) and `mode: "author"`. In-app AI never writes course content.

```mermaid
flowchart TD
  Req["POST /api/ai/chat"] --> Guard["1. Auth + RBAC + Lesson-in-Course Check"]
  Guard --> Resolve["2. resolveAiProviderConfig() (BYOK -> Instance)"]
  Resolve --> Context["3. buildTutorContext() + Focus Verification"]
  Context --> Summary["4. Load Owned Thread Summary -> windowTurns() (<= 16 msgs)"]
  Summary --> Recall["5. MemoryService.recall() (best-effort, <= 20 prefs + <= 3 snippets)"]
  Recall --> Adapt["6. loadAdaptivePlan() (only in activityMode = review)"]
  Adapt --> Prompt["7. buildAiSystemPrompts() (account_name, onboarding turns 1-2, original examples)"]
  Prompt --> Stream["8. TanStack AI chat() SSE Stream (maxIterations = 8)"]

  Stream --> Tools["Tools: 5 read tools + save_learner_memory (tutor) / 3 read tools (author)"]
  Stream --> FocusHdr["Response Header: Learnia-Tutor-Focus (verified JSON locator)"]
  Stream --> WaitUntil["waitUntil(): AiUsageRepository.recordUsage()"]
```

- **Lesson cold start:** a tutor request with `courseId` and `lessonId` gets the lesson on its first inference via [`buildTutorContext`](../apps/api/src/modules/ai/application/build-tutor-context.ts). The pure [tutor context policy](../apps/api/src/modules/ai/domain/tutor-context.policy.ts) returns at most 6,000 characters: titles, then the whole lesson if it fits, otherwise a heading outline and the opening passage. Placed once in a `<lesson_reference>` block at the start of the latest learner message as reference data (never privileged instructions), excluding quiz answers, explanations, private notes, and progress.
- **Lesson focus:** optional `focus` (`selection` with `revision`, `section`, `block`, `start`, `end`; or `section`/`viewport` with `revision` and `section`) references the shared versioned [lesson projection](../packages/domain/src/lesson-projection.ts) in `@learnia/domain`. The server rebuilds the projection from the stored lesson and wraps the selection in `<selected>` tags within the 6,000-character budget. Stale or unmappable explicit focus returns `409 TUTOR_FOCUS_STALE`; oversized selection (>2,000 chars) returns `400 TUTOR_FOCUS_TOO_LONG`. Verified focus is returned in the `Learnia-Tutor-Focus` SSE response header.
- **Original examples & conversational onboarding:** tutor prompts instruct the model to invent fresh examples instead of reusing lesson examples, inject the learner's sanitized auth display name in `<account_name>` (overridden by saved `profile/name`), and check missing core preferences (`learning/examples`, `learning/style`, `learning/pace`, `learning/goal`) during turns 1–2 of a fresh `chat` thread to offer natural 1–2 question personalization.
- **Practice & adaptive review:** in `practice`, `assess`, and `review` activity modes, the tutor emits structured ```` ```practice-exercise ```` blocks (`multiple_choice`, `gap_fill`, `true_false`, `flashcard`, `open_response`, `code_exercise`) grounded strictly in lesson content. Practice outcomes save idempotently to `practice_evidence` and drive spaced-review recommendations (`/api/courses/{courseId}/adapt/plan`).
- **Tutor continuity:** private lesson threads, rolling summaries (refreshed via `waitUntil` after >12 uncovered messages), and resuming archived conversations. See [tutor-continuity.md](tutor-continuity.md).

## Tutor Memory Architecture & Lifecycle

[`save_learner_memory`](../apps/api/src/modules/ai/application/remember-tool.ts) is defined outside the shared MCP catalog and offered only to the lesson tutor. It writes learner-scope memory only (`profile/name`, the six `learning/*` preference topics, or a `learning/note` observation; any scope or course in the arguments is dropped) through `MemoryService.remember`.

```mermaid
flowchart TD
  Tool["save_learner_memory(topic, content, explicit)"] --> Eval["evaluateMemoryCandidate() (accent-folded EN/ES)"]
  Eval -->|"Sensitive (passwords, tokens, health) or trivial"| Reject["Return saved: false with reason"]
  Eval -->|"Accepted"| Settings{"Read memory_settings"}
  Settings -->|"memoryEnabled = false"| MemOff["Return memory_disabled + proposal (UI shows Turn on and save card)"]
  Settings -->|"memoryEnabled = true, automaticCaptureEnabled = false"| Confirm["Return confirmation_required + proposal (learner confirms in chat)"]
  Settings -->|"Both enabled"| Persist["MemoryService.remember() (deduped via SHA-256 sourceEventId)"]
  Persist --> Tables[("memories + memory_revisions (<= 20) + memory_events")]

  subgraph Retrieval["Bounded Relational Retrieval (~0.25 ms)"]
    ReadDB["Fetch <= 20 active preferences + <= 50 newest observations"] --> Prec["resolveEffectivePreferences(): current_request -> course -> learner"]
    Prec --> Score["selectRecallMemories(): whole-word overlap, course > learner, recency"]
    Score --> Format["formatLearnerMemory(): <= 20 prefs + <= 3 snippets, <= 4,000 chars"]
  end
```

- **Defaults:** `memoryEnabled: false`, `automaticCaptureEnabled: false`, `recallEnabled: true`.
- **Safe refusal:** refusals return `{ saved: false, reason }` to the model instead of failing the turn; retries deduplicate via `sourceEventId`.
- **Forgetting:** deleting a memory or clearing a course's memories drops all of the learner's conversation summaries so forgotten facts cannot persist in compressed thread context.
- See [tutor-memory-retrieval.md](tutor-memory-retrieval.md) for matching rules, filters, and the SQLite FTS5 benchmark.

## Background Course Writing

A Cloudflare Workflow (`COURSE_WRITER`) writes empty lessons of a course as editor-only drafts in batches of 8, running three AI requests per lesson (**write → review → quiz**).

```mermaid
flowchart LR
  Start["POST /api/courses/:id/writing"] --> Reserve["Reserve empty lessons in lesson_drafts (run_id)"]
  Reserve --> FanOut["Start CourseWriter Workflow per batch of 8"]
  FanOut --> Step1["Step 1: Write Lesson"]
  Step1 --> Step2["Step 2: AI Review (exact find/replace edits)"]
  Step2 --> Step3["Step 3: Write Quiz from reviewed text"]
  Step3 --> Ready["lesson_drafts.status = ready (learners never read drafts)"]
  Ready --> Accept["Editor reviews & accepts (POST .../draft/accept)"]
```

See [course-writing.md](course-writing.md) for retry policies, staleness cleanup, and Workers Paid CPU measurements.

## External MCP Server & OAuth 2.1

Tools are authored once using TanStack AI `toolDefinition()` in [`learnia-tools.ts`](../apps/api/src/modules/mcp/presentation/learnia-tools.ts) and [`program-tools.ts`](../apps/api/src/modules/mcp/presentation/program-tools.ts), and exposed via `@tanstack/ai-mcp` (`createMCPServer`) at `/api/mcp` behind `@better-auth/mcp` OAuth 2.1 (`jwt()` + `mcp()`).

```mermaid
sequenceDiagram
  participant Client as External MCP Client
  participant Worker as Learnia Worker
  participant Browser as User Browser
  participant D1 as Cloudflare D1

  Client->>Worker: POST /api/mcp (no token)
  Worker-->>Client: 401 + WWW-Authenticate (RFC 9728)
  Client->>Worker: GET /.well-known/oauth-protected-resource/api/mcp
  Worker-->>Client: OAuth Authorization Server metadata
  Client->>Worker: POST /api/auth/oauth2/register (public PKCE DCR)
  Worker-->>Client: client_id
  Client->>Browser: /api/auth/oauth2/authorize (PKCE S256)
  Browser->>Worker: Login (/login) + Explicit Consent (/consent)
  Worker-->>Client: Authorization code -> /api/auth/oauth2/token -> Access Token
  Client->>Worker: POST /api/mcp (Bearer token + tools/call)
  Worker->>D1: Check user not banned (401 if banned) + Per-course RBAC
  D1-->>Worker: Scoped tool result
  Worker-->>Client: JSON-RPC response
```

**Unified Tool Surface (15 tools on MCP; read-only subset in-app):**
- **Read & Navigate (6):** `list_my_courses`, `get_course_outline`, `get_next_lesson`, `get_lesson_content`, `get_my_progress`, `list_my_programs` (MCP only)
- **Learn & Track (3, MCP):** `submit_quiz_attempt`, `mark_lesson_completed`, `save_lesson_note`
- **Authoring (6, MCP, requires `creator`/`super_admin` or course `owner`/`editor`):** `create_course`, `upsert_module`, `upsert_lesson`, `upsert_quiz`, `upsert_program`, `add_course_to_program` (program manager and course `owner`)

## AI Usage Analytics

Every AI invocation records token counts, request counts, completed conversation counts, and estimated cost in **micro-USD** (`1 USD = 1,000,000 micro-USD`) into `ai_usage_hourly`.

```mermaid
flowchart LR
  S1["ai-chat.routes.ts (tutor / author)"] --> Repo["AiUsageRepository.recordUsage()"]
  S2["summarize-thread.ts (summary)"] --> Repo
  S3["write-lesson-drafts.ts (course_writing)"] --> Repo

  Repo --> Pricing["estimateCostMicroUsd() (static tariffs for OpenAI/Anthropic/Gemini; null if custom/unknown)"]
  Pricing --> Upsert[("D1 UPSERT into ai_usage_hourly (UTC hour bucket)")]

  Upsert --> UserAPI["GET /api/ai/usage -> /settings (Personal)"]
  Upsert --> AdminAPI["GET /api/admin/ai-usage -> /admin/analytics (Super Admin + byUser)"]
```

- **Non-blocking:** chat and summary recording runs in `c.executionCtx.waitUntil(...)` so analytics never slows down streaming responses.
- **Privacy & durability:** stores only numeric counters and IDs (never prompt or response text). Foreign IDs are plain text without `ON DELETE CASCADE` so historical totals survive deleted users, courses, or lessons.
- **Unpriced models:** when a provider/model is not in the reference tariff table (e.g. OpenRouter or custom endpoints), `priced_request_count` is not incremented and the API reports `unpricedRequests` so the UI renders `-` instead of `$0.00`.
- **Granularities & windows:** `hour` (default 24h), `day` (default 30d), `month` (default 12m), `year` (default 5y), or explicit ISO date/datetime `from`/`to` bounds.
