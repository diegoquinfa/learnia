# Course & Program Packages

Objective: export and import courses and programs as one portable `*.learnia.json` file. Design: `docs/course-packages-plan.md`. | Branch: feat/course-packages | Delivery: ask-on-risk | Runner: `pnpm vitest run packages/domain`

## Specs

- S1 (plan §2): `format: "learnia.course"` and `"learnia.program"`, `schemaVersion: 1`, array order encodes position. "Unknown fields inside `course`/`program` are rejected with bounded error paths and no input excerpts. Unsupported `schemaVersion` returns a localized error naming supported versions."
- S2 (plan §2): "Defined once in `packages/domain` (also unifying the duplicated quiz-question schema between `course.schemas.ts` and `course-writing.ts`)."
- S3 (plan §2): keys match `^[A-Za-z0-9_-]{1,64}$`, "unique per kind within a course (including lessons across modules) and unique across courses within a program". Export preserves `source_key` or derives "a domain-separated opaque SHA-256 hash of `(kind, localUUID)` so raw internal DB UUIDs are never emitted".
- S4 (plan §4): `contentDigest` is SHA-256 of normalized content "excluding `metadata`, `key`, and `packageId`"; `previewDigest` is SHA-256 of "the complete normalized package". "sorted object keys, compact UTF-8 JSON, array order preserved, no Markdown normalization."
- S5 (plan §2, §3): AI notes only when opted in; "refuse to export corrupt multi-quiz lessons, and validate the assembled output through the importer schema before sending."
- S6 (plan §4): install planner with fresh UUIDs, importer as `owner` of every course, program with zero members, standalone course with `program_id = null`.
- S7 (plan §6): "Reject unsafe schemes (`javascript:`, `vbscript:`, `data:`) and executable HTML (`<script>`, `<iframe>`, event handlers)."
- S8 (plan §6): benchmark on representative and adversarial fixtures, then "Lock to the highest values that comfortably clear Free-tier CPU and single-batch atomicity; enforce the same caps on export so every exported file is importable."

## Tasks

- [ ] T1 (S1-S7): domain contract, digests, export builder, install planner — route: inline — commit: pending
- [ ] T2 (S8): benchmark and locked limits — route: inline — commit: pending
- [ ] T3: persistence & API (plan Work Unit 2) — not authorized yet
- [ ] T4: Markdown privacy (plan Work Unit 3) — not authorized yet
- [ ] T5: web UI, starter files & docs (plan Work Unit 4) — not authorized yet

## Log

- L1 (2026-12-27): "si, vas a usar astra 6.3 en medium para validaciones. ejecuta: hc --skill por si se acaba astra utiliza agy con neon en medium". It accepts the proposal to start Work Unit 1 on a new branch, including the plan commit.
- L2 (2026-12-27): validators run through `hc`: `codex --no-daemon` with `gpt-6.3-astra` at medium effort, or `agy` with `gemini-4-neon-medium` when Astra runs out.
