# Lesson Editor
Objective: a Notion-like lesson editor where authors need no Markdown; storage stays Markdown. | Branch: feat/markdown-editor | Runner: pnpm test
Delivery: ask-on-risk

## Specs
- S1: "Quiero que sea un editor sencillo de utilizar, me gustaria uno tipo notion que no se sienta le usuario necesidad de aprender markdown para hacer" (Milkdown Crepe: slash menu, selection toolbar, block drag, no preview pane).
- S2: Saved Markdown renders the same with the reader's renderer: code fence metadata is kept, bare URLs and emails are not written as `<...>`, and opening a lesson without editing marks no change.
- S3: A draft is kept in the browser per user and lesson; on return the author chooses to restore or discard it; it is cleared on save (part of the accepted phase 2).

## Tasks
- [x] T1 (S2): Markdown round trip configuration with tests, inline - commit: b02c48e
- [x] T2 (S1): editor in the lesson form, theme, i18n, DESIGN.md, inline - commit: a89f32b
- [x] T3 (S3): local draft, inline - commit: a89f32b

## Log
- L1: "Ahora vamos por otra feature, mejorar el editor de markdown, que sea top pro maquina, como podemos hacerlo?"
- L2 (2026-12-23): "Vamos por fases 1 y 2 primero", later replaced by S1 and "Probemos con ese" (Milkdown). Syntax warnings dropped: authors no longer write Markdown.
- L3 (2026-12-23): Spike on kit 7.26.1: 35 local lessons, 1 note and a feature corpus render identically after keeping fence meta and writing bare links.
- L4 (2026-12-23): user asked to test it in the browser. Found and fixed: typed URLs saved with a backslash, list markers on their own line, light code theme (stale Vite cache), menus under the top bar, phone padding, and the first Ctrl+S after load putting the old text back on screen (the editor echoed pushed values as typed ones).
- L5 (2026-12-23): 608 tests, check-types and build pass. Editor chunk 362 kB gzip, client only. Not exercised: AI draft "use" (no key tried), block drag, screen reader. Known limit: while the restore banner is unanswered, new typing is not backed up.
- Route: inline (one behavior, no parallel units). Risk: item 5 (new workspace dependencies).
- L6 (2026-12-23): independent verification found B1-B5; fixed in 8dce097 and confirmed by recheck (617 tests with a 30s timeout). Status partial: the B4 fix added R1, literal `**` pairs turn bold after an edit (lib/markdown-editor.ts, readerText). Native review not started.
- L7 (2026-12-23): user asked to fix R1. Fixed: lenient bold is now read as bold on load instead of unescaped on save. RED 2 tests, GREEN 620, types and build pass.
- L8 (2026-12-23): native review review-b4fbd27ca119eb80 ended `escalated` (R3-2, missing UI tests for the draft banner, inconclusive). Corroborated and open: (a) typing while the restore banner is unanswered is not backed up; (b) an escaped `**x**` next to a real bold `**x**` in one paragraph swaps on edit; (c) a browser that denies `window.localStorage` breaks the lesson page. Warnings: unhandled rejection when the editor chunk fails to load; drafts readable by anyone using the same browser profile; no UI tests for save shortcuts or the fallback. Status: partial.
- L9 (2026-12-23): user asked to fix the three review bugs. Fixed: the lesson is locked while a draft is on offer; lenient bold is matched by source position; blocked browser storage no longer breaks the page; also the editor load-failure rejection. Added banner UI tests. RED 4 tests, GREEN 627, types and build pass, lock and restore checked in the browser. Open: drafts readable within the same browser profile; no UI tests for save shortcuts or the textarea fallback.
