# Learnia - Design

The UI is an **editorial** dark study, after [diegoquinfa.dev](https://diegoquinfa.dev): long-form reading beside small technical metadata. Hierarchy comes from **scale and tone**: a lesson title can take half the screen while its module index whispers above it. Generous empty space, near-monochrome surfaces, one lilac **signal**, square corners, hairlines between rows. Surfaces stay flat: depth comes from tone, never from glass, glow, text gradients or decorative shadows.

Every screen answers "what do I study next?" and "did I actually learn it?" fast, and the lesson text always wins the page.

Values live in `apps/web/src/styles.css` (tokens, `@utility` type scale, motion) and shared primitives in `packages/ui`. This file is the reasoning: which token, utility and layout to reach for, and why. When this file and the code disagree, fix the wrong one in the same change.

## Principles

1. **Reading first.** Lessons are long-form prose at a comfortable measure (`max-w-prose`, about 65ch), `text-base` or larger. Chrome recedes while reading.
2. **Next step is always obvious.** Every learning view leads with the next unfinished lesson or quiz. The loop is reading → quiz, and the UI shows where the learner stands in it.
3. **Honest progress.** Progress comes from `lesson_progress` and `quiz_attempts`, never estimated. Every bar carries its numbers ("3 / 12"); stacked digits use `tabular-nums`.
4. **Mistakes are normal.** A wrong answer is `ink` with `✕` and its explanation; a right one is `correct` with `✓`. `destructive` means an error, nothing else.
5. **Progress is personal.** Content is shared, learning state is not. Group views show membership, never another learner's progress, attempts or notes.
6. **AI is optional and names who acts.** With no key, AI actions stay visible but disabled, with a pointer to MCP setup. The MCP consent screen names the client and lists permissions in plain language.
7. **AI output is a draft.** Generated outlines, lessons and quizzes land as editable Studio content; the author sees everything before it is published.
8. **Capabilities, not roles.** `/api/me` capabilities decide what appears. Hiding UI is a convenience; the API enforces every permission.
9. **Honest states.** Every data view has a layout-shaped skeleton, an empty state that says how to start (MCP included), and an inline error.
10. **The learner's language.** Every string comes from `packages/i18n`.

## Color

Dark only, by token name (`bg-canvas`, `text-muted-foreground`, `border-line`). The shadcn names map onto these tokens so the primitives keep working.

| Token | Role |
| --- | --- |
| `canvas` (= `background`) | Page, bars, menu |
| `raised` (= `card`, `popover`) | Dialogs, the auth panel, the tutor panel |
| `surface` (= `muted`, `secondary`, `accent`) | Filled inputs, code blocks, skeletons, hover backgrounds, the current row of a course path |
| `ink` (= `foreground`, `primary`) | Lesson text, titles, active links, the primary button. Aged white |
| `soft` | Secondary text, quiz options at rest, tags |
| `muted-foreground` | Labels, metadata, dates, progress counts |
| `faint` | Decoration a person never has to read: `/` separators, row indices, arrows at rest |
| `line` / `line-strong` | Hairlines / chip, answer-target and outline-button borders |
| `signal` (= `ring`) | The `//` marker, module indexes, the active nav mark, the current lesson, progress fill, focus, primary-button hover. Lilac stays a mark: text and 1px lines, never a fill behind content |
| `correct` | Correct answers and completed marks |
| `destructive` | Errors |

Every text pair passes WCAG AA. **Course covers** are the one place raw colors appear: the API stores a name (`ink`, `signal`, `sand`, `moss`, `clay`, `ocean`) and `COVER_PALETTE` maps it once to a fixed dark palette. Learning screens show it as a **course plate** (see Course plate); Studio, where there is no progress, keeps the plain `CourseCover` with its letter. Markdown is TanStack Markdown (`shared/ui/markdown.tsx`): raw HTML shows as text. It is a subset of CommonMark: no underlined (`===`, `---`) headings, two-space hard breaks or indented code, and write nested lists with the indentation of the parent's text. Code highlighting is TanStack Highlight, themed in `styles.css` through its `th-*` classes with `ink`, `soft`, `muted-foreground`, `signal`, `correct` and `destructive`. Languages are registered in `shared/lib/highlighter.ts` (HTML, CSS, JavaScript, shell); others show as plain text. A fence may carry `title="…"`, `lineNumbers`, `{2,4-6}`, `ins={}`, `del={}` or `error={}`. Fence metadata over 80 characters is ignored by the highlighter (the title still shows).

## Typography

**Geist Sans** for everything a person reads. **Geist Mono** through `label-mono` (11px, uppercase, 0.16em tracking) is the technical voice: navigation, indexes, module and lesson numbers, form labels, dates, metadata, tags, answer letters. Lesson code uses Geist Mono at `text-sm`; those are the only two mono sizes.

Two weights, 400 and 500. Emphasis raises the tone (`muted-foreground` → `ink`); prose `strong` is 500 + `ink`.

| Utility | Use |
| --- | --- |
| `type-display` | One statement that owns the page: the all-done state |
| `type-title` | Page h1, a lesson title, the next step in the "Continue learning" card, a quiz score, the auth statement |
| `type-heading` | A quiz question, a course title in its summary column, section labels, menu links |
| `type-heading-sm` | Dialog and panel titles, module names, program names, row names from `sm` up |
| `text-lg` / `text-base` | Lesson prose from `md` / below `md`, and rows |
| `text-sm` | Hints, errors, code, quiz rows inside an outline |
| `label-mono` | All metadata |

The scale is `@utility type-*`, not `--text-*` theme sizes: `cn` (tailwind-merge) would read `text-display` as a color and drop it next to `text-ink`. Lesson Markdown renders through a `prose` variant mapped to these tokens (square code blocks on `surface`, hairline `hr`).

## Layout

- **Container.** One `container-page` (max 1360px, gutters 20 / 48 / 80px), 12 columns with `gap-x-12` from `lg`.
- **Section.** Every section of every page reads top to bottom: a heading row with the title in `type-heading` (an `h2`) and its action, if any ("View all →", "New course"), aligned right on the same baseline; the content spans the full width below it. The `Section` component (`shared/ui/page.tsx`) is the one way to build it; sections carry no numbers.
- **Group.** A titled subset inside a section (a program and its courses) stacks the same way at a smaller scale: an optional `label-mono` kind ("Program") above the title in `type-heading-sm` (an `h3`), its total progress aligned right on the title row, and its hairline rows below.
- **Page columns.** Side-by-side columns are reserved for a page whose two parts work together: the course page (poster beside path), the "Continue learning" card beside its queue, and the reading margin.
- **Hairline rows.** Lists (courses, modules, lessons, members, invites, attempts) are rows separated by `line` (`rowsClass`: a line above every row and one closing the list). The bordered boxes are three: quiz answer targets, the current-step blocks, and the lesson tutor block.
- **Margin.** Reading screens put tools beside the text: from `xl`, a 20rem column to the right of the 65ch prose, sticky under the top bar and scrolling on its own. Below `xl` it stacks under the text.
- **Spacing.** Sections are separated by space (`py-8 md:py-12`); alternating backgrounds and divider lines between sections stay out.
- **Corners.** Square everywhere (every `--radius-*` is 0); `rounded-full` is for dots.
- **Mobile first.** Main content leaves room for the bottom bar (`pb-32`); dialogs become bottom sheets.

## Course plate

The cover is the progress. `CoursePlate` draws a relief on the course's cover color with **one ring per lesson**, first lesson at the center: `ink` when completed, `signal` for the next lesson, faint for the rest. The outline comes from the course id, so each course keeps a shape of its own on every screen.

- Rings show real lesson state and nothing else. A pending quiz lights no ring: its lesson is already done.
- The plate is decorative (`aria-hidden`); the title and "3 / 12" always sit beside it as text.
- Long courses share rings between neighbouring lessons (40 at most); a shared ring is inked only when all of its lessons are done.
- Hovering the plate's link winds the rings up, and opening the course carries the plate to the next page (a view transition: `morph`, once per course and page).

## Shell

Navigation follows `/api/me` capabilities.

- **Desktop rail** (from `xl`): 16rem on `canvas` with a hairline on its right edge. The lockup ("Learnia" in `label-mono`, `ink`, until a logo exists; the future mark keeps square corners, `ink` on `canvas` or `raised`, at most one `signal` touch, one clear-space unit around it, and its own `favicon.svg` under 20px), then each destination as a mono row with a lucide icon: My Learning, Courses (and `/studio/*`), Admin (when `canManageInstance`), Settings. The current route is `ink` with a 1px `signal` mark on its left edge. It collapses to a 3rem icon rail with tooltips; Ctrl/Cmd+B toggles it.
- **Top bar** (64px, sticky): at `xl` the rail toggle, "New course" when the user can create courses, and the avatar (square, initials in mono) opening name, email, Settings and Sign out.
- **Bottom bar** (below `xl`): My Learning and Courses as icons with `sr-only` names, the current one marked by a 1px lilac line on top, plus "Menu": a full-screen list of every destination as a large numbered link, name, email and "Sign out". New pages go in the rail and the menu.
- **Reading mode:** in a lesson, quiz or attempts page the rail collapses to icons and the **breadcrumb** carries navigation: course (a link to the course page) / module (opens the list of modules) / "Lesson N / M" (opens the list of that module's lessons and quizzes). Each list is a dropdown menu, the current item marked in `signal`. The breadcrumb is the one way to move around a course below `xl`, where the margin outline is hidden.

## Screens

What each route holds; routes follow `docs/architecture.md`.

### My Learning (`/`)

- "Continue learning" on the course plate (8 of 12 columns): the program, the course title, the next step in `type-title`, the Continue (or "Take the quiz") button and the course progress. Text keeps to the left and the rings to the right; below `md` the plate runs edge to edge under the top bar, with the rings in its top right corner.
- Beside it, an "Up next" queue: the next step of the other active courses, newest activity first; it disappears when there are none, and below `md`, where the gallery already shows each next step.
- "Your rhythm": lessons completed, quizzes taken and days studied over the last 12 weeks, above one 1px line per day, as tall as that day's work (today in `signal`). Days are the learner's local days. It records study and never scores it: no streaks or goals. Hidden without activity.
- "My courses": a gallery of the six latest course plates, each with its program, title, "Next: ..." and progress; below `md` it is one swipeable row that shows part of the next plate. Program order lives in Courses.
- "Worth another look": up to four quizzes whose latest attempt has a mistake, weakest first, with the score in `type-heading`; each opens its attempts. Hidden when there are none.
- MCP setup folds behind one disclosure row at the end.

### Courses (`/courses`)

- Under each program heading, the current course is a cover (7 of 12) and the others are bands beside it. A few bands stretch to the cover's height; many stay compact while the cover sticks.
- The current course is the latest in progress, else the first with something left. A group with nothing left shows only bands, `✓` in place of the number.
- Authors manage here: "New program", "Manage" beside the program label, a pencil on each course they can edit. Super admins also get "Other courses".
- Below `md` the cover drops its description and the bands stack under it.
- Standalone courses close the page the same way, without numbers.

### Course (`/courses/:courseId`)

- **Poster** (5 of 12, sticky, as tall as the screen): the course plate as a **map**. Role and title on top, the whole relief in the middle, then the next step in `type-heading-sm`, Continue and the progress. Pointing at a ring names its lesson and lights the matching row; clicking opens it. Below `lg` it becomes a banner (edge to edge below `md`) and the rings stop taking the pointer.
- **Path** (7 of 12): a heading row ("Outline" with Edit, Invite and Leave), the description, then every module on one continuous 1px line that turns `ink` as steps are done. Lessons are dots numbered `1.1`, each quiz branches off its lesson to a diamond in the number's place; done ones are filled `ink`, the next one `signal`. The path replaces hairline rows here.
- A quiz row shows how many questions it has; once taken, the score of its latest attempt with one square per point, `correct` when perfect and `ink` when there is something to review. A done lesson shows `✓`; the current row sits on `surface` with "Up next →" in `signal`. Pointing at or focusing a lesson lights its ring on the map; a quiz row answers on its own, because it has no ring.
- The rings are a pointer shortcut; the path holds the real links for keyboard and screen readers.

### Lesson reader

- Breadcrumb ("Course / Module / Lesson N / M", see Shell: Reading mode), title in `type-title`, prose. "Mark as completed" and previous/next close the text.
- The margin (from `xl`) is a sticky desk, top to bottom: the tutor block (bordered, on `raised`: title with the `signal` sparkle, one line on what it does, a full-width "Ask the tutor"), then two `label-mono` tabs marked like the active nav row (1px `signal` underline): "Outline" with `done / total` and "My notes" with a `signal` dot once a note exists. Each tab scrolls on its own; the outline opens centered on the current lesson (in `signal`, done items `✓`), and a Note action from a passage switches to "My notes". "Edit in Studio" closes the desk below a hairline. Below `xl` the margin folds into the **study dock**: one square `ink` button above the bottom bar, `+` turning into `×`, that unfolds "Ask the tutor" and "My notes" as bordered rows on `raised` over a `canvas` scrim (a disabled tutor row names why). Notes open in a non-modal drawer from the bottom, so the text stays readable above it; Escape or `×` closes it and returns focus to the dock. The outline stays out (the breadcrumb lists replace it).
- The tutor opens locally with the lesson title and three starters. The composer keeps the learner's chosen style and draft when a starter sends its own prompt. The conversation gets the room: activity mode and style are two small selects inside the composer, the adaptive recommendation is one folded line, and "Save to notes" is a quiet ghost action.
- The panel header holds its actions as icons: New conversation (asks first, off while the panel is empty), Earlier conversations, What the tutor remembers. Deleting the history sits below the list of earlier conversations. Earlier conversations open read-only and offer "Continue this conversation", which starts a new one from a short summary; the panel then names the earlier conversation in a collapsible block, `signal` line on its left, with its full text inside. From `lg` the panel is resizable from its left edge (340-760px, remembered; double-click restores 400px).
- Recovery keeps the question in place: Stop or a failure leaves the draft alone, labels any cut-off text "Partial answer" and offers "Try again", which resends that same turn in the style it was first sent in. Scrolling up to an earlier answer is never undone by streaming text; "Jump to latest" appears instead. Draft, style and turns survive closing the panel on the same lesson; another lesson starts fresh.
- Passages: a deliberate selection in the prose, or the control beside a section heading, offers Explain, Example and Ask (only with in-app AI) and Note (always). Each action opens the panel once; opening the panel by itself never sends. Note previews the quote above the notes editor without touching the draft. "Passage used" closes the panel and underlines the passage in `signal`; "Return to answer" reopens that same turn.

### Quiz

- A link back to the lesson, the quiz title, and a bar of answered questions.
- One question per screen: "Question N / M" in mono, the question in `type-heading`, answers as bordered targets lettered A-D. Previous/Next, with Next and Submit enabled once the current question is answered; Submit on the last one.
- Results: the score in `type-title`, every answer with its explanation, Retry and past attempts.

### Quiz attempts

- A table of questions × attempts, oldest first: `✓` in `correct`, `✕` in `ink`, a score row at the bottom, so the question that keeps failing stands out. Below it, the latest attempt's answers with explanations, and Retry.
- With no attempts: the empty state with "Take the quiz".

### Management

- **Setup & auth:** first-run super admin setup, sign-in, invite acceptance (instance, program or course invite; existing or new user), the MCP OAuth consent panel.
- **Studio (`/studio/*`):** the course, lesson and program editors, reached from Courses: two-phase AI generation (editable outline first, then lessons and quizzes on demand), manual editing of every level.
- **Lesson editor:** authors never see Markdown, which stays the stored format. One visual area (Milkdown Crepe) in the reader's own prose styles: `/` or the `+` handle adds a block, selecting text opens the format bar, the handle drags blocks (no handles below `md`). `Ctrl/Cmd+S` saves and Tab leaves the editor. Unsaved text is kept in the browser per user and lesson and only offered back: restore or discard, with the lesson locked until the author answers.
- **Admin (`/admin/*`):** instance settings (`registration_mode`, instance AI key), users, global invites.
- **Settings:** profile, language, personal AI config (BYOK: the key shows back only as `••••` plus its provider), MCP connections.

## Motion

Quiet and useful: `--ease-out-expo`, 300-600ms, animating only `transform`, `opacity` and color. Underlines draw left to right; row titles and arrows shift toward where they lead; dialogs fade and rise; skeletons pulse; progress bars fill once on first view; course plate rings unwind once (900ms); streamed AI text appears as it arrives. `prefers-reduced-motion` stops every transition and animation. Motion is CSS keyframes in `styles.css` plus `IntersectionObserver` where needed.

## Language

Bilingual (English and Spanish) from the first screen. The catalog is `packages/i18n` (Paraglide, one file per module), so a missing key fails the type check. API errors arrive as `{ error: { code, params?, message } }`; the UI translates `code + params` in the active locale and never renders `message`. Visible text uses a hyphen `-` as its dash. Course content stays in the language its author chose.

## Accessibility

- One `h1` per page; section labels are `h2`; lesson headings continue from `h2`.
- Every form control has a label; icon-only buttons and links carry an `sr-only` name.
- Color and icons always have a text twin: quiz feedback and attempt marks carry "Correct: " / "Incorrect: " for screen readers; done rows say "Completed".
- Progress bars expose `role="progressbar"` with `aria-valuenow` / `aria-valuemax`.
- Decorative markers (`//`, `↳`, `→`, `/`, row indices, answer letters) are `aria-hidden`.
- Streaming AI lives in an `aria-live="polite"` region; loading regions use `aria-busy`; errors use `role="alert"`.
- `html` sets `color-scheme: dark`. Choices from a list use `Select` or `Combobox`.
