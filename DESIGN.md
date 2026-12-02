# Learnia — Design

The UI borrows the editorial language of [diegoquinfa.dev](https://diegoquinfa.dev): a dark study where long-form reading and small technical metadata coexist. Hierarchy comes from **scale and tone**, not color: a lesson title can take half the screen while its module index barely whispers above it. Lots of empty space, near-monochrome, one lilac signal, square corners, hairlines between rows. No glass, glow, gradients in text, or decorative shadows.

People open the app to answer "what do I study next?" and "did I actually learn it?". Every screen answers those fast. Nothing competes with the lesson text.

> [!NOTE]
> This is the **target** design system. `apps/web` still ships the TanStack Start starter styles; the first UI slice replaces `apps/web/src/styles.css` with the tokens below. Tokens live in `apps/web/src/styles.css` (shared primitives in `packages/ui`). When this file and the CSS disagree, fix whichever one is wrong in the same change.

## Logo

Pending. Until a mark exists, the lockup is the word "Learnia" in Geist Mono Medium, uppercase, tracked 0.16em like `label-mono`, in `ink`. Whatever mark replaces it follows the same rules: square corners, `ink` on `canvas` or `raised` only, at most one `signal` touch, one clear-space unit around it, and a dedicated `favicon.svg` for sizes under 20px.

## Principles for learning

1. **Reading first.** A lesson is long-form prose: comfortable measure (`max-w-prose`, about 65ch), `text-base` or larger, generous line height. Chrome steps back while reading.
2. **Next step is always obvious.** Every course view leads with "Continue" pointing to the next unfinished lesson or quiz. The learning loop is reading → quiz, and the UI shows where the user is in it.
3. **Honest progress.** Progress is computed from `lesson_progress` and `quiz_attempts`, never estimated or rounded up. "3 / 12 lessons" beats a vague bar; a bar always carries its numbers. Use `tabular-nums` wherever digits stack.
4. **Mistakes are normal, not alarming.** A wrong quiz answer uses `ink` with a `✕` and its explanation; a correct one gets the `correct` green and a `✓`. Red (`destructive`) is reserved for errors.
5. **Progress is personal.** Course content is shared, learning state is not. Never show one learner's progress, attempts or notes to another; group views show membership, not grades.
6. **AI is optional and says who is acting.** In-app AI (BYOK or instance key) is an enhancement, never a requirement. When no key resolves, AI actions are disabled with a pointer to MCP setup, not hidden. The MCP consent screen names the external client and lists permissions in plain language, never raw scopes.
7. **AI output is a draft.** Generated outlines, lessons and quizzes land as editable content in Studio. Nothing generated is published without the author seeing it.
8. **Capabilities, not role dashboards.** One workspace; `/api/me` capabilities decide what appears. Hidden UI is a convenience, the API enforces every permission.
9. **Honest states.** Every data view has a skeleton shaped like its layout, an empty state that explains how to start (including "connect your AI assistant over MCP"), and an inline error.
10. **The UI speaks the user's language.** Every string comes from `packages/i18n`; there are no literals.

## Color

Dark only. Use the tokens by name (`bg-canvas`, `text-muted-foreground`, `border-line`), never raw hex.

| Token | Value | Role |
| --- | --- | --- |
| `canvas` (= `background`) | `#0a0a0a` | Page, bars, menu |
| `raised` (= `card`, `popover`) | `#111111` | Dialogs, the auth panel, the tutor panel |
| `surface` (= `muted`, `secondary`, `accent`) | `#181818` | Filled inputs, code blocks, skeletons, hover backgrounds |
| `ink` (= `foreground`, `primary`) | `#f0f0ec` | Lesson text, titles, active links, the primary button. Aged white, never `#fff` |
| `soft` | `#c6c6c0` | Secondary text, quiz options at rest, tags (11.5:1) |
| `muted-foreground` | `#9d9d98` | Labels, metadata, dates, progress counts (7.2:1) |
| `faint` | `#5c5c58` | Decorative only: `/` separators, row indices, arrows at rest |
| `line` / `line-strong` | `#272727` / `#3a3a3a` | Hairlines / chip and outline-button borders |
| `signal` (= `ring`) | `#a78bfa` | The `//` marker of section labels, the active nav mark, the current lesson in an outline, progress fill, focus, hover of the primary button |
| `correct` | `#6fd09c` | Correct answers and completed marks only |
| `destructive` | `#f2726b` | Errors only |

The shadcn names (`background`, `card`, `primary`...) map onto these values so the primitives keep working; `signal` exists because shadcn's `accent` is a hover background.

Rules:

- Contrast lives in a few points: the primary button, titles, small lilac marks. Never lilac backgrounds, icons, or resting buttons.
- Every text pair passes WCAG AA. `faint` is never used for text a person must read.
- **Course covers are the only exception** to non-token colors: the API stores a color name (`ink`, `signal`, `sand`, `moss`, `clay`, `ocean`) and one component maps it once to a fixed dark palette. Nothing else takes a raw color.
- Syntax highlighting in lesson code blocks uses one restrained theme mapped to tokens (`ink`, `soft`, `muted-foreground`, `signal`, `correct`), never a rainbow theme.

## Typography

**Geist Sans** for everything a person reads; **Geist Mono** (`label-mono`: 11px, uppercase, 0.16em tracking) for the technical voice: navigation, section indexes, module and lesson numbers, form labels, dates, metadata, tags. Lesson code blocks use Geist Mono at `text-sm`. Do not invent other mono sizes.

Two weights only: 400 and 500. Never bold; emphasize by raising the tone (`muted-foreground` → `ink`). Inside lesson prose, `strong` maps to 500 + `ink`.

| Utility | Size | Use |
| --- | --- | --- |
| `type-display` | clamp 40 → 76px | The "Continue learning" hero, a course title on its page |
| `type-title` | clamp 32 → 56px | Page h1, a lesson title, the auth statement, a quiz score |
| `type-heading` | clamp 24 → 36px | Section labels, menu links |
| `type-heading-sm` | 20px | Dialog and panel titles, module names, row names from `sm` up |
| `text-lg` / `text-base` | 18 / 16px | Lesson prose from `md` / below `md` and rows |
| `text-sm` | 14px | Hints, errors, code |
| `label-mono` | 11px mono | All metadata |

The scale is `@utility type-*`, not `--text-*` theme sizes: `cn` (tailwind-merge) would read `text-display` as a color and drop it next to `text-ink`.

Lesson content renders through `@tailwindcss/typography` with a `prose` variant mapped to these tokens (no default colors, square code blocks on `surface`, hairline `hr`).

## Layout

- One container: `container-page` (max 1360px, gutters 20 / 48 / 80px). The lesson reader uses a narrower reading column inside it.
- 12 columns with `gap-x-12` from `lg`. **Controlled asymmetry:** labels left, content right.
- `Section` (`shared/ui/page.tsx`) has one layout, `rail`: the heading in columns 1-3, content in 4-12, and its action ("View all →", "New course") under the heading. Below `lg` it collapses to one column with the action beside the heading.
- Every `Section` heading is two lines: `// 0X` with the number in `signal` above the label in `type-heading` (`ink`). Numbers are sequential per page from 01 and never skip; a section that renders only sometimes takes the next free number. The page h1 stays `type-title` and is never numbered.
- Sections are separated by space (`py-8 md:py-12`), never by lines or alternating backgrounds.
- Lists (courses, modules, lessons, members, invites) are hairline rows (`rowsClass`: a line above every row and one closing the list). Never one box per item.
- Corners are square everywhere (every `--radius-*` is 0). `rounded-full` remains only for dots.
- Mobile first: the main content leaves room for the bottom bar (`pb-32`), and dialogs become bottom sheets.

## Shell

Navigation is driven by `/api/me` capabilities, never by role checks in components.

- **Desktop rail** (from `xl`, 1280px): 16rem wide on `canvas`, hairline on its right edge. The lockup at the top, then each destination as a mono row with a lucide icon: My Learning, Courses, Studio (when `canCreateCourses` or editor on any course), Admin (when `canManageInstance`), Settings. The current route is `ink` with a 1px `signal` mark at the row's left edge. It collapses to a 3rem icon rail with tooltips; Ctrl/Cmd+B toggles it. The state lives in memory.
- **Top bar** (64px, `canvas` + hairline, sticky): at `xl` it holds the rail toggle, the primary "New course" button when the user can create courses, and the avatar, a square with the user's initials (mono) that opens a dropdown with name, email (mono), Settings and Sign out.
- **Bottom bar** (below `xl`): My Learning, Courses, Studio (when permitted) as icons (accessible names in `sr-only`), the current one in `ink` with a 1px lilac mark on top. "Menu" opens a full-screen menu with every destination as a large numbered link (`01`... in `faint`, the current one in `signal`), name, email and "Sign out". Never more links in a bar: a new page goes in the rail and the menu.
- **Reading mode:** inside a lesson the shell recedes: the rail collapses to icons and the course outline becomes a toggleable side panel (a sheet below `lg`).

## Screens

What each route holds, following `docs/architecture.md`:

- **Setup & auth:** first-run super admin setup, sign-in, invite acceptance (instance or course invite, existing or new user), and the MCP OAuth consent panel.
- **My Learning (`/`):** "Continue learning" hero with the next lesson, enrolled courses as rows with `done / total` and a progress bar, and MCP connection setup.
- **Course (`/courses/:courseId`):** outline of modules → lessons → quizzes with per-item state (`✓` in `correct`, current in `signal`, rest in `soft`); Edit mode for `owner`/`editor`; Invite when permitted.
- **Lesson reader:** prose, personal notes beside or below it, "Mark as completed", previous/next, and the optional AI tutor panel (Q&A / Socratic).
- **Quiz:** one question at a time or a single list, then a result screen with the score in `type-title`, each answer with its explanation, and past attempts.
- **Studio (`/studio/*`):** course list, two-phase AI generation (editable outline first, then lessons and quizzes on demand), and manual editing of every level.
- **Admin (`/admin/*`):** instance settings (`registration_mode`, instance AI key), users, global invites.
- **Settings:** profile, language, personal AI config (BYOK; the key is never shown back, only `••••` and its provider), MCP connections.

## Motion

Quiet and useful. `--ease-out-expo` (`cubic-bezier(0.16, 1, 0.3, 1)`), 300-600ms, only `transform`, `opacity` and color. Underlines draw left to right; row titles and arrows shift in their direction; dialogs fade and rise. Skeletons pulse. Progress bars fill once on first view. Streamed AI text appears as it arrives with no typing effect added on top. `prefers-reduced-motion` stops every transition and animation.

No animation library: CSS keyframes in `styles.css` and `IntersectionObserver` where needed.

## Language

The app is bilingual (English and Spanish) from the first screen. The catalog is `packages/i18n` (Paraglide, split by module), and every visible string comes from it, so a missing key breaks the type check. API errors arrive as `{ error: { code, params?, message } }`; the UI translates `code + params` with the active locale and never renders `message` directly. Use a hyphen `-` in visible text; no em or en dashes.

Course content is not translated by the app: a course is written (or generated) in the language its author chose.

## Accessibility

- One `h1` per page; section labels are `h2`; lesson headings continue the outline from `h2`.
- Every form control has a label. Icon-only buttons and links have an `sr-only` name.
- Quiz feedback includes a screen-reader prefix ("Correct: ", "Incorrect: ") so color and icons are never the only signal. Progress bars expose `role="progressbar"` with `aria-valuenow`/`aria-valuemax`.
- Streaming AI responses live in an `aria-live="polite"` region.
- Decorative markers (`//`, `↳`, `→`, `/`, row indices) are `aria-hidden`.
- Loading regions use `aria-busy`. Errors use `role="alert"`.
- `html` sets `color-scheme: dark`. Lists are `Select` or `Combobox`, never a native `<select>`.
