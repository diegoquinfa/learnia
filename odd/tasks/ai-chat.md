# In-App AI Chat & Course Authoring Stream
Objective: Implement streaming in-app AI chat (`POST /api/ai/chat`) with `@tanstack/ai` provider adapters (OpenAI, Anthropic, Gemini, OpenRouter), Socratic tutor & 2-phase course authoring prompts, and shared `createLearniaTools` | Branch: `feat/ai-chat` | Runner: `pnpm test`

## Specs
- S1: Provider adapter factory (`apps/api/src/modules/ai/infrastructure/ai-adapter.factory.ts`) mapping decrypted `{ provider, model, apiKey }` from `resolveAiProviderConfig` to `@tanstack/ai-openai`, `@tanstack/ai-anthropic`, `@tanstack/ai-gemini`, or `@tanstack/ai-openrouter`.
- S2: System prompt builder (`domain/ai-prompt.policy.ts` + `.test.ts`) supporting two modes:
  - `tutor`: Socratic learning assistant grounded in optional `courseId` / `lessonId` context (guides without giving away quiz answers directly).
  - `author`: 2-phase course generation workflow (proposes editable outline first, then calls `create_course` / `upsert_module` / `upsert_lesson` / `upsert_quiz` on demand).
- S3: `POST /api/ai/chat` (auth required): resolves `resolveAiProviderConfig(c.env, authUser.id)` (returns `400 AI_NOT_CONFIGURED` if none), runs `@tanstack/ai` `chat()` with shared `createLearniaTools` + `maxIterations`, and streams SSE via `toServerSentEventsResponse()`.
- S4: Unit + integration tests verifying prompt policy, adapter factory, `401` unauthenticated, `400 AI_NOT_CONFIGURED` when unconfigured, and `200 text/event-stream` response with resolved config.

## Tasks
- [x] T1 (S1): Install `@tanstack/ai-openai`, `@tanstack/ai-anthropic`, `@tanstack/ai-gemini`, `@tanstack/ai-openrouter` and verify adapter + `chat()` + `toServerSentEventsResponse` signatures from installed source — route: inline | risk: item 5 (workspace dependencies) | verified: `pnpm install`
- [x] T2 (S1, S2): Implement `domain/ai-prompt.policy.ts` + `.test.ts` and `infrastructure/ai-adapter.factory.ts` — route: inline | risk: none | verified: `pnpm test` + `pnpm check-types`
- [x] T3 (S3): Implement `presentation/ai-chat.routes.ts` (and schemas) mounted in `apps/api/src/index.ts` — route: inline | risk: item 2 (security/secrets/RBAC) | verified: `pnpm test` + `pnpm check-types`
- [x] T4 (S4): Add integration tests (`presentation/ai-chat.routes.test.ts`) and verify `pnpm test`, `pnpm lint`, `pnpm check-types`, and `pnpm --filter web build` — route: inline | risk: item 6 (verification) | verified: `pnpm test` (32/32), `pnpm lint` (0 errors), `pnpm check-types` (6/6), `pnpm --filter web build` (OK)

## Log
- L1: "si, haz commit y pr a develop, continua con in app module/ai" -> merged PR #6 (`feat/mcp` -> `develop`), branched `feat/ai-chat`, created ODD feature document before first source write.
- L2 (2026-12-02): Installed all 4 TanStack AI provider adapters, set `@openrouter/sdk: false` in `pnpm-workspace.yaml`, implemented `POST /api/ai/chat` streaming SSE with shared `createLearniaTools`. Verified `pnpm test` (13 files, 32/32), `pnpm lint` (0 warnings, 0 errors), `pnpm check-types` (6/6), `pnpm --filter web build` (OK).
