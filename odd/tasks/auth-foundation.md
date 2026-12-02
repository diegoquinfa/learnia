# Auth Foundation
Objective: Implement Better Auth on Cloudflare D1 with first-run super_admin bootstrap, invite-only registration guard, and `/api/me` capabilities | Branch: `feat/auth-foundation` | Runner: `pnpm test`

## Specs
- S1: "Auth con better auth" — per-request `createAuth(env)` factory on Cloudflare D1 (`drizzleAdapter(..., { provider: 'sqlite' })`) mounted at `/api/auth/*` inside `@learnia/api`.
- S2: Plugins enabled for v1: `emailAndPassword`, `admin` (roles: `super_admin`, `creator`, `learner`; default `learner`), `jwt`, and `@better-auth/mcp` (OAuth 2.1 for external MCP clients).
- S3: "cuando se self-hostee, lo primero es que el primer usuario o primera entrada sea crear el super admin. Luego, creo que registro cerrado por invitacion" — first user created when D1 has 0 users becomes `super_admin`; subsequent public sign-ups are rejected with `DomainError(AUTH_REGISTRATION_CLOSED)` while `registration_mode` is `invite_only`.
- S4: Capability-driven `/api/me` endpoint returning `{ user: { id, email, name, instanceRole }, capabilities: { canCreateCourses, canManageInstance, hasInAppAi } }` computed via `@learnia/domain`, plus reusable Hono auth middleware (`requireAuth`, `requireInstanceRole`).
- S5: Value-first tests proving observable behavior: unit tests for domain capabilities/error mapping and integration tests (`app.request()`) for first-run `super_admin`, invite-only rejection, and `/api/me` (authenticated vs unauthenticated).

## Tasks
- [x] T1 (S1, S2): Add Better Auth + admin/jwt/mcp Drizzle tables to `packages/db` (`auth.schema.ts`, `oauth.schema.ts`) and generate D1 migration (`migrations/0000_perpetual_squadron_sinister.sql`) — route: inline | risk: item 1 (DB schema/migration) | verified: `drizzle-kit generate` (24 tables)
- [x] T2 (S1, S2, S3): Implement `apps/api/src/modules/auth/` (per-request `createAuth(env)`, first-run `super_admin` + `invite_only` guard hook, `/api/auth/*` mount) — route: inline | risk: item 2 (security/auth) | verified: `pnpm test` + `pnpm check-types`
- [x] T3 (S4): Implement `requireAuth` / `requireInstanceRole` middleware, `GET /api/auth/bootstrap-status`, and `GET /api/me` OpenAPI route returning computed capabilities — route: inline | risk: item 2 (security/RBAC) | verified: `pnpm test` + `pnpm check-types`
- [x] T4 (S5): Add unit & integration tests covering first-run bootstrap, closed registration, `/api/me`, and localized error responses, plus wire `adminClient()` in `apps/web` — route: inline | risk: item 6 (verification) | verified: `pnpm test` (7/7), `pnpm lint` (0 errors), `pnpm check-types` (6/6), `pnpm --filter web build` (OK)

## Log
- L1: "Empecemos con auth, como hacemos aqui, que plugins de better auth me recomiendas para esto, ademas del de MCP" -> confirmed: `emailAndPassword` + `admin` (`super_admin | creator | learner`) + `jwt` + `mcp`.
- L2 (2026-12-02): Installed `@better-auth/mcp` in `@learnia/api` and `vitest` at root on branch `feat/auth-foundation`. Created ODD feature document before first source write.
- L3 (2026-12-02): All T1-T4 implemented and verified (`pnpm test`: 7/7 passed in 1.18s against real SQLite migration + Better Auth + Hono; `pnpm lint`: 0 errors; `pnpm check-types`: 6/6 packages; `pnpm --filter web build`: Worker bundle built).
