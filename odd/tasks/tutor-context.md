# Lesson tutor context
Objective: Phase 1 of docs/lesson-tutor-plan.md, using docs/tutor-context-engine.md and docs/tutor-reader-experience.md. Branch: feat/tutor-context from e944429. Runner: pnpm test.
Delivery: ask-on-risk, local only. Estimate 900 authored lines plus existing design drafts. Engram: odd/tutor-context/tasks.

## Specs
- S1: "Integrar ambas (recomendado)" — integrate origin/develop 154cf55 and preserve the seven AI commits, including the custom URL, on the new branch. No publishing.
- S2: "Bien, cuando termine el agente, por favor, iniciemos el desarrollo, utiliza de worker opues 5.5 en medium como trabajador" — start phase 1 after PR #14; local opening, contextual actions and styles per the reader design. No model call on open.
- S3: "Me refiero a las de in app, como en este caso, la ia dentro de los cursos." — authorized lesson context and bounded evidence per the context design; preserve existing authoring and no-lesson behavior.
- S4: "me parece expectacular. hagamos asi como dices" — passage selection, source navigation and recovery per the two phase 1 designs. No persistent memory or assessment work yet.

## Tasks
- [x] T1 (S1) inline integration, preserve both branches; ebeb499 (medium, under_budget).
- [x] T2 (S2) delegated to requested Opus 5.5 Medium, local welcome and actions; fb0d53c (medium, under_budget).
- [x] T3 (S3) delegated to requested Opus 5.5 Medium, server context and tests; 251c40a, high, approved.
- [x] T4a (S4) Opus 5.5 Medium, shared projection and verified focus API; b618f8e, high, approved.
- [x] T4b (S4) Opus 5.5 Medium, panel retry and recovery; 954ce91 on feat/tutor-recovery, high, approved.
- [x] T4c (S4) reader actions, panel sources, route wiring and browser checks; 2ffcca9 + 82c05ea, last slice review declined by user.

## Log
- L1: Bien, cuando termine el agente, por favor, iniciemos el desarrollo, utiliza de worker opues 5.5 en medium como trabajador
- L2: "Integrar ambas (recomendado)" — authorized fetch only, PR #14 merged. Merge preview: admin provider detail formatting vs custom base URL. Preserve both. Use sequential workers for overlapping surfaces.
- L3: Merge parents e944429 and 154cf55. Preserved custom URL. Rebuilt stale i18n; web types, 240 tests and staged whitespace passed. 2,417 upstream integration lines; no new tutor code yet.
- L4: T2 RED 4 panel failures, GREEN 11 tutor tests, web types and focused lint passed. 415 authored lines. T4 must snapshot starter style on retry; browser layout unverified.
- L5: T3 580 changed lines, 995 tutor lines through T3. 27 AI tests, API types/lint and six independent probes passed. Risk: item 2 (authorized lesson evidence). Combined review e944429..251c40a exceeded the lens budget before consent. No receipt or report; isolate T3 for assessment.
- L6 (2026-12-12): Continuemos con el desarrollo, continua, trabaja con workers de opus 5.5 medium
- L7: Isolated T3 review review-154f304fc0515276 approved and acknowledged. Nonblocking observations: read failure coverage, fence matching, delimiter handling. Parallel T4a and T4b have independent behavior and disjoint files. T4c connects them after verification.
- L8: T4b RED 5 then 2 persistence failures; GREEN 23 tests, web types, lint and independent recheck. Risk: item 4 (retry/stop ordering). Review review-b5b7394d8d2a16e0 acknowledged. 333 lines, 1328 total tutor lines. Browser behavior still pending. T4a RED then 42 passing; independent B1 blocked links shift selection offsets, correction in progress. Installed lock matches; frozen offline install lacked registry metadata.
- L9: B1 RED then 45 tests passed and 16 links independently checked. Split oversized fixture with 98 assertions preserved. Risk: items 2/5. T4a approved and acknowledged review-7b92460aec07cd9a; 1108 authored lines, 2436 total. Recovery integrated at 820ec26. Avoid empty section hints and handle oversized evidence explicitly.
- L10 (2026-12-12): Reader review review-9e3d27c6e1ef2bc5 approved and acknowledged. Panel sources merged at 2ffcca9 keeping both passage and tutor-source i18n keys; 107 learning tests and web types passed. Route wiring in progress, then integrated Chromium and full suite.
- L11 (2026-12-12): Phase 1 closed locally at 82c05ea. Route wiring, detach-on-send, desktop source jump stays open, compact anchored toolbar; mobile right-edge overflow fixed (360px room) and rechecked in Chromium desktop/mobile. Full suite 340 tests, API/domain/web types, lint and whitespace passed. Final slice native review declined by the user (declined_this_candidate, no receipt). Residual advisories: tight-list toolbar may float over the previous line; selection hooks have no DOM-level automated tests. Not pushed.
