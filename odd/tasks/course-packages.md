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
- S9 (plan §3): export a course as its `owner` or `super_admin`; export a program as its manager and direct owner of every course; preview and install as `creator` or `super_admin`.
- S10 (plan §4, §5): preview writes nothing; install writes everything or nothing; a retry with the same install ID returns the first install; the same content needs `allowDuplicate`.
- S11 (plan §4): migration `0015` only adds; `source_key` never reaches API responses.
- S12 (plan §6): "render external `https://` images behind a host-labelled click-to-load placeholder so learners' browsers never silently ping third-party hosts without consent", in reader and editor, with network-interception verification.
- S13 (plan §3, §7): "Export dialogs in `/courses/:id/edit` and `/programs/:id/edit`". "Warn prominently that **quiz answers and explanations are included**, list excluded drafts (`N drafts not included`) and empty lessons."
- S14 (plan §5, §6, §7): "`/courses/import` screen (Poster + Path preview for courses and programs, linked from `/courses` including empty state)". "Preview never loads media and lists all external hosts." "Warn (do not block) on relative `/`-rooted links at export and import." The install ID is "client-generated per confirmed action, reused across retries"; the same content asks first.
- S15 (plan §3): "display a quiet attribution line to both editors and learners from day 1 (never claim verified authorship)".
- S16 (plan §7): "1-2 licensed CI-validated starter `.learnia.json` files with published SHA-256 digests; update `docs/architecture.md` and `docs/screens.md`."

## Tasks

- [x] T1 (S1-S7): domain contract, digests, export builder, install planner — route: inline — risk: item 3 (question schema shared with the API) — commit: 1ba9e7b, e07c0d0
- [x] T2 (S8): benchmark and locked limits (512 KiB, 800 rows) — route: inline — risk: none — commit: 1ba9e7b
- [x] T3 (S9-S11): persistence & API (plan Work Unit 2) — route: inline — risk: items 1, 2, 4 — commit: c8e0b97, 83ed64e, 899f8e6, 8ec2d1e, 5c8429b, 21607f7
- [x] T4 (S12): Markdown privacy (plan Work Unit 3) — route: inline — risk: item 2 (learner privacy)
- [x] T5 (S13-S16): web UI, starter files & docs (plan Work Unit 4) — route: inline — risk: none — commit: 5b2675d, 89c1249, b24e0c9, 351bb8c, e44872a, c6868bf, e34e5d0, be773bb, ac9d968

## Log

- L1 (2026-12-27): "si, vas a usar astra 6.3 en medium para validaciones. ejecuta: hc --skill por si se acaba astra utiliza agy con neon en medium". It accepts the proposal to start Work Unit 1 on a new branch, including the plan commit.
- L2 (2026-12-27): validators: Astra 6.3 at medium effort, run as an OpenCode subagent because `codex` under `hc` asked for a permanent folder trust; `agy` with `gemini-4-neon-medium` through `hc` when Astra runs out.
- L3 (2026-12-27): the plan assumed the 10 ms CPU limit of Workers Free, but Learnia needs Workers Paid (`docs/course-writing.md`). Plan section 6 now holds the locked limits and the measurements.
- L4 (2026-12-27): a Markdown parser for S7 took about 1 ms per KB and overflowed the stack with 32 KB of nested quotes. A linear scan replaced it; it is approximate, and the reader stays the main barrier.
- L5 (2026-12-27): Astra 6.3 (medium) validated 1ba9e7b and found five defects: quadratic fence scan, unknown metadata in the exported file, `__proto__` accepted, unsafe URL after ten spaces, and a key collision between a course and its installed copy. All were fixed in e07c0d0 with RED tests first, and its recheck confirmed the five.
- L6 (2026-12-27): accepted without change: the quiz API now fills a missing `explanation` with `''`, the value the repository already stored.
- L7 (2026-12-27): verified at e07c0d0: `pnpm test` 776/776, `pnpm check-types` 6/6, `pnpm lint` without errors. Native review: medium risk, not due (`under_budget`), assessed on the whole branch. Next: T3, pending authorization.
- L8 (2026-12-28): "si". It authorizes T3 (plan Work Unit 2).
- L9 (2026-12-28): decisions: packages hold at most 50 courses, like the program editor; a new export keeps the stored credits of an imported course; the web preview, not the API, finds external hosts; the installer can invite (`canInvite: true`), as with any new course.
- L10 (2026-12-28): Astra 6.3 (medium) found that a course and a program sent at once with the same install ID were both installed. 899f8e6 replaces the two receipt tables of the plan with `package_installations` (RED test first) and rewrites `0015`, which was never released. Its recheck confirmed the fix without regressions.
- L11 (2026-12-28): not accepted: export answers 400 to malformed JSON before the 403 check. Every other route does the same, a session is still required, and nothing leaks.
- L12 (2026-12-28): verified at 899f8e6: `pnpm test` 800/800 twice, `pnpm check-types` 6/6, `pnpm lint` without errors. In local workerd with D1, concurrent installs created one course or program, and an exported file gave the same content digest. Not tested on deployed Cloudflare. Native review: high risk, due. Next: that review, then T4, pending authorization.
- L13 (2026-12-28): the user granted the native review (risk, resilience and reliability lenses, without the generated `0015_snapshot.json`, which made it exceed the size limit). It confirmed one defect: a program retry answered with the current courses, not the installed ones. 8ec2d1e stores them in the receipt. Two smaller gaps were closed after it: a course installed inside a program lost its credits when exported alone, and an export over the limits had no test.
- L14 (2026-12-28): not changed: deleting an imported course also deletes its receipt, as the plan asks, so a late retry installs it again (programs changed in L15). A program over the limits is read before it is refused.
- L15 (2026-12-28): the new review round, needed because 8ec2d1e changed the snapshot, confirmed two more defects, both fixed with RED tests first. A default install raced with a confirmed duplicate and both were saved: the install transaction now looks for the duplicate again, instead of a partial unique index. Deleting an imported program removed the credits of its courses: the receipt now outlives the program. Verified: `pnpm test` 804/804, types and lint.
- L16 (2026-12-28): the native validator confirmed both fixes of 21607f7 but rejected the correction, so that review ended without approval (`escalated`). Its reason: a retry of a deleted program now gets 409 instead of a new install. That is what plan section 5 asks ("never `201`"); L14 and the plan text said otherwise and were corrected. Two warnings stay open: a program over the limits is read before it is refused, and the import body is read, up to 512 KiB, before the role check.
- L17 (2026-12-28): Astra 6.3 (medium) checked 8ec2d1e, 5c8429b and 21607f7 and found no defects: 32 race combinations, rollback, credits, isolation between users, `0015` on populated data, and a snapshot that matches the schema. T3 is closed. Next: T4, pending authorization.
- L18 (2026-12-28): "8cont8nua" (a typo of "continua"), in answer to the question about starting T4. It authorizes T4 (plan Work Unit 3).
- L19 (2026-12-28): audit: reader and editor already showed raw HTML as text and dropped executable links, but both fetched external images at once; the editor does not use `<Markdown>`, so it needed its own node view. Both now share `markdown-image.tsx`. The label of the button is drawn by CSS, so it never shifts the passages the tutor points at.
- L20 (2026-12-28): network check in headless Chromium with a logging image server: no request on opening the reader or the editor, nor on copying from the editor; after two clicks, two requests, without referrer. `pnpm test` 813/813, types and lint.
- L21 (2026-12-28): Astra 6.3 (medium) could not open servers in its sandbox, so it checked by reading and by running the URL rule alone. It found that `https:host/i.png` counted as our own image when Learnia runs over HTTP; fixed with a RED test. The browser checks it could not run were done by the author in Chromium: odd URLs, streaming, hydration, paste, undo, replace, delete and focus gave no request without a click. T4 is closed. Next: T5, pending authorization.
- L22 (2026-12-28): "si", in answer to the question about starting T5. It authorizes T5 (plan Work Unit 4).
- L23 (2026-12-28): T5 decisions: the examples are CC BY 4.0 with credit to Learnia (the repository has no license; the user can change it). `GET /courses/{id}` and `GET|PUT /programs/{id}` return `attribution`, and programs also `canExport` and `drafts`. Export and import were checked in Chromium at 1440 and 390 px on a separate database, with no request to other hosts.
- L24 (2026-12-28): Astra 6.3 (medium) found six defects, all fixed: a preview freeze of 13 s, addresses that the reader shows and the preview missed, drafts not counted in programs, export offered to managers who cannot export, a relative credit link and a wrong count in an example. It rejected two versions of the first two fixes. The third one (ac9d968) was not rechecked by Astra: the author compared it with a direct parse of 60,000 random lessons (34,029 with addresses) and found no difference. `pnpm test` 837/837, types, lint and build. Native review not due (medium). The parser itself is still slow with thousands of references to one very long address, so such a lesson can freeze the reader for seconds; it predates this work.
- L25 (2026-12-28): the four work units of the plan's Phase 1 are done. Nothing was pushed.
