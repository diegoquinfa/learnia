# Learnia - Screens

What each route holds, built with the tokens, type scale and layout rules of [DESIGN.md](../DESIGN.md). Routes follow [architecture.md](./architecture.md). When this file and the code disagree, fix the wrong one in the same change.

## My Learning (`/`)

- "Continue learning" on the course plate (8 of 12 columns): the program, the course title, the next step in `type-title`, the Continue (or "Take the quiz") button and the course progress. Text keeps to the left and the rings to the right; below `md` the plate runs edge to edge under the top bar, with the rings in its top right corner.
- Beside it, an "Up next" queue: the next step of the other active courses, newest activity first; it disappears when there are none, and below `md`, where the gallery already shows each next step.
- "Your rhythm": lessons completed, quizzes taken and days studied over the last 12 weeks, above one 1px line per day, as tall as that day's work (today in `signal`). Days are the learner's local days. It records study and never scores it: no streaks or goals. Hidden without activity.
- "My courses": a gallery of the six latest course plates, each with its program, title, "Next: ..." and progress; below `md` it is one swipeable row that shows part of the next plate. Program order lives in Courses.
- "Worth another look": up to four quizzes whose latest attempt has a mistake, weakest first, with the score in `type-heading`; each opens its attempts. Hidden when there are none.
- MCP setup folds behind one disclosure row at the end.

## Courses (`/courses`)

- Each program heading shows its description, up to three lines.
- Under each program heading, the current course is a cover (7 of 12) and the others are bands beside it. A few bands stretch to the cover's height; many stay compact while the cover sticks.
- The current course is the latest in progress, else the first with something left. A group with nothing left shows only bands, `✓` in place of the number.
- Authors manage here: "Import", "New program", "Manage" beside the program label, a pencil on each course they can edit. Super admins also get "Other courses".
- Below `md` the cover drops its description and the bands stack under it.
- Standalone courses close the page the same way, without numbers.

## Course (`/courses/:courseId`)

- **Poster** (5 of 12, sticky, as tall as the screen): the course plate as a **map**. Role and title on top, the whole relief in the middle, then the next step in `type-heading-sm`, Continue and the progress. Pointing at a ring names its lesson and lights the matching row; clicking opens it. Below `lg` it becomes a banner (edge to edge below `md`) and the rings stop taking the pointer.
- **Path** (7 of 12): a heading row ("Outline" with Invite and Leave), the description, then every module on one continuous 1px line that turns `ink` as steps are done. Lessons are dots numbered `1.1`, each quiz branches off its lesson to a diamond in the number's place; done ones are filled `ink`, the next one `signal`. The path replaces hairline rows here.
- An imported course shows its credit, license and website in one `text-sm` line under the path, here and in the editor. They are what the file says, never a verified author.
- A quiz row shows how many questions it has; once taken, the score of its latest attempt with one square per point, `correct` when perfect and `ink` when there is something to review. A done lesson shows `✓`; the current row sits on `surface` with "Up next →" in `signal`. Pointing at or focusing a lesson lights its ring on the map; a quiz row answers on its own, because it has no ring.
- The rings are a pointer shortcut; the path holds the real links for keyboard and screen readers.
- Whoever can edit the course gets three `label-mono` tabs above the path, each its own route: Course, Edit and People. They share the page's grid, so the poster and the path stay in place.

## Course editor (`/courses/:courseId/edit`)

- **Poster:** the same plate with its fields open. The title keeps `type-heading` over a 1px line and wraps (Enter saves), and picking a cover color repaints the whole poster before saving. Leaving with unsaved changes asks first.
- **Path:** the learner's line and stops without progress. "Add lesson" and "Add module" are the next free stops of the line. Up and down arrows stay visible from `sm`; rename and delete live in a `⋯` menu, which on phones also moves. Order, names and deletions save at once.
- **Write the lessons with AI** sits above the path while there are empty lessons or drafts, with in-app AI: the brief (editable), then "Write N lessons", which first says how many AI requests it takes and who pays. While it writes, the block shows `done / total` and Stop, and each row its status in `label-mono`; a finished draft is marked in `signal`. "Publish N drafts" asks first and skips lessons that already have a text.
- **Export course** and deleting it close the page, for owners and super admins. The export dialog says first that the file holds every quiz answer and how many AI drafts stay out (a program with courses of other authors explains why it cannot be exported); the AI notes are opt-in, and credit, license, version and website are optional (an imported course keeps its own unless the author writes others). After the download, the same dialog lists lessons without text, other sites and links that only work in this instance.

## People (`/courses/:courseId/people`)

- The learner's poster, then members and invites as hairline rows. Invite opens the same dialog as the course page; people who can only invite students see no role choice.

## Lesson reader

- Breadcrumb ("Course / Module / Lesson N / M", see Shell: Reading mode), title in `type-title`, prose. "Mark as completed" and previous/next close the text.
- The margin (from `xl`) is a sticky desk, top to bottom: the tutor block (bordered, on `raised`: title with the `signal` sparkle, one line on what it does, a full-width "Ask the tutor"), then two `label-mono` tabs marked like the active nav row (1px `signal` underline): "Outline" with `done / total` and "My notes" with a `signal` dot once a note exists. Each tab scrolls on its own; the outline opens centered on the current lesson (in `signal`, done items `✓`), and a Note action from a passage switches to "My notes". "Edit lesson" closes the desk below a hairline. Below `xl` the margin folds into the **study dock**: one square `ink` button above the bottom bar, `+` turning into `×`, that unfolds "Ask the tutor" and "My notes" as bordered rows on `raised` over a `canvas` scrim (a disabled tutor row names why). Notes open in a non-modal drawer from the bottom, so the text stays readable above it; Escape or `×` closes it and returns focus to the dock. The outline stays out (the breadcrumb lists replace it).
- The tutor opens locally with the lesson title and three starters. The composer keeps the learner's chosen style and draft when a starter sends its own prompt. The conversation gets the room: activity mode and style are two small selects inside the composer, the adaptive recommendation is one folded line, and "Save to notes" is a quiet ghost action.
- The panel header holds its actions as icons: New conversation (asks first, off while the panel is empty), Earlier conversations, What the tutor remembers. Deleting the history sits below the list of earlier conversations. Earlier conversations open read-only and offer "Continue this conversation", which starts a new one from a short summary; the panel then names the earlier conversation in a collapsible block, `signal` line on its left, with its full text inside. From `lg` the panel is resizable from its left edge (340-760px, remembered; double-click restores 400px).
- While memory is off, a fact worth keeping brings one card under the reply: what memory does, what would be saved, where it lives, "Turn on and save" and "Not now". It appears once per browser for facts said in passing, and every time the learner asks the tutor to remember.
- Recovery keeps the question in place: Stop or a failure leaves the draft alone, labels any cut-off text "Partial answer" and offers "Try again", which resends that same turn in the style it was first sent in. Scrolling up to an earlier answer is never undone by streaming text; "Jump to latest" appears instead. Draft, style and turns survive closing the panel on the same lesson; another lesson starts fresh.
- Passages: a deliberate selection in the prose, or the control beside a section heading, offers Explain, Example and Ask (only with in-app AI) and Note (always). Each action opens the panel once; opening the panel by itself never sends. Note previews the quote above the notes editor without touching the draft. "Passage used" closes the panel and underlines the passage in `signal`; "Return to answer" reopens that same turn.

## Lesson editor (`/courses/:courseId/lessons/:lessonId/edit`)

- The reader's page open for writing: same grid, `type-title` over a 1px line, and the text without a frame in the exact place where it is read. The block handles use the page margin.
- **Desk** (the reader's margin, sticky from `xl`): Save with its status, the AI block where the tutor sits, the quiz as a diamond row, then "View lesson" and Delete below a hairline. Below `xl`, Save and AI become a bar over the navigation, and the AI block unfolds from it.
- An AI draft appears in place of the text, behind a 1px `signal` line; the text stays untouched underneath until the author uses or discards the draft from the desk.
- A draft written in the background opens the same way, with its quiz below the text. Using it copies the text into the editor; saving publishes it with its quiz. The AI block also holds the lesson's objective, which learners never see.
- Authors never see Markdown, which stays the stored format. Milkdown Crepe in the reader's own prose styles: `/` or the `+` handle adds a block, selecting text opens the format bar, the handle drags blocks (no handles below `md`). `Ctrl/Cmd+S` saves from anywhere on the page and Tab leaves the editor. A rejected save moves the focus to the first field to fix.
- Unsaved text is kept in the browser per user and lesson and only offered back: restore or discard, with the page locked until the author answers.

## New course (`/courses/new`)

- The course editor before the course exists: the same poster, where the title, description and color are typed, beside the same path. A title is enough to create it.
- Modules and lessons are typed straight onto the line. Enter goes on to the next lesson, and lessons left blank are dropped on save.
- With AI available and no content yet, a brief (topic, goal, level and size) sits above the path. The outline appears on the line as it is written, one block per lesson on the poster, and lands in the same form: nothing is saved until "Create course". A title the author wrote is kept.
- Drafted lessons show their objective under the title. "Change the outline with AI" takes an instruction and keeps the rest as it was; "Undo AI changes" returns to the previous outline until the new one is edited.

## Import (`/courses/import`)

- Starts with one button to choose a `.learnia.json` file. An error stays beside it, and nothing is installed before the author confirms.
- **Poster:** the course on its color, one ring per lesson, or the program as the pile of its courses. Below, how much it holds, then "Install course" and "Choose another file". Content the author already installed says so, links to it, and the button becomes "Install another copy".
- **Path:** the description, then what may surprise whoever installs it as hairline rows (lessons without text, AI notes, the sites its images and links point to, links that only work in the original instance), then the course path without links. A program lists its courses, each unfolding its own path. The credits close the page.
- The preview shows the names of other sites and never loads anything from them.
- Installing opens the new course, or the program editor.

## Program editor (`/programs/:programId/edit`)

- The course editor one level up: a poster beside a path, made of courses instead of lessons.
- **Poster:** title and description typed in place around the pile of its courses, one slice of each course's relief and color in study order. The slices slide to their new place when the order changes, and pointing at a course lights its slice.
- **Path:** numbered courses with arrows and a `⋯` menu (on phones it also moves). The last stop adds a standalone course. Below: members, invites, export (the course dialog) and delete.

## Quiz editor (`/courses/:courseId/lessons/:lessonId/quiz/edit`)

- Every question on one page, drawn like the learner sees it: the prompt in `type-heading`, answers as bordered rows lettered A-F. The letter marks the correct answer and turns into a `correct` ✓.
- The desk is the lesson editor's, with a map of numbered squares that jumps to each question (from `xl`); the ones a save rejected turn `destructive`.

## Quiz

- A link back to the lesson, the quiz title, and a bar of answered questions.
- One question per screen: "Question N / M" in mono, the question in `type-heading`, answers as bordered targets lettered A-D. Previous/Next, with Next and Submit enabled once the current question is answered; Submit on the last one.
- Results: the score in `type-title`, every answer with its explanation, Retry and past attempts.

## Quiz attempts

- A table of questions × attempts, oldest first: `✓` in `correct`, `✕` in `ink`, a score row at the bottom, so the question that keeps failing stands out. Below it, the latest attempt's answers with explanations, and Retry.
- With no attempts: the empty state with "Take the quiz".

## Management

- **Setup & auth:** first-run super admin setup, sign-in, invite acceptance (instance, program or course invite; existing or new user), the MCP OAuth consent panel.
- **Admin (`/admin/*`):** instance settings (`registration_mode`, instance AI key), users, global invites, AI analytics.
- **Settings:** profile, language, personal AI config (BYOK: the key shows back only as `••••` plus its provider), MCP connections, personal AI usage.

## AI analytics (`/admin/analytics`, and "AI Usage" in Settings)

- The section is named after its period ("Last 30 days"); period and key source sit on its title row.
- **Totals** (4 of 12): total tokens in `type-display`, split into what the AI read and wrote, then conversations, calls and estimated cost.
- **Timeline** (8 of 12): one column per period, empty ones included. It reads the peak until a column is pointed at or chosen with the arrow keys.
- **Breakdown:** one ranking by tokens with tabs: users (admin only), courses, lessons, models, features. Each row shows its share of the total; the first 10 show until "Show all".
- Usage of a model without a known price shows `-`, never `$0.00`.
