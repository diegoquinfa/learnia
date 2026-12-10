# AI Custom Provider
Objective: let users and the super admin add a custom AI provider (OpenAI, Anthropic, or Gemini compatible) with a base URL, and pick the model from a live list with a free-text fallback. | Branch: feat/ai-custom-provider (from develop 22afc3d) | Runner: `pnpm test` (vitest per workspace), `pnpm check-types`
Delivery: ask-on-risk; forecast ~700 authored lines across 3 work-unit commits.

## Specs
- S1: "que se puede agregar un proveedor custom, que se eliga si es base openai o anthropic, o los otros que haya, que se coloque el base url". Applies to both the personal key (Settings) and the instance key (Admin). Custom compatible APIs: OpenAI (chat completions), Anthropic, Gemini. Stored as the compatible `provider` plus a nullable `baseUrl`; a built-in provider has `baseUrl: null`.
- S2: The base URL must be `https`, except `http://localhost` / `127.0.0.1` for local development (up to 300 characters, trailing slash removed). A stored key is reused only when both `provider` and `baseUrl` are unchanged, so a stored key is never sent to a new URL.
- S3: "revisa si se puede hacer que un desplegable con los modelos que ofrece cada" - decided (L2): live from the provider. The API lists the models of the provider (`/models`) with the typed key, or with the stored key when provider and base URL match; Settings uses the user's key, Admin the instance key (super_admin only).
- S4: "y poder agregar custom si es necesario y no aparece el modelo que se quiere en la lista" - the model field stays free text; the list only suggests. A failed listing shows an error without blocking the form.
- S5: Chat (`/api/ai/chat`) uses the base URL when one is stored. Existing configs without a base URL behave as before.

## Tasks
- [x] T1 (S1, S2, S5): API + D1 - `base_url` columns (migration 0005), body/response schemas, key-reuse rule, resolve and adapter factory with `baseURL` - route: inline - Risk: items 1, 2 - RED (2 tests: insecure URL accepted, chat not sent to base URL) -> GREEN; api vitest 79/79, check-types api+db OK - commit: e905fb6; native review risk+reliability approved, acknowledged (lineage review-c795b2aa7337f707)
- [x] T2 (S3): API - `POST /api/ai/models` and `POST /api/admin/ai-models`, provider listing in infrastructure, new error code - route: inline - Risk: item 2 - RED (3 listing tests 404, userinfo URL accepted) -> GREEN; api vitest 82/82, check-types OK - commit: see git log
- [ ] T3 (S1, S3, S4): Web - Custom option, compatible API + base URL fields, model suggestions in Settings and Admin, i18n en/es - route: inline - commit: pending
- [ ] T4 (S1-S5): Independent verification (high-risk items 1, 2) - route: delegated (gentle-ai-verify)

## Log
- L1 (2026-12-10): "Compae, pilla, quiero optimizar un poco la integracion de IA, especificamente la de agregar modelo, quiero que se puede agregar un proveedor custom, que se eliga si es base openai o anthropic, o los otros que haya, que se coloque el base url y revisa si se puede hacer que un desplegable con los modelos que ofrece cada, y poder agregar custom si es necesario y no aparece el modelo que se quiere en la lista."
- L2 (2026-12-10): User picked "Live from provider (Recommended)" for the model list source.
- L3 (2026-12-10): Exploration: TanStack AI adapters accept `baseURL` (`createOpenaiChatCompletions`, `createAnthropicChat`, `createGeminiChat`). Listing endpoints: OpenAI `GET {base}/models` (Bearer), Anthropic `GET {base}/v1/models` (`x-api-key`, `anthropic-version`), Gemini `GET {base}/v1beta/models` (`x-goog-api-key`, filter `generateContent`), OpenRouter `GET https://openrouter.ai/api/v1/models`. Model field: native `<datalist>` suggestions on the existing text field, so typing a model not in the list keeps working (platform feature, no new component).
- L4 (2026-12-10): T1 review advisories folded into T2: base URLs with `user:password@` rejected; built-in providers pinned to their default hosts (R3-1 was not a real regression, the test passed before any change); schema boundaries pinned (300 chars, ftp, 127.0.0.1). Loopback http stays allowed everywhere: Workers cannot fetch loopback.
