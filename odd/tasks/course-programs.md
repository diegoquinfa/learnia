# Course Programs
Objective: Add an optional Program container above courses, with live program-wide access and program invites | Branch: feat/programs (from develop) | Delivery: one feature branch with one commit per task (PR slicing is decided with the user before any PR) | Runner: pnpm test && pnpm check-types && pnpm lint && pnpm --filter web build

## Specs
- S1: "Grupo/escuela -> nivel -> curso -> lecciones" is modeled as Program (optional, new) -> Course -> Module -> Lesson. "me gusta que un curso pueda estar suelto asi sin mas": `courses.program_id` is nullable; deleting a program keeps its courses. Numbering is derived from `position`, never stored in titles.
- S2: "me gustaria que se pueda invitar por programa, porque eso permitiria que tengan acceso a todos los cursos del programa, aunque me gusta que pueda ser solo por curso". Course invites keep working as before. Program invites grant `student` only and exclude `course_id`.
- S3: Program access is live: courses added later are included; removed courses are lost unless the user is a direct member; progress is kept. The direct course role wins over the program `student` role. Removing someone from a program leaves direct course memberships untouched. Reads go through one SQL view, `course_access`; writes stay on `course_members`.
- S4: Permissions: creating a program requires course-creation rights. Only the program creator or a `super_admin` edits it, invites to it, and manages its members. Adding a course requires being that course's `owner` (or `super_admin`). A student sees a program only with the courses they can access.
- S5: The course member list marks people who entered through a program; they are removed from the program, not from the course.
- S6: Studio: create programs and organize their courses (add, remove, reorder), members, and invites.
- S7: My courses: group by program with summed progress; standalone courses get their own section.
- S8: MCP: create programs and assign courses to them.

## Tasks
- [x] T1 (S1, S3, S5): Schema, migration, `course_access` view, membership reads — route: inline — commit: d8fe969 (Risk: items 1, 2)
- [x] T2 (S1, S2, S4): Programs API and program invites — route: inline — commit: 4a01f45 (Risk: item 2)
- [x] T3 (S8): MCP tools — route: inline — commit: a01308f (Risk: item 2)
- [x] T4 (S2, S5, S6): Studio UI and invite page — route: inline — commit: fcb582f (plus API follow-up before it)
- [x] T5 (S7): My courses grouping, docs — route: inline — commit: 4a5df19
- [x] T6 (S1-S8): Independent verification of the whole feature — route: delegated (Risk: item 2)

## Log
- L1 (2026-12-02): "Mi llave, me gustaria mejorar la estructura de los cursos a nivel organizacion. Me refiero estuve pensando algo asi: curso-ingles/ a1-basico/ 01-fundamentos/ 01-el-alfabeto-y-deletrear 02-los-numeros-en-ingles ... 02-presente-simple ... a2-pre-intermedio ... Grupo/escuela -> nivel -> curso -> lecciones si me hago entender? no necesariamente con esos nombres, pero me refiero a tener una forma de organizar por nivel y que cada nivel tenga sus cursos, y estos tengan varias lecciones. como propondrias"
- L2 (2026-12-02): "si, me gusta que un curso pueda estar suelto asi sin mas, me gusta como lo propones"
- L3 (2026-12-02): "me gustaria que se pueda invitar por programa, porque eso permitiria que tengan acceso a todos los cursos del programa, aunque me gusta que pueda ser solo por curso"
- L4 (2026-12-02): "Desde una nueva basada en develop, y sincroniza develop con los cambios que no tenga de main" — approves the proposed design (live access) and implementation.
- L5 (2026-12-02): Merged origin/main into local develop (57ff0f9, merge commit only, not pushed). Baseline: 44 files / 185 tests pass. Inline route: tasks depend on each other.
- L6 (2026-12-02): RED then GREEN observed for T1-T3, the API follow-up, and the T5 overview contract. drizzle-kit dropped ON DELETE from the two `ALTER TABLE ADD` columns; fixed by hand in 0004 and covered by tests. Web grouping and query helpers were written together with their tests (no separate RED).
- L7 (2026-12-02): Found while reading the invite page: program access made `GET /courses` report "already a member" and blocked direct course invites. Fixed with `viaProgram` in the list.
- L8 (2026-12-02): pnpm test 198/198, check-types 6/6, web build OK. Manual run of the build on a temporary D1 (127.0.0.1:3100): create program, add, reorder with focus kept, invite, accept as a new student (200 on program courses, 403 on the standalone one), grouped lists.
- L9 (2026-12-02): Native assess on T1: medium, review_due false (under_budget).
- L10 (2026-12-02): Independent verification (gentle-ai-verify) at 51ba049: S1-S8 met, no blockers; pnpm test 198/198, check-types 6/6, lint exit 0, 12/12 extra probes against the real app and migration. Parent spot check: pnpm test 198/198. Open advisory, not fixed: MCP `list_my_programs` omits courses a super admin added to a program whose manager has no access to them (display only).
- L11 (2026-12-02): Native review: the user granted consent for the whole range, but START stopped with `lens_context_budget_exceeded` (no authority created). The user then granted consent for the smaller range d8fe969..b00d4f1 (API, invites, MCP); lineage review-fcdad283a7bc2cb9 is in `reviewing`, bound to the detached worktree ../learnia-worktrees/review-programs. Both lenses were refused twice with `provider_failed`: the transport needs the reviewer result in the same call and subagents in this session always run in the background. No reviewer result was captured, so no range is reviewed. T1 and the web commits were never submitted as smaller ranges.
- L12 (2026-12-02): Both lens reviewers finished in the background for d8fe969..b00d4f1 with no BLOCKER or CRITICAL findings. Their output arrived outside the capture channel, so it is informational and the native review stays incomplete. Added tests for self-removal and `viaProgram: false` in GET /courses (coverage of existing behavior, no RED). Not taken: tool-count assertions (existing pattern), policy unit tests (covered over HTTP), extra MCP edge cases.
