# Learning State Module
Objective: Implement per-user lesson progress, quiz grading/attempts, and personal lesson notes scoped strictly to authenticated course members | Branch: `feat/learning` | Runner: `pnpm test`

## Specs
- S1: Per-user lesson progress: `PUT /api/courses/:courseId/lessons/:lessonId/progress` (`{ completed: boolean }`) and `GET /api/courses/:courseId/progress` (returns `completedCount`, `totalLessons`, `percentage`, `completedLessonIds`, and `nextLessonId`).
- S2: Quiz grading & attempts: `POST /api/courses/:courseId/lessons/:lessonId/quiz/attempts` (`{ answers: number[] }`) grades deterministically against `quiz_questions`, persists in `quiz_attempts`, and returns score + per-question feedback (`correct`, `correctIndex`, `explanation`); `GET /api/courses/:courseId/lessons/:lessonId/quiz/attempts` lists the caller's attempt history.
- S3: Per-user lesson notes: `GET` and `PUT /api/courses/:courseId/lessons/:lessonId/note` (`{ contentMarkdown }`) scoped strictly to `userId`.
- S4: Strict per-user isolation & course membership RBAC (`assertCanReadCourse`), backed by unit tests for grading/progress math (`learning.policy.test.ts`) and integration tests (`learning.routes.test.ts`) proving two users on the same course have completely independent progress, quiz attempts, and notes.

## Tasks
- [x] T1 (S1, S2, S4): Implement pure quiz grading & course progress calculation (`domain/learning.policy.ts` + `.test.ts`) — route: inline | risk: none | verified: `pnpm test` (2/2)
- [x] T2 (S1, S2, S3): Implement Drizzle repository (`infrastructure/learning.repository.ts`), named OpenAPI schemas (`presentation/learning.schemas.ts`), and Hono routes (`presentation/learning.routes.ts`) mounted in `apps/api/src/index.ts` — route: inline | risk: item 2 (security/user-scoping) | verified: `pnpm test` + `pnpm check-types`
- [x] T3 (S4): Add integration tests (`presentation/learning.routes.test.ts`) proving progress tracking, quiz grading/attempts, notes, per-user isolation, and non-member 403 rejection — route: inline | risk: item 6 (verification) | verified: `pnpm test` (23/23), `pnpm lint` (0 errors), `pnpm check-types` (6/6)

## Log
- L1: "si" -> merged PR #3 (`feat/courses` -> `develop`), branched `feat/learning`, created ODD feature document before first source write.
- L2 (2026-12-02): Implemented T1-T3 on `feat/learning`. All files under 20,000-byte guardrail (max 11,078 bytes). Verified `pnpm test` (8 files, 23/23), `pnpm lint` (0 warnings, 0 errors), `pnpm check-types` (6/6 packages).
