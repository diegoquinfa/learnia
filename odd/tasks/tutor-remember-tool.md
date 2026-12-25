# Tutor Remember Tool
Objective: let the in-app tutor save what the learner asks it to remember into the learner's own memory, so a new conversation knows it. | Branch: fix/tutor-memory-integrity | Delivery: ask-on-risk | Runner: `npx vitest run apps/api apps/web`

## Specs
- S1: The user's failing case: in one conversation "Soy diego, guardalo"; in a new conversation "Como me llamo y como me gusta aprender?" must be answered from memory, not "No lo tengo".
- S2: Chosen option, verbatim: "El tutor obtiene una única herramienta de escritura, limitada a TU memoria personal: guarda cuando se lo pides ("guárdalo") o cuando detecta una preferencia clara. Respeta tus interruptores de memoria y el filtro de datos sensibles, y aparece en la hoja 🧠 con deshacer/olvidar."
- S3: "Agrega "nombre" como dato de perfil que siempre se carga."
- S4: "Rompe la regla de chat 100% solo lectura, pero solo para tus propios datos (nunca contenido del curso)."

Assumptions (not user-stated): the tool is in-app tutor only (not in the MCP catalog, not in author mode); it writes learner-scope memory only (preferences by fixed topic, free notes as observations); an explicit request saves as `confirmed`, a detected preference as `automatic` (blocked when automatic capture is off); refusals come back to the model as a reason so it can tell the learner.

## Tasks
- [x] T1 (S1-S4): API `save_learner_memory` tool + tutor prompt guidance + `profile/name` topic; web topic label; docs — route: inline — commit: pending (user decision)

Route evidence: one unit of behavior; no Writer trigger.

## Log
- L1 (2026-12-12): "[screenshots] no esta funcionan la memoria en una nueva sesion" — answer to the option question: "Herramienta "recordar" (Recomendado)".
- L2 (2026-12-12): Diagnosis: local D1 `memories` table empty while `memory_settings` is all enabled; no code path writes memory from chat (in-app tools are read-only; memory is only written from the 🧠 sheet); "con videojuegos" came from the same conversation. Recall loads preferences of any topic regardless of the query, so a `profile/name` preference is always recalled; free notes are only recalled on lexical overlap.
- L3 (2026-12-12): T1 implemented. RED: tutor-remember.routes.test.ts 5/5 failed (tool absent); memory.queries.test topic list failed. GREEN after: test setup enables memory (new learners start with memory and automatic capture off — existing behavior), detected-preference test enables automatic capture. Existing tests updated for the requested rule change: tutor tool count 5→6 (tutor-context.routes.test), prompt test checks the `<learner_memory>` tag instead of the substring (the tool name contains it), memory sheet topic options include Name. Checks: `npx vitest run apps/api apps/web` 515/515 (one unrelated members test timed out once at 5s, passed on rerun); `tsc --noEmit` api + web clean. Docs: architecture.md In-app AI rows. Risk: item 2 → independent verifier launched (ses_d9400affdffegh9ENYHIdwwsRY), also covering tutor-context-window.
