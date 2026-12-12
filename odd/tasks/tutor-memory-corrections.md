# Tutor memory corrections
Objective: correct the Resume and remember review findings on fix/tutor-memory-integrity from ca3fe1d. Runner: pnpm test.
Delivery: ask-on-risk, local only, forecast ~1800 authored lines; separate integrity, thread, quality and UX units. Mirror: odd/tutor-memory-corrections/tasks.

## Specs
- S1: "guarda todas las observaciones y disenia el plan de correcion para todo." Preserve the review below, including risks, proof gaps and correction order.
- S2: "Luego orquesta agentes workers para que lo solucionen. TODO" — Memory integrity: enforce one active preference per owner/scope/course/topic, atomic revision checks including undo and history, bounded retention, source replay, lesson membership and atomic scoped clearing. Preserve existing data.
- S3: "TODO" — Reliable threads: prevent late restore overwrites, duplicate active threads/positions/turns, stale appends after reset and partial answer persistence. Rotate local conversation state, surface reset failure, bound history reads with pagination. Threads remain independent of paused memory.
- S4: "TODO" — Quality: bilingual sensitive/trivial filters, complete normalized words, stop words, bounded candidate work and overall prompt, scoped preference priority, isolated relational vs FTS5 comparison. Keep fallback tutoring, untrusted data and evidence separate.
- S5: "TODO" — Controls: use stable semantic topics for language, style, pace, method, examples and goal, free observations without content keys, course override and restoration, provider and history disclosure, independent history deletion. Enforce automatic capture setting; hide the misleading switch until automatic extraction is verified. Allow deliberate management while paused, no new saves or recall.
- S6: "TODO" — Verify the ten review scenarios, prior behavior, migrations on isolated state, EN/ES, types and integration. No remote execution, live data changes or publishing.

## Tasks
- [x] T1 (S1) inline: review inventory and plan — evidence: L2-L5, commit pending.
- [ ] T2 (S2,S5) delegated: memory persistence and settings, independent API unit — pending. Risk: items 1,4.
- [ ] T3 (S3) delegated: thread lifecycle and storage, independent isolated unit — pending. Risk: items 1,3,4.
- [ ] T4 (S4) delegated: domain and prompt quality, isolated evaluation — pending. Risk: item 3.
- [ ] T5 (S5) delegated: semantic UI and disclosure, independent UI unit — pending.
- [ ] T6 (S6) inline integration and independent verification — pending.

## Log
- L1: Ok, guarda todas las observaciones y disenia el plan de correcion para todo. Luego orquesta agentes workers para que lo solucionen. TODO
- L2: Review f786e21..7d2cc97, checked against ca3fe1d. Preserve pure policies, private owner/course boundaries, optional recall, untrusted snippets, separate transcript, explicit preferences and verified practice evidence. Do not infer mastery from chat. Prior approval (426 tests) did not cover concurrent behavior.
- L3: P0: manualTopicKey uses 60 ASCII slug characters: contradictory languages coexist, long/non-Latin notes collide. Revision check precedes unconditional update/delete; history can diverge on failure. No active preference uniqueness. Probe: "Tengo un diagnóstico de diabetes", "hola", "gracias" accepted, "Prefiero ejemplos de skateboarding" rejected. Test UI override, two edits, undo vs edit, failed history write and bilingual filtering.
- L4: P0: restore can overwrite the first turn; in-flight append may enter a fresh conversation. First POSTs can fork, length-based positions race, failed reset silent, conversation ID retained. Test simultaneous creation, reset vs append, delayed restore and retries. P1: avoid full transcript scans and keep interrupted turns out of completed history.
- L5: P1: "futbol" misses "fútbol", "arboles" misses "árboles", "¿Qué es una variable?" matches "luna". Test accents, stop words, substrings, automatic capture off with recall on. Currently all candidate rows load, revisions grow, clearing loops, course-lesson pairs unchecked, toggling capture promises absent behavior. Keep manual controls; no automatic model writes or vector store. Document retention and distinguish forgetting from deleting history.
