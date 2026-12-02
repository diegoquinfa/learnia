# AI Config & Encryption Foundation
Objective: Implement AES-GCM encryption at rest for AI API keys, user BYOK & instance-level AI config endpoints, and User BYOK -> Instance Key -> none provider resolution | Branch: `feat/ai-config` | Runner: `pnpm test`

## Specs
- S1: AES-GCM encryption helper (`apps/api/src/shared/crypto.ts` + `.test.ts`) using Web Crypto API (`SHA-256` derived 256-bit key from `ENCRYPTION_SECRET`, random 12-byte IV per ciphertext, versioned `v1:<iv>:<ciphertext>` base64url envelope). Works natively on Cloudflare Workers and Node 24.
- S2: User BYOK AI config (`/api/ai/config`): `GET` (returns resolved effective config `{ configured, source: 'user' | 'instance' | 'none', provider, model, hasUserConfig, hasInstanceConfig }` — NEVER returns raw or encrypted API key), `PUT` (`{ provider, model, apiKey }`, encrypts & upserts `user_ai_configs`), `DELETE` (removes user's own config).
- S3: Instance AI config (`/api/admin/ai-config`, `super_admin` only): `GET`, `PUT` (`{ provider, model, apiKey }`, encrypts & upserts `instance_settings`), `DELETE` (clears instance AI config while keeping `registration_mode`).
- S4: Provider resolver (`resolveAiProviderConfig(env, userId)`) returning decrypted `{ source: 'user' | 'instance', provider, model, apiKey }` in priority order `User BYOK -> Instance Key -> null`, plus integration tests proving encryption at rest, priority fallback, `super_admin`-only admin guard, and `/api/me` `hasInAppAi` reflection.

## Tasks
- [x] T1 (S1): Implement Web Crypto AES-GCM encrypt/decrypt helper (`apps/api/src/shared/crypto.ts` + `.test.ts`) — route: inline | risk: item 2 (security/crypto) | verified: `pnpm test` (2/2)
- [x] T2 (S2, S3, S4): Implement `apps/api/src/modules/ai/` (`infrastructure/ai-config.repository.ts`, `application/resolve-ai-provider.ts`, `presentation/ai-config.schemas.ts`, `presentation/ai-config.routes.ts`) and mount in `apps/api/src/index.ts` — route: inline | risk: item 2 (security/RBAC/secrets) | verified: `pnpm test` + `pnpm check-types`
- [x] T3 (S4): Add integration tests (`presentation/ai-config.routes.test.ts`) proving ciphertext-at-rest in D1, BYOK -> Instance fallback, `/api/me` `hasInAppAi` update, and non-admin 403 on `/api/admin/ai-config` — route: inline | risk: item 6 (verification) | verified: `pnpm test` (26/26), `pnpm lint` (0 errors), `pnpm check-types` (6/6)

## Log
- L1: "ai y mcp" -> merged PR #4 (`feat/learning` -> `develop`), branched `feat/ai-config`, created ODD feature document before first source write.
- L2 (2026-12-02): Implemented T1-T3 on `feat/ai-config`. Verified `pnpm test` (10 files, 26/26), `pnpm lint` (0 warnings, 0 errors), `pnpm check-types` (6/6 packages).
