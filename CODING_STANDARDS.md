# Learnia Coding Standards

Apply every relevant rule below when writing or reviewing code, tests, translations, or commits.

## Runtime & Module Boundaries

- **Per-request Worker bindings:** Cloudflare bindings arrive on `c.env`. Instantiate Drizzle and Better Auth per request via factories so module scope stays stateless.
- **Inward vertical slicing:** Inside `apps/api/src/modules/<feature>/`, point dependencies inward (`presentation` → `application` → `domain` ← `infrastructure`). Keep `domain/` pure TypeScript and `@learnia/domain`; confine Hono to `presentation/` and Drizzle to `infrastructure/`.
- **File budget:** Keep authored files under 5,000 tokens (20,000 bytes). Split large files by vertical slice or domain entity.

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
