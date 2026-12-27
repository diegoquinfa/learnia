# AI Analytics

Objective: Add hourly-bucketed AI usage analytics (tokens, conversations, estimated pricing, provider/model, instance vs BYOK, user/course/lesson) for both super admins and individual users. | Branch: analytics-ai | Delivery: ask-on-risk | Runner: pnpm test

## Specs

- S1: "cada conversación, tal, tal todo lo que se haga en el día, mes, año, hora, proveedor, ... saber solo la cantidad de conversaciones ... un sistema de analíticas para la IA para ver cuánto se está consumiendo, cuantos tokens de pronto si se puede el pricing y demás."
- S2: "para superadmin, y que se separe por ejemplo la ia de la instancia y de pronto dle usuario, tambien que el usuario sepa, incluido modelo proveedor a lo largo del tiempo, completamente optimizado. Esa informacion el super admin tambien la sepa"
- S3: "pensandolo bien, el admin deberia saber cuanto consume cada usuario, entonces si deberia asociar el user id, por los corsos, por las clases etc"

## Tasks

- [x] T1 (S1, S2, S3): Add `ai_usage_hourly` Drizzle schema, D1 migration `0014_ai_usage_hourly.sql`, and pure pricing/window domain policy with unit tests — route: inline — risk: item 1 (DB migration) — verified: `ai-usage.policy.test.ts` (5/5 passed)
- [x] T2 (S1, S2, S3): Implement `AiUsageRepository` (atomic hourly UPSERT + rollup queries) and wire usage recording into `ai-chat.routes.ts`, `summarize-thread.ts`, and `write-lesson-drafts.ts` with integration tests — route: inline — risk: none — verified: `apps/api/src/modules/ai/` (14/14 files, 96/96 tests passed)
- [x] T3 (S2, S3): Add `GET /api/admin/ai-usage` (`super_admin`) and `GET /api/ai/usage` (authenticated self-only) OpenAPI routes with RBAC & aggregation integration tests — route: inline — risk: item 2 (RBAC & user data isolation) — verified: `ai-usage.routes.test.ts` passed
- [x] T4 (S1, S2, S3): Add Admin Analytics tab (`/admin/analytics`), personal AI Usage section in `/settings`, and `en`/`es` i18n catalogs with formatting tests — route: inline — risk: none — verified: `format-usage.test.ts` (3/3 passed), `pnpm --filter web build`, `pnpm check-types` (6/6), `pnpm lint` (0 errors)

## Log

- L1: "Hermanito, Pilla lo que quiero hacer es que cada conversación, tal, tal todo lo que se haga en el día, mes, año, hora, proveedor, respetando como el anonimato y dentro de las cosas completamente de uso y necesario por saber solo la cantidad de conversaciones sin hacer seguimiento de usuarios individuales no, que se pueda hacer chevere todo eso es un sistema de analíticas para la IA para ver cuánto se está consumiendo, cuantos tokens de pronto si se puede el pricing y demás."
- L2 (2026-12-27): "para superadmin, y que se separe por ejemplo la ia de la instancia y de pronto dle usuario, tambien que el usuario sepa, incluido modelo proveedor a lo largo del tiempo, completamente optimizado. Esa informacion el super admin tambien la sepa"
- L3 (2026-12-27): "pensandolo bien, el admin deberia saber cuanto consume cada usuario, entonces si deberia asociar el user id, por los corsos, por las clases etc"
- L4 (2026-12-27): User confirmed single-table `ai_usage_hourly` design with `user_id`, `course_id`, `lesson_id`, `key_source`, `provider`, `model`, `feature`, no cascade deletes, and no message content stored. Implementation authorized.
- L5 (2026-12-27): Completed T1-T4. Fixed SQLite/D1 duplicate `title` column collision in `byLesson` join by using explicit aliases (`course_title`, `lesson_title`). Verified: `pnpm format` (0 errors), `pnpm lint` (0 errors), `pnpm check-types` (6/6 packages), `pnpm --filter web build` (built), `pnpm vitest run apps/api/src/modules/ai/ apps/web/src/features/ai-usage/` (15/15 files, 99/99 tests passed).
