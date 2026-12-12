# Lesson tutor Phase 4: Adapt
Objective: Phase 4 of docs/lesson-tutor-plan.md (concept-linked evidence for targeted review, progressive difficulty, spaced repetition, explain why an item is due, allow skipping, diagnostic on insufficient evidence). Branch: feat/tutor-adapt from 7d2cc97. Runner: pnpm test.
Delivery: ask-on-risk, local only. Engram: odd/tutor-adapt/tasks.

## Specs
- S1: "Use concept-linked evidence for targeted review, progressive difficulty and spaced repetition." — Pure domain scheduling engine in `@learnia/domain` using only valid scored `practice_evidence` (never unverified open-ended/code feedback).
- S2: "Explain why an item is due and allow skipping." — Every recommendation carries a structured reason code/explanation; learners can skip a concept (persisted in `review_skips`) without erasing evidence.
- S3: "A later unaided success changes the next recommendation." — Unaided success advances spaced-repetition interval and difficulty tier (`foundational -> standard -> stretch`), updating the next recommendation; aided success stays at shorter interval and does not claim mastery.
- S4: "With insufficient evidence, offer a diagnostic instead of claiming mastery." — When no scored evidence exists for a lesson/concept (or only unverified feedback), offer a `diagnostic` recommendation rather than claiming mastery.

## Tasks
- [x] T1 (S1, S2, S3, S4): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — `@learnia/domain` pure adaptive review/spaced-repetition/difficulty/skip planner (`adapt.ts` + `adapt.test.ts`) + `packages/db` `review_skips` table & Drizzle migration — commit: 955d241.
- [x] T2 (S1, S2, S3, S4): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — backend `adapt` routes (`GET /api/courses/:courseId/adapt/plan`, `POST/DELETE .../adapt/skip`) + `ai-chat` adaptive review/diagnostic prompt integration + integration tests — commit: 52952d7.
- [x] T3 (S2, S3, S4): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — web adaptive review card (why due, Start review/diagnostic, Skip) + `adapt.queries.ts` + en/es i18n + tests — commit: d46ea67.
- [x] T4 (S1-S4): reviewer (`opencode-go/glm-5.3` via `hc`) — independent adversarial review APPROVED with zero blockers; 87 files / 451 tests green at `d46ea67`.

## Log
- L1 (2026-12-12): Phase 3 closed locally at 7d2cc97 (APPROVED by GLM-5.3, zero blockers, 83 files / 426 tests). Branched `feat/tutor-adapt` from `7d2cc97`.
