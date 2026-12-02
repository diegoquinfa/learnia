# Changelog

All notable changes to Learnia are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-12-02

### Added

- **Authentication & RBAC:** Better Auth backend on Cloudflare D1 with first-run `super_admin` setup, `/api/me` capabilities, open or invite-only registration, and two-level RBAC (instance role + course role).
- **Unified Invitations:** Instance and course invite lifecycle with atomic use reservation, expiration, revocation, and acceptance flow.
- **Course Authoring & Studio:** Course, module, lesson, and quiz CRUD with atomic outline reordering, quiz deletion, member management, and in-app read-only AI drafting.
- **Learning Workspace:** Course overview, lesson reader, personal lesson notes, graded quiz attempts with stored history, and in-app Socratic/Q&A AI tutor.
- **AI Configuration & Encryption:** Per-user BYOK and instance-level AI provider configuration encrypted at rest with AES-GCM, supporting model updates without retyping stored keys.
- **External MCP Server:** 12 shared TanStack AI tools exposed over `/api/mcp` behind Better Auth OAuth 2.1 with PKCE dynamic client registration, consent screen, and `/.well-known/*` discovery routes.
- **Internationalization & OpenAPI:** Paraglide JS (`en`/`es`) typed message and error catalogs, plus OpenAPI + Scalar API reference.
- **Release Automation & CI:** GitHub Actions CI (`test`, `check-types`, `lint`, `build`) and `release-please` automated SemVer releases.

### Changed

- **Frontend Architecture:** Standardized `apps/web/src/features/` into `api/` (`*.keys.ts`, `*.queries.ts`, colocated tests), `components/`, `lib/`, and `hooks/`, moved route pages directly into `apps/web/src/routes/`, and promoted shared UI (`ConfirmDialog`, `CopyField`), invite, and AI seams into `apps/web/src/shared/`.

### Fixed

- **Cache & UI Seams:** Fixed course invite cache invalidation, replaced unscoped Studio query invalidation with targeted key prefixes, guarded clipboard access on non-secure contexts, and hardened keyboard focus, double-submit protection, and HTTP/MCP validation envelopes.
