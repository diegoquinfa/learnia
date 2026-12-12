# Lesson tutor Phase 3: Resume and remember
Objective: Phase 3 of docs/lesson-tutor-plan.md (resumable lesson threads separate from optional learner-wide & course personal memory, memory controls, scoped relational retrieval). Branch: feat/tutor-memory from f786e21. Runner: pnpm test.
Delivery: ask-on-risk, local only. Engram: odd/tutor-memory/tasks.

## Specs
- S1: "Separate resumable lesson threads from optional learner-wide and course memory." — Private per-learner, per-course, per-lesson threads that restore on reopen without an inference call; starting a new conversation does not erase personal memories.
- S2: "Build a separate `memory` module inside the existing API... Its domain must work without a chat session, model provider, database or search engine." — Pure domain policies in `@learnia/domain` + `apps/api/src/modules/memory/` supporting `recall`, `remember`, `list`, `undo`, `forget`, and `memory_settings` (`memory_enabled`, `automatic_capture_enabled`, `recall_enabled`).
- S3: "Two scopes, one private owner... current request -> course preference -> learner-wide preference." — Learner-wide memories forbid `courseId`/`lessonId` and follow the learner across courses; course memories require `courseId` and stay strictly in that course; zero cross-owner or cross-course leaks.
- S4: "Deliver memory controls and scoped retrieval before enabling automatic saves... Disabling memory still allows tutoring." — "What the tutor remembers" UI (pause/resume, auto-capture toggle, scoped list, add/edit, undo with revision check, forget, clear course) + bounded untrusted recall in `ai-chat` (skipped when paused/disabled).

## Tasks
- [x] T1 (S1, S2, S3): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — `@learnia/domain` pure memory policies/schemas + end-to-end in-memory proof test + `packages/db` `memories`, `memory_revisions`, `memory_settings`, `tutor_threads`, `tutor_thread_messages` tables & Drizzle migration — commit: 57fb591.
- [x] T2 (S1, S2, S3, S4): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — `apps/api/src/modules/memory/` vertical slice + resumable lesson thread routes + `ai-chat` bounded recall integration + integration tests — commit: 7c1ad6b.
- [x] T3 (S1, S4): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — web tutor thread restore/new-conversation + "What the tutor remembers" controls UI + en/es i18n + tests — commit: 7d2cc97.
- [x] T4 (S1-S4): reviewer (`opencode-go/glm-5.3` via `hc`) — independent adversarial review APPROVED with zero blockers; 83 files / 426 tests green at `7d2cc97`.

## Log
- L1 (2026-12-12): Phase 2 closed locally at f786e21 (APPROVED by GLM-5.3, 77 files / 391 tests). Branched `feat/tutor-memory` from `f786e21`.
