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
- [x] T2 (S2, S6): lesson and quiz editors, inline, branch `feat/lesson-editor` - commit: see L6
- [x] T3 (S3, S6): new course, inline, branch `feat/new-course` - commit: see L7
- [x] T4 (S4, S6): programs, inline, branch `feat/program-editor` - commit: see L8
- [x] T5 (S5): cleanup, inline, branch `feat/retire-studio` - commit: see L9

## Log

- L1 (2026-12-24): "Sigamoos con otro parte, como podemos re diseniar o integrar las rutas que quedaron de /studio ? Haz ese analisis, crea un plan"
- L2 (2026-12-24): plan of five phases proposed; asked to start with phase 1 on top of #21: "Si por fa"
- L3 (2026-12-24): `DESIGN.md` and `docs/architecture.md` were at the 20,000 byte hook limit; the screens moved to `docs/screens.md` and the v1 checklist to `docs/v1-checklist.md`.
- L4 (2026-12-24): T1 done in `feat(learning): edit courses on their own page`. Checked in the browser on a copy of the local database, desktop and phone: old URL redirect, live color and title, Enter saves, leave warning, move, rename and delete with focus return, add lesson, invite, missing course, delete course.
- L5 (2026-12-24): the user briefly asked for the program editor, then corrected: "ah, vas por fases, si abre el pr, luego continua fase 2. Me confundi." T1 is PR #22.
- L6 (2026-12-24): T2 done in `feat(learning): edit lessons and quizzes where they are read`. Checked in the browser on a copy of the local database with a simulated AI answer: redirect, save, `Ctrl+S`, leave warning, local draft, AI use and discard, quiz errors, move and delete, on desktop, tablet and phone.
- L7 (2026-12-24): T2 is PR #23. T3 done in `feat(learning): start a course on its own page`. Checked in the browser on a copy of the local database with a simulated AI answer: redirect, missing title, outline while it streams, unreadable answer, stop, clear, own title kept, Enter between lessons, leave warning, create by hand and with AI, on desktop; AI outline on phone.
- L8 (2026-12-24): T3 is PR #24. T4 done in `feat(learning): edit programs as a path of courses`. `programDescription` added to the learning overview (RED then GREEN in `course-access.routes.test.ts`). Checked in the browser on a copy of the local database: redirect, move, add and remove courses with focus return, empty title, leave warning, save, missing program, create and delete, on desktop; move on phone.
- L9 (2026-12-24): T4 is PR #25. T5 done in `refactor(learning): retire the Studio routes`. One splat route redirects every old URL; reader and editors share one cached course and lesson, and the lesson editors always load a fresh lesson (RED then GREEN in `courses.queries.test.ts`). Checked in the browser on a copy of the local database, desktop: every old URL, read, edit, save and read again, quiz editor, reorder and back to the course.
