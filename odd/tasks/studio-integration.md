# Studio integration

Objective: edit courses, lessons, quizzes and programs where they are studied, and retire `/studio`. Branch: `feat/course-editor` for T1, then one branch and one PR per task, chained on #21. Runner: `pnpm test`, `pnpm check-types`, `pnpm lint`, `pnpm build`.

## Specs

- S1: `/studio/courses/:id` becomes `/courses/:id/edit` (the poster shows title and color live; the same path, editable) and `/courses/:id/people` (members and invites). One invite dialog. Arrows stay visible on desktop; rename and delete go to a `⋯` menu, which on phones also moves.
- S2: `/studio/.../lessons/:id` becomes `/courses/:id/lessons/:id/edit`, writing where the lesson is read, with save and AI fixed in the margin; the quiz gets `.../quiz/edit`. The local draft, `Ctrl+S` and the leave warning stay.
- S3: `/studio/new` becomes `/courses/new` with one entry: a title, or a description for the AI.
- S4: `/studio/programs/:id` becomes `/programs/:id/edit`: courses in order, details and people. Courses shows the program description.
- S5: remove what is left of `/studio` and use one query per course.
- S6: every phase redirects its old URLs and keeps the current permissions. No database changes.

## Tasks

- [x] T1 (S1, S6): course editor and people, inline - commit: see L4
- [ ] T2 (S2, S6): lesson and quiz editors - commit: pending
- [ ] T3 (S3, S6): new course - commit: pending
- [ ] T4 (S4, S6): programs - commit: pending
- [ ] T5 (S5): cleanup - commit: pending

## Log

- L1 (2026-12-24): "Sigamoos con otro parte, como podemos re diseniar o integrar las rutas que quedaron de /studio ? Haz ese analisis, crea un plan"
- L2 (2026-12-24): plan of five phases proposed; asked to start with phase 1 on top of #21: "Si por fa"
- L3 (2026-12-24): `DESIGN.md` and `docs/architecture.md` were at the 20,000 byte hook limit; the screens moved to `docs/screens.md` and the v1 checklist to `docs/v1-checklist.md`.
- L4 (2026-12-24): T1 done in `feat(learning): edit courses on their own page`. Checked in the browser on a copy of the local database, desktop and phone: old URL redirect, live color and title, Enter saves, leave warning, move, rename and delete with focus return, add lesson, invite, missing course, delete course.
