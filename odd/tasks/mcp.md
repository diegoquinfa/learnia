# MCP Server & Shared AI Tools
Objective: Expose Learnia's shared TanStack AI tool definitions over MCP at `/api/mcp` behind `@better-auth/mcp` OAuth 2.1 authentication | Branch: `feat/mcp` | Runner: `pnpm test`

## Specs
- S1: Shared `toolDefinition()` tools (reusing `courses` & `learning` repositories and RBAC policies):
  - Read & Navigate: `list_my_courses`, `get_course_outline`, `get_next_lesson`, `get_lesson_content`, `get_my_progress`
  - Learn & Track: `submit_quiz_attempt`, `mark_lesson_completed`, `save_lesson_note`
  - Authoring (enforces `super_admin`/`creator` or course `owner`/`editor`): `create_course`, `upsert_module`, `upsert_lesson`, `upsert_quiz`
- S2: MCP server (`@tanstack/ai-mcp`) mounted at `/api/mcp` behind `@better-auth/mcp` OAuth 2.1 (`withMcpAuth` + RFC 9728 `.well-known/oauth-protected-resource` and `.well-known/oauth-authorization-server` discovery endpoints).
- S3: Integration tests proving unauthenticated `/api/mcp` returns 401 with `WWW-Authenticate` metadata, discovery endpoints return valid OAuth 2.1 metadata, and authenticated MCP calls (`tools/list`, `tools/call`) execute real tools against D1 with RBAC enforcement.

## Tasks
- [x] T1 (S1, S2): Install `@tanstack/ai` and `@tanstack/ai-mcp`, inspect installed package APIs (`@tanstack/ai-mcp/server` `createMCPServer` and `@better-auth/mcp` `requireMcpAuth`) — route: inline | risk: item 5 (workspace dependencies) | verified: `pnpm --filter @learnia/api add`
- [x] T2 (S1): Implement 12 shared `toolDefinition()` tools (`apps/api/src/modules/mcp/application/learnia-tools.ts`) delegating to existing `courses` and `learning` repositories/policies — route: inline | risk: item 2 (security/RBAC) | verified: `pnpm test` + `pnpm check-types`
- [x] T3 (S2): Mount `/api/mcp` behind `@better-auth/mcp` `requireMcpAuth` (`apps/api/src/modules/mcp/presentation/mcp.routes.ts` + `apps/api/src/index.ts`) — route: inline | risk: item 2 (security/OAuth 2.1) | verified: `pnpm test` + `pnpm --filter web build`
- [x] T4 (S3): Add integration tests (`presentation/mcp.routes.test.ts`) verifying RFC 9728 401 challenge, `tools/list` (12 tools), and `tools/call` authoring/learning/RBAC against real SQLite/D1 — route: inline | risk: item 6 (verification) | verified: `pnpm test` (28/28), `pnpm lint` (0 errors), `pnpm check-types` (6/6), `pnpm --filter web build` (OK)

## Log
- L1: "si, continua con mcp, expuesto detras de better auth mcp" -> merged PR #5 (`feat/ai-config` -> `develop`), branched `feat/mcp`, created ODD feature document before first source write.
- L2 (2026-12-02): Installed `@tanstack/ai@1.11.0` and `@tanstack/ai-mcp@1.3.3` in `@learnia/api`. Verified `requireMcpAuth` in `@better-auth/mcp@1.7.29` and `createMCPServer` in `@tanstack/ai-mcp/server`. Implemented T1-T4 and verified `pnpm test` (11 files, 28/28), `pnpm lint` (0 warnings, 0 errors), `pnpm check-types` (6/6), `pnpm --filter web build` (OK).
