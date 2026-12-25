# Learnia Coding Standards

## Runtime & Module Boundaries

- **File budget:** Keep authored files under 5,000 tokens (20,000 bytes). Split large files by vertical slice or domain entity.

### Backend

- **Vertical slice:** Work inside `apps/api/src/modules/<feature>/`. Point dependencies inward (`presentation` → `application` → `domain` ← `infrastructure`). Keep `domain/` pure TypeScript and `@learnia/domain`; confine Hono to `presentation/` and Drizzle to `infrastructure/`.
- **Use case:** Put orchestration or behavior shared by REST and MCP in `application/`. For simple operations, the route can wire a policy and repository directly.
- **Worker bindings:** Build Drizzle and Better Auth through request-scoped factories using `c.env` so module scope stays stateless.

**Tracing a request or locating a layer?** See [Backend Structure](docs/architecture.md#backend-structure) for the Worker entry points and a REST/MCP example.

### Web

- **Web feature layout:** Place page components directly in `apps/web/src/routes/`. Inside `apps/web/src/features/<feature>/`, group code into `api/` (`*.keys.ts`, `*.queries.ts`, colocated `*.queries.test.ts`), `components/`, `lib/` (pure rules, schemas, helpers, and colocated `*.test.ts`), and `hooks/` when the feature defines custom hooks.
- **TanStack Query seams:** Centralize feature query keys in `api/*.keys.ts` factories (and cross-feature resource keys in `apps/web/src/shared/<domain>/`), URL-encode dynamic path segments, and invalidate through explicit key prefixes.

## Errors & Internationalization

- **Typed domain errors:** Throw `DomainError(code, status, params?)` with `ERROR_CODES` from `@learnia/domain` in domain and application layers; resolve user-facing text through `@learnia/i18n`.
- **Paraglide catalogs:** Add translations in per-module files under `packages/i18n/messages/<locale>/` and register every new file in `packages/i18n/project.inlang/settings.json`.

## Testing Policy (Value-First)

Verify **observable behavior** through public interfaces:

- **Integration & E2E (default):** Cover user flows, HTTP/OpenAPI contracts (via Hono `app.request()`), RBAC/auth boundaries, invite lifecycles, and persisted D1 state.
- **Unit:** Cover deterministic pure logic — `@learnia/domain` policies, capability checks, parsers, validators, and crypto/token helpers.
- **UI:** Assert real user interactions, accessible roles, and state transitions rather than styling or internal component wiring.
- **Red-Green-Refactor:** When a deterministic runnable test applies, observe a failing (**red**) test first, make it **green**, then refactor while green.

## Commits

- **Conventional Commits:** Write concise Conventional Commits (`type(scope): summary`) authored solely by the human contributor; omit AI attribution and `Co-Authored-By` trailers.
