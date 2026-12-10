# Learning Screens
Objective: Ship the six learning screens the user picked from the UI prototype | Branch: feat/learning-screens (from origin/develop 22afc3d) | Delivery: one commit per task on the feature branch; push/PR decided by the user | Runner: pnpm test && pnpm check-types && pnpm lint && pnpm --filter web build

Reference source: the prototype at commit `80ffba4` on branch `prototype/learning-sections` (read with `git show 80ffba4:<path>`). Its code was written under prototype rules (English literals, no tests, a `?variant=` switcher): it shows the target layout and behaviour, it is not code to copy as is.

## Specs
- S0: "Tambien, actualiza @DESIGN.md con @writing-for-agents" and "Lo del design.md eso lo haces tu". The parent rewrites `DESIGN.md` following the writing-for-agents skill and records the chosen screen designs in it.
- S1: My Learning (`/`) is variant B "Study desk" (`prototype-home.tsx` `HomeB`): one framed "Continue learning" card with the next step, its course and program, progress and the Continue/quiz button; an up-next queue beside it with the next step of the other active courses (hidden when empty); "My courses" grouped by program with a "Program" label and the program total only when it has more than one course; MCP setup folded behind a disclosure row at the end. The empty and all-done states keep working.
- S2: Courses (`/courses`) is variant C "Program paths" (`prototype-courses.tsx` `CoursesC`): each program is a rail (label, title, total progress) beside its courses as a numbered sequence in program order, each with description, "Next: ..." once started, and progress; a completed course shows `✓` in `correct` instead of its number; standalone courses close the page under "Standalone courses".
- S3: Course page (`/courses/:courseId`) is variant B "Syllabus" (`prototype-course.tsx` `CourseB`): a sticky summary on the left (cover strip, role, title in `type-heading`, description, progress, an "Up next" block with the step title and Continue, then Edit/Invite/Leave); on the right a numbered syllabus: per module its index in `signal`, title and `done / total`; lessons numbered `1.1`, quizzes as `↳` rows; a done row shows only `✓` (text for screen readers); the current row has a `surface` background and "Up next →" in `signal`.
- S4: Lesson reader is variant B "Margin" (`prototype-lesson.tsx` `LessonB`): meta line "Module / Lesson N / M", title, prose; completion and previous/next close the text; a sticky, self-scrolling right margin from `xl`. The user asked: "Le falta una forma mas facil de ir a todas las clases del curso". So the margin starts with the course title linking to the course and the full course outline with the current lesson marked, then the tutor and Edit in Studio, then personal notes. Below `xl` the existing "Course outline" sheet remains the way to reach every lesson.
- S5: Quiz is variant B "One at a time" (`prototype-quiz.tsx` `QuizB`): a link back to the lesson, the quiz title, a bar of answered questions, one question per screen ("Question N / M"), lettered answer targets (A-D), Previous/Next, Next and Submit enabled only once the current question is answered, Submit on the last question; the existing results screen, retry and attempts link keep working. Keep the current form's guards: no double submit, keyboard focus kept on failure, answers sent in question order, inline errors.
- S6: Quiz attempts is variant C "By question" (`prototype-quiz.tsx` `AttemptsC`): back to lesson, quiz title, a questions x attempts table (oldest first, `✓` in `correct` / `✕` in `ink`, screen-reader text, a score row), then the latest attempt's answers and a retry button. With no attempts it shows the existing empty state with "Take the quiz". Attempts stored without results are left out of the table.
- S7: Every visible string comes from `packages/i18n` in English and Spanish (no literals); no prototype switcher or variant code ships; new non-trivial logic (course state, the attempts table) gets focused tests; components that become unused are deleted; accessibility rules in `DESIGN.md` hold (one h1, sr-only text for icons and marks, `aria-hidden` decorative marks).

## Tasks
- [ ] T0 (S0): Rewrite DESIGN.md with writing-for-agents and the chosen screens - route: inline (parent, per user)
- [ ] T1 (S1, S7): My Learning - route: delegated (user asked for Muse Ember 1.1 subagents)
- [ ] T2 (S2, S7): Courses list - route: delegated
- [ ] T3 (S3, S7): Course page - route: delegated
- [ ] T4 (S4, S7): Lesson reader - route: delegated
- [ ] T5 (S5, S7): Quiz - route: delegated
- [ ] T6 (S6, S7): Quiz attempts - route: delegated
- [ ] T7 (S1-S7): Independent verification of the whole feature - route: delegated

## Log
- L1 (2026-12-10): "Compae, me gusta mucho como se visualiza el estilo del @DESIGN.md pero siento que no esta bien del todo como se muestran las secciones para la plataforma de aprendizaje, haz una verificacion con browse, navega la pagina y una vez crea una lista de posibles mejoras, y hazlas con @prototype"
- L2 (2026-12-10): Picks: "http://localhost:3000/?variant=B", "http://localhost:3000/courses/1c4c8743-e2d7-4870-a086-53b88d2be101?variant=B", lesson `?variant=B` with "Le falta una forma mas facil de ir a todas las clases del curso".
- L3 (2026-12-10): Picks: attempts "?variant=C", "http://localhost:3000/courses?variant=C", quiz "?variant=B".
- L4 (2026-12-10): "Si, usa sub agente de ember 1.1 para eso, tu orquesta nada mas ahora" - approves folding the winners per the proposed plan. Model: `opencode/muse-ember-1.1-free#medium`.
- L5 (2026-12-10): "Tambien, actualiza @DESIGN.md con @writing-for-agents", then "Lo del design.md eso lo haces tu".
- L6 (2026-12-10): Prototype committed as 80ffba4 on prototype/learning-sections. `opencode.jsonc` (local MCP) kept untracked through `.git/info/exclude`. Tasks run one at a time because every screen adds keys to the same `learning.json` catalogs; T0 runs in parallel with T1 (disjoint files).
