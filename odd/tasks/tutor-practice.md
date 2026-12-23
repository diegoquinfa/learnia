# Lesson tutor Phase 2: Practice
Objective: Phase 2 of docs/lesson-tutor-plan.md (Practice, Assess, Review, explicit save-to-notes and create-card, deduplicated practice evidence). Branch: feat/tutor-practice from 82c05ea. Runner: pnpm test.
Delivery: ask-on-risk, local only. Estimate 1,100 authored lines. Engram: odd/tutor-practice/tasks.

## Specs
- S1: "Add Practice, Assess and Review in the same thread." — in-thread activity selection (chat, practice, assess, review) and AI prompt support while keeping existing lesson tutor context and styles working.
- S2: "Start with multiple choice and gap filling; then true/false, flashcards, open responses and code exercises without execution." — structured exercise schema, rendering, and deterministic grading for objective types; open responses and code exercises run without code execution and keep unverified open-ended feedback out of scored results.
- S3: "Add explicit save-to-notes and create-card actions." — "Nothing is saved to notes without an action." Explicit append-to-note and flashcard creation endpoints/UI actions, deduplicated on retry.
- S4: "Hints are available in Practice, not before submission in Assess. A retry cannot double-count a result." — "Practice evidence: learner, course, lesson, concept, source attempt/item, outcome, hint use and time. Deduplicate by source event. Derive review state from valid evidence; keep unverified open-ended feedback out of scored results."

## Tasks
- [x] T1 (S2, S4): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — shared `@learnia/domain` practice/exercise/evidence schemas & hint-gating policy + `packages/db` `practice_evidence` and `flashcards` schema + Drizzle migration — commit: d919eb4.
- [x] T2 (S1, S2, S3, S4): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — backend `practice` routes (deduplicated evidence, flashcards, explicit note append) + `ai-chat` `practiceMode` prompt contract + integration tests — commit: 2719100.
- [x] T3 (S1, S2, S3, S4): delegated (`opencode-go/muse-ember-1.1-free` via `hc`) — web tutor `Practice`/`Assess`/`Review` UI, 6 exercise renderers, hint gating, save-to-notes, create-card, en/es i18n + tests — commit: 8a08cf9.
- [x] T4 (S1-S4): reviewer (`opencode-go/glm-5.3` via `hc`) — independent review found 1 blocker (unclosed `practice-exercise` leak while streaming/assess), fixed in `f786e21` and APPROVED on targeted recheck; 77 files / 391 tests green. Browser smoke check deferred.

## Log
- L1 (2026-12-12): "Vas a continuar con las siguientes fases, utiliza hc para lanzar sub agentes de muse beem 1.1 free como worker / Reviewer glm 5.3 medium / Vas a trabajar toda la noche, continua con las fases que quedan." User confirmed `opencode-go/muse-ember-1.1-free` and `opencode-go/glm-5.3`. Baseline `pnpm test` passed (72 files, 340 tests).
