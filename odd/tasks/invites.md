# Unified Invites Module
Objective: Implement unified instance and course invite links with SHA-256 token hashing, expiry/max-uses/revocation controls, and auto-registration flow | Branch: `feat/invites` | Runner: `pnpm test`

## Specs
- S1: Single `invites` table handles both instance invites (`course_id = NULL`, `super_admin` only) and course invites (`course_id != NULL`, `super_admin`, `owner`, `editor`, or `student` with `can_invite = true` without privilege escalation).
- S2: Security & safety controls: URL-safe random token returned once on creation, only SHA-256 `token_hash` stored in D1; enforce `expires_at`, `revoked_at`, and atomic `uses_count < max_uses` consumption.
- S3: Endpoints under `/api/invites`: `POST /api/invites`, `GET /api/invites`, `DELETE /api/invites/:id`, public `GET /api/invites/:token` preview, and `POST /api/invites/:token/accept` (existing authenticated user joins `course_members`; new user registers via Better Auth `invitedRole` and joins in one flow).
- S4: Value-first unit tests for policy/token helpers and integration tests (`app.request()` + real SQLite D1 migrations) proving instance invites, course invites, RBAC boundaries, exhaustion, and revocation.

## Tasks
- [x] T1 (S1, S2): Implement pure invite domain policy and Web Crypto token/hash helpers (`apps/api/src/modules/invites/domain/invite.policy.ts` + `.test.ts`) — route: inline | risk: item 2 (security/RBAC) | verified: `pnpm test` (5/5)
- [x] T2 (S2, S3): Implement Drizzle repository with atomic `consumeAndEnroll` (`infrastructure/invite.repository.ts`), named OpenAPI schemas (`presentation/invite.schemas.ts`), and Hono routes (`presentation/invite.routes.ts`) mounted in `apps/api/src/index.ts` — route: inline | risk: item 2 (security/invites), item 4 (concurrency/uses_count) | verified: `pnpm test` + `pnpm check-types`
- [x] T3 (S4): Extract shared SQLite/D1 test harness (`apps/api/src/test-utils/memory-d1.ts`) and add integration tests (`invite.routes.test.ts`) covering instance invite, course invite, RBAC, exhaustion, and revocation — route: inline | risk: item 6 (verification) | verified: `pnpm test` (15/15), `pnpm lint` (0 errors), `pnpm check-types` (6/6)

## Log
- L1: "sigue con el backend, crea un rama develop en base a main, y mergea los cambios por pr a develop" -> merged PR #1 (`feat/auth-foundation` -> `develop`) and started `feat/invites`.
- L2 (2026-12-02): Implemented `modules/invites` following `modules/auth` inward vertical slicing. Verified `pnpm test` (4 files, 15/15), `pnpm lint` (0 warnings, 0 errors), `pnpm check-types` (6/6 packages).
