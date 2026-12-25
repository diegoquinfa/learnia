# Tutor Memory Hardening
Objective: fix the memory audit findings. | Branch: fix/tutor-memory-integrity | Delivery: ask-on-risk | Runner: `npx vitest run apps/api apps/web`

## Specs
- S1: Compact tutor prompts, with no phrases taken from the user's messages ("que consuma poco y que no este harcodeado instrucciones mias").
- S2: The memory sheet shows the automatic capture switch, off by default, with an explanation; when on, a preference stated in passing is saved.
- S3: With automatic capture off, the tutor only proposes a memory; nothing is written until the learner presses "Guardar" (English UI copy by default, localized through i18n), whatever `explicit` the model sent.
- S4: Forgetting a memory tells the learner it may remain in conversation history and offers to delete it; inherited conversation summaries are cleared. Clearing a summary alone is not enough: without one the full history is sent.
- S5: A new preference never inherits a past expiry; long notes with a shared prefix are both saved (hash the content in the event key).
- S6: Concurrent requests neither leave half-written turns nor overwrite each other's settings.
- S7: At most 50 notes per learner, identical notes are not duplicated, note 51 is refused with a clear message, and every stored note is reachable by recall ranking.

Out of scope: AI/memory module reorganization, sensitive-data filter, unused statuses. No migrations expected.

## Tasks
- [x] T0 (S1): compacted prompts — inline — da67fc0; native review approved (review-f1d784dffc8fc570), 4 informational findings
- [x] T1 (S2): capture switch — inline — RED 2 vs 3 toggles, GREEN web learning 227/227
- [x] T2 (S3): proposal with save button — inline — RED 2 API tests, GREEN 522/522; Risk item 2
- [x] T3 (S4): forget drops summaries and offers history deletion — inline — RED then GREEN 524/524; Risk item 1
- [x] T4 (S5): expiry and hashed event key — inline — RED 3, GREEN 527/527; Risk item 1
- [x] T5 (S6): guarded append and column-only settings upsert — inline — RED 2, GREEN 529/529; Risk item 4
- [x] T6 (S7): 50-note limit and identical-note dedupe — inline — RED 2, GREEN 531/531; Risk item 3

## Log
- L1 (2026-12-23): "Haz un analisis de la estructura, arquitectura del sistema de memoria. Busca fallos o falencias, que mejorarias y que mantendrias. Se estricto." → "Crea el plan para corregir esas." → "E implementa." (approves the plan with the proposal + "Guardar" button when capture is off).
- L2 (2026-12-23): independent verifier: no blockers, S1-S7 met. Fixed afterwards (RED 2, GREEN 533/533): turns with a tool call were not stored; a preference changed back reported saved without saving; forgot banner; "Save below" wording. Open (non-blocking): undo can revive an expired preference as permanent (API only); saved proposal offers Save again after reopening; editing a note can duplicate another; append payload and re-summarize are unbounded; learners already over 50 notes.
