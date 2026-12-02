# Learnia web

TanStack Start app and Worker entrypoint. Visual rules: `DESIGN.md`. Structure: `docs/architecture.md`.

```text
src/routes/     Thin: path, beforeLoad, loader, one feature component
src/features/   UI vertical slices (auth/, learning/, studio/, admin/, settings/)
src/shared/     api/ auth/ i18n/ layout/ lib/ ui/
```

Every destination already has a route that renders `PlaceholderPage`. Replace its `component` with one from `src/features/<name>`.

## Data

```tsx
import { api, errorMessage } from '#/shared/api/client'

const coursesQuery = queryOptions({
  queryKey: ['courses'],
  queryFn: () => api.get<{ courses: Course[] }>('/courses'), // path relative to /api
})

// route
loader: ({ context }) => context.queryClient.ensureQueryData(coursesQuery)
// component
const { data } = useSuspenseQuery(coursesQuery)
```

- `api.get|post|put|patch|delete` work in SSR (in process, with the visitor's cookies) and in the browser. The response type is declared by the caller, not checked against the API.
- Failures throw `ApiError` with `code`, `status`, `params`. Show them with `<InlineError error={error} />` or `errorMessage(error)`.
- `authClient` (`#/shared/auth/auth-client`) returns `{ error }`: translate it with `authErrorMessage` (`#/features/auth/auth-error`).
- A loader error keeps its API status in SSR (403, 404). Mutations never wait for the network: offline they fail at once.
- After a mutation that changes the user or their AI key: `queryClient.invalidateQueries(meQuery)`.

## Session and guards (`#/shared/auth/session`)

| Helper | Use |
| --- | --- |
| `requireUser` | `beforeLoad` for pages outside `_app`. Everything under `routes/_app/` already has it, plus the shell |
| `requireStudio`, `requireAdmin` | Already on `_app/studio` and `_app/admin` |
| `requireSignedOut` | `/login` and `/register` |
| `loadMe(queryClient)` | User or `null`, for pages open to both (`/invite/$token`) |
| `meQuery`, `canAccessStudio(me)` | Capabilities in components. Under `_app`, `Route.useRouteContext().me` also works |

Search params are plain strings (repeated keys become arrays), never JSON: Better Auth signs the query of `/login` and `/consent`. On those pages `authClient` adds the signed query to every POST, so MCP sign-in continues by itself. Validate any user-controlled target with `safeRedirect`.

## Text

`import { m } from '@learnia/i18n/messages'`, then `m.learning_title()`. Call messages inside components or functions, never at module scope (the locale is per request).

Add keys to `packages/i18n/messages/{en,es}/<module>.json`, prefixed with the module name, then run `pnpm --filter @learnia/i18n build`. `getLocale` and `setLocale` come from `#/shared/i18n/locale`; `setLocale('es')` writes the cookie and reloads.

## UI (`#/shared/ui/*`)

| File | Exports |
| --- | --- |
| `page` | `Page`, `PageHeader` (the h1), `Section` (`index` from 1, `title`, `action`), `rowsClass` for `<ul>` |
| `button` | `Button`: `variant` primary, outline, ghost, destructive, link; `size` default, sm, icon, inline; `asChild` for links |
| `form` | `useAppForm`, `withForm`, `submitThenChange`; fields `TextField`, `TextareaField`, `SelectField`; `SubmitButton` inside `form.AppForm` |
| `field`, `input`, `select` | `Field` (render prop with id and aria), `Input`, `Textarea`, `Select` (`options`, `value`, `onValueChange`) |
| `dialog` | `Dialog`, `DialogTrigger`, `DialogContent` (`title`, `description`; bottom sheet on mobile), `DialogFooter`, `DialogClose`, `Sheet`, `SheetTrigger`, `SheetContent` (`side`) |
| `dropdown-menu`, `tooltip` | `DropdownMenu*`, `Tooltip` (`content`) |
| `feedback` | `Progress` (`value`, `max`, `label`), `Skeleton`, `EmptyState`, `InlineError` (`error` or children, `onRetry`) |
| `markdown` | `Markdown` (`streaming` while text arrives). Headings start at h2 |
| `course-cover` | `CourseCover`, `COVER_COLORS`, `CoverColor` |

`src/features/auth/login-page.tsx` is the reference form. Signed-out pages use `AuthLayout`.

Lesson and quiz routes set `staticData: { reading: true }` and wrap their page in `ReadingLayout` (`#/shared/layout/reading-layout`) with the course `outline`.

Type utilities: `type-display`, `type-title`, `type-heading`, `type-heading-sm`, `label-mono`. Tailwind's default colors, shadows and weights other than 400 and 500 do not exist here.
