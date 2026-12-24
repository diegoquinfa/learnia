# v1 Readiness Checklist

- [x] Replace starter `apps/web` with TanStack Start (Cloudflare Workers) and remove unused starter `apps/docs`
- [x] Configure `oxlint` and `oxfmt` at the monorepo root
- [x] Create `packages/db` (Drizzle + local D1) and `packages/domain` (Zod + RBAC capabilities)
- [x] Create `apps/api` (Hono + OpenAPI/Scalar + Better Auth + `@better-auth/mcp`) and mount it at `apps/web` `/api/$` and `/.well-known/$`
- [x] Implement first-run Super Admin setup, `/api/me` (with `canAccessStudio`), unified `invites`, admin settings/users, and two-level RBAC middleware
- [x] Build Course → Module → Lesson → Quiz CRUD, atomic outline reordering, course members, and per-user progress, persisted quiz attempts, and notes tracking
- [x] Add encrypted BYOK / Instance AI layer (`@tanstack/ai`) with read-only in-app drafting + Socratic/Q&A tutor
- [x] Expose shared `toolDefinition()` tools (all 15) via `@tanstack/ai-mcp` (`createMCPServer`) behind `@better-auth/mcp` with open PKCE DCR and explicit user consent
