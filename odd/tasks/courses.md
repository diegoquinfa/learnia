# Courses & Authoring Module
Objective: Implement Course -> Module -> Lesson -> Quiz CRUD API with two-level RBAC (instance + course roles), named OpenAPI schemas, and D1 integration tests | Branch: `feat/courses` | Runner: `pnpm test`

## Specs
- S1: Course lifecycle (`/api/courses`): `POST /api/courses` (`super_admin` or `creator`; auto-enrolls creator as `owner` with `canInvite: true`), `GET /api/courses` (lists courses the user is a member of, with membership role), `GET /api/courses/:courseId` (full ordered outline: modules -> lessons -> quizzes), `PATCH /api/courses/:courseId` (`owner`/`editor`/`super_admin`), `DELETE /api/courses/:courseId` (`owner`/`super_admin` only; cascades).
- S2: Module & Lesson authoring: `POST/PATCH/DELETE` modules under `/api/courses/:courseId/modules`, and `POST/PATCH/DELETE` lessons under `/api/courses/:courseId/modules/:moduleId/lessons` (plus `GET /api/courses/:courseId/lessons/:lessonId` for any member to read content & quiz).
- S3: Quiz authoring: `PUT /api/courses/:courseId/lessons/:lessonId/quiz` (upsert quiz + ordered questions for a lesson, `owner`/`editor`/`super_admin` only; strips `correctIndex` when returning quiz to `student` vs editors? Keep authoring response full; learning/attempt endpoint will live in `modules/learning`).
- S4: Two-level RBAC & value-first tests: unit tests for pure course RBAC policy (`course.policy.test.ts`) + integration tests (`course.routes.test.ts`) proving creation, outline retrieval, authoring permissions, student read-only isolation, and cascade delete.

## Tasks
- [x] T1 (S1, S4): Implement pure course RBAC policy (`domain/course.policy.ts` + `.test.ts`) — route: inline | risk: item 2 (security/RBAC) | verified: `pnpm test` (4/4)
- [x] T2 (S1, S2, S3): Implement Drizzle repository (`infrastructure/course.repository.ts`), named OpenAPI schemas (`presentation/course.schemas.ts`), and Hono routes (`presentation/course.routes.ts`, `course-content.routes.ts`) mounted in `apps/api/src/index.ts` — route: inline | risk: item 2 (security/RBAC) | verified: `pnpm test` + `pnpm check-types`
- [x] T3 (S4): Add integration tests (`presentation/course.routes.test.ts`) covering full Course -> Module -> Lesson -> Quiz flow, RBAC enforcement, quiz answer stripping for students, and cascade delete — route: inline | risk: item 6 (verification) | verified: `pnpm test` (20/20), `pnpm lint` (0 errors), `pnpm check-types` (6/6)

## Log
- L1: "Sigue con odd" -> merged PR #2 (`feat/invites` -> `develop`), branched `feat/courses`, created ODD feature document before first source write.
- L2 (2026-12-02): Implemented T1-T3 on `feat/courses`. All files under 20,000-byte guardrail (max 12,269 bytes). Verified `pnpm test` (6 files, 20/20), `pnpm lint` (0 warnings, 0 errors), `pnpm check-types` (6/6 packages).
