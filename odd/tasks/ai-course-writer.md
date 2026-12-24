# AI Course Writer

Objective: let the AI write a whole course in the background, from a real brief, with the author reviewing drafts at the end | Branch: `feat/ai-course-writer` (from `develop` 642836d) | Runner: `pnpm test`, `pnpm check-types`, `pnpm lint`, `pnpm build`
Delivery: ask-on-risk, local commits only. Forecast ~1,600 authored lines.

## Specs

- S1: the brief asks for "nivel, objetivo y tamaño", each lesson gets an editable objective, everything is saved and used "en cada prompt" (outline, lesson, quiz).
- S2: "Refinar el índice con instrucciones, completo o por módulo", without losing work.
- S3: "la IA escribe todo en segundo plano y tú revisas al final". One step per lesson and one per quiz, with retries: "si falla una, no se pierde el resto".
- S4: "Lecciones en borrador, invisibles para los alumnos hasta que las publiques. Las actuales quedarían publicadas."
- S5: "Progreso guardado en la base de datos: puedes cerrar la pestaña y volver."
- S6: "Aviso antes de empezar": about three AI requests per lesson (two until L5), paid by the owner of the key.
- S7: "Sin Paid: la creación manual y lección por lección seguiría como hoy." The user measures the Free plan afterwards, so a run killed by the platform must end as failed, never as pending forever.
- S8 (L5): "Una revisión automática por lección, que busque errores y compruebe que cumple el brief. Sería una petición más por lección."
- S9 (L5): "Mejores instrucciones para los cuestionarios: situaciones nuevas y una sola respuesta válida."

Assumptions: drafts live in their own table, so no learner query changes; the API key is resolved inside each step and never enters the workflow payload.

## Tasks

- [x] T1 (S1): brief and lesson objectives, stored and used in every prompt - inline
- [x] T2 (S2): refine the outline - inline
- [x] T3 (S3, S4, S5, S7): background writer, drafts table, routes and Workflow binding - inline, risk items 1, 4, 5
- [x] T4 (S3-S6): progress, review and publish in the editors - inline
- [x] T5: docs, browser check with a simulated provider, independent verification
- [x] T6 (S8, S9): review each lesson before its quiz, and stricter quiz instructions - inline

## Log

- L1 (2026-12-24): "toma como base develop actualizada. Quiero que me ayudes a revisar ahora mismo el flujo de creacion de los cursos con IA, siento que es muy basico."
- L2 (2026-12-24): offered A (guided) or B (automatic, in the background, reviewed at the end): "La B, investiga que tanto se podria hacer con el plan free de cloudflare? Como es publico el proyecto, esperaba que pudiera desplegarse gratis, pero si esta funcion requiere plan paid, no tengo problema"
- L3 (2026-12-24): asked whether to require Paid and start: "Implementala, luego medimos si funciona o no en plan free"
- T1, T2 (2026-12-24): RED was 3 of 3 failing in `course-brief.routes.test.ts` (the objective reached students); GREEN 655 tests, types and lint. MCP and the tutor pick fields by name, so neither exposes the objective. The outline can be refined before the course is created; "por módulo" is covered by naming the module in the instruction.
- T3 (2026-12-24): RED 12 of 12, GREEN 12. Real local run (built Worker, local Workflows engine, simulated provider): 10 lessons in 2 instances, 9 ready with quiz, 1 failed on purpose. That run showed a rejected request waiting 210 s of retries, so permanent 4xx errors now close the draft at once.
- T4 (2026-12-24): 63 studio tests. Browser check on the built Worker with a simulated provider: brief, outline, refine and undo, create, write 4 lessons (one rejected on purpose), review and save one draft with its quiz, publish the other two, learner page, and the course editor at 390 px. Worker size 2,402 KiB gzip (Free allows 3 MB).
- Found: `localhost` cookies are shared between ports, so local checks use `127.0.0.1`.
- Independent verification (2026-12-24, e1db60c): S1-S7 met except three defects, each reproduced and fixed with a test: restored edits of a draft were hidden behind the original (B1), MCP `upsert_lesson` dropped `objective` (B2), a failed lesson stayed "Failed" after being written by hand (B3). Also fixed: publishing sent the raw text before the edited one, accepting could race with a save, Stop during the start of a long course, bulk publish stopping at the first settled lesson, and blank lessons with an objective. 676 tests.
- Size (S1) only shapes the outline, so it is not stored: later prompts get the outline itself.
- Open: a run paused by hand in the Cloudflare dashboard stays pending until Stop.
- Recheck (187a5c4): B1-B3 fixed.
- Native review of 567a8a9..717c511 (2026-12-24; the whole branch exceeds the reviewer context): two defects corroborated and fixed with tests. Text restored from a discarded draft published the quiz of a newer one, so accepting now names the draft (`runId`). The brief field kept an old text after another editor saved and could overwrite it.
- Targeted validation (fc5580d): both defects confirmed fixed, but it rejected the correction because browser copies saved with the earlier boolean `taken` were dropped. Fixed afterwards with a test; the native lineage stays escalated, without approval, since it allows one correction.
- L4 (2026-12-24), asked whether to deploy a test and to which account: "si, usa cf" with the account of the user. That account has Workers Paid, so the Free limit was reproduced with `cpuMs: 10`; it was not measured on a Free account.
- Free plan measured: not viable for Learnia as a whole, see `docs/course-writing.md`. The two lessons cut by the limit ended as failed (S7). First real run on Cloudflare: 10 lessons with quizzes in about 10 s, simulated provider. Every test resource was deleted.
- L5 (2026-12-24), after the first course written with a real model: "Si, y luego implementar: Qué mejoraría en Learnia 1. Una revisión automática por lección, que busque errores y compruebe que cumple el brief. Sería una petición más por lección. 2. Mejores instrucciones para los cuestionarios: situaciones nuevas y una sola respuesta válida."
- T6 (2026-12-24): RED 7 failing, GREEN 25. Checked with a real model (muse-ember-1.1) on six lessons with known errors: the review found every one, and 18 of its 19 corrections matched the text (the other was ignored). A whole local run of one lesson took 61 s, 22 s of them the review.
