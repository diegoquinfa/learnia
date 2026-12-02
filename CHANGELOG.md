# Changelog

All notable changes to Learnia are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.1](https://github.com/diegoquinfa/learnia/compare/v0.1.0...v0.1.1) (2026-12-02)


### Features

* **ai:** add AES-GCM secret encryption and user/instance AI config API ([39bd80f](https://github.com/diegoquinfa/learnia/commit/39bd80f8b685ef5fbf842812fdc13e8d1b115c5d))
* **ai:** add AES-GCM secret encryption and user/instance AI config API ([1106d97](https://github.com/diegoquinfa/learnia/commit/1106d97c7865f6a215a7ade35a8dbfb11542327e))
* **ai:** add streaming /api/ai/chat with TanStack AI adapters and shared tools ([960fe77](https://github.com/diegoquinfa/learnia/commit/960fe77cf99c9d6dfb838b92819cdedf57bf9b50))
* **ai:** add streaming /api/ai/chat with TanStack AI adapters and shared tools ([5b5eaa0](https://github.com/diegoquinfa/learnia/commit/5b5eaa0cdfb782541d6a3579a9a4c9305a6892a2))
* **api:** add admin, course members and learning overview endpoints ([b545755](https://github.com/diegoquinfa/learnia/commit/b54575518f6157bbee8a6b19f3722afb44ace097))
* **api:** add quiz deletion, atomic course order, all-courses scope and keyless AI updates ([a094fdb](https://github.com/diegoquinfa/learnia/commit/a094fdb5d65a82eba485c72af9941749a92d2897))
* **api:** return past attempt results and support tutor styles ([58ba7d8](https://github.com/diegoquinfa/learnia/commit/58ba7d8f6cd601936e15bfe3db03511db295e47f))
* **auth:** add Better Auth backend slice, D1 schema, and OpenAPI docs ([e12379b](https://github.com/diegoquinfa/learnia/commit/e12379bbe06d63e6d99f8fd5de932905b53d55cd))
* **auth:** add Better Auth backend slice, D1 schema, and OpenAPI docs ([b514228](https://github.com/diegoquinfa/learnia/commit/b514228a8188f88e5799a325ed21a8b4aef8e6a9))
* **courses:** add Course, Module, Lesson, and Quiz CRUD with two-level RBAC ([32a6dbd](https://github.com/diegoquinfa/learnia/commit/32a6dbdb0f0b6974175613e114976f33845200c4))
* **courses:** add Course, Module, Lesson, and Quiz CRUD with two-level RBAC ([d038d3c](https://github.com/diegoquinfa/learnia/commit/d038d3c8c6f304b4a3612f3babb052f999ffc803))
* **db:** add course cover color and member/user error codes ([ab48aac](https://github.com/diegoquinfa/learnia/commit/ab48aac91f52f081ed95de2a6010eb921773ef1b))
* **db:** store graded quiz attempt results ([5dd06d2](https://github.com/diegoquinfa/learnia/commit/5dd06d24a4a0b8999c5970c72928fb3c068e71bc))
* **invites:** add unified instance and course invites module ([8a87479](https://github.com/diegoquinfa/learnia/commit/8a87479cada953e593f344dd31768b0aa40a28a8))
* **invites:** add unified instance and course invites module with tests ([7173c15](https://github.com/diegoquinfa/learnia/commit/7173c15e5cb44506807910ef27e3c95e581e87dc))
* **learning:** add per-user progress, quiz grading/attempts, and lesson notes ([aba21dc](https://github.com/diegoquinfa/learnia/commit/aba21dc31e88c3c742f5479b9374488c15a7fc44))
* **learning:** add per-user progress, quiz grading/attempts, and lesson notes ([bbd2762](https://github.com/diegoquinfa/learnia/commit/bbd276299acdd62b06a2649fbcc3b49aa8021dc9))
* **mcp:** expose 12 shared TanStack AI tools over /api/mcp behind Better Auth OAuth ([75cf0aa](https://github.com/diegoquinfa/learnia/commit/75cf0aa75a7366b0fed2600d872fa0e78416b6ed))
* **mcp:** expose 12 shared TanStack AI tools over /api/mcp behind Better Auth OAuth ([5cf12e6](https://github.com/diegoquinfa/learnia/commit/5cf12e6198fa8426150772b03d1007dc21906e95))
* **web:** add admin settings, users and global invites ([1be7642](https://github.com/diegoquinfa/learnia/commit/1be76429b2781db1e908ee57c6c616fab346f138))
* **web:** add design system, i18n, session guards, shell, setup and login ([79b38a3](https://github.com/diegoquinfa/learnia/commit/79b38a39228623429c4232dc4c2bcf9dd16ec253))
* **web:** add invite acceptance, OAuth consent and settings ([4947757](https://github.com/diegoquinfa/learnia/commit/494775722d327fe7ac6bd03bfbc1df2b41f0af77))
* **web:** add learning workspace, lesson reader, tutor and quizzes ([4f6c7ac](https://github.com/diegoquinfa/learnia/commit/4f6c7ac1bd926ad06bd7228b35436594c7111785))
* **web:** add open registration and follow API error status in SSR ([5381837](https://github.com/diegoquinfa/learnia/commit/538183729bf611d913694c8fc6eee9c262cefc12))
* **web:** add quiz deletion, cross-module reorder and all-courses list to Studio ([9483ca8](https://github.com/diegoquinfa/learnia/commit/9483ca8bf3fbed0bd2307651a2c12ed5fc9bdf53))
* **web:** add studio editor, members, invites and AI drafts ([c980385](https://github.com/diegoquinfa/learnia/commit/c98038509b814956f352b3278c9b186e112651bd))
* **web:** allow AI model changes without retyping the key ([be062cb](https://github.com/diegoquinfa/learnia/commit/be062cbffb99b5160126e6ee5eba4d9d93333f8f))
* **web:** complete v1 workspace UI (setup, admin, learning, studio) with backend gap fixes ([9c033da](https://github.com/diegoquinfa/learnia/commit/9c033da0361ced70a0111aeae2434993b685706c))
* **web:** show past attempt results and tutor style toggle ([e48a3fd](https://github.com/diegoquinfa/learnia/commit/e48a3fd7bb341e099030de499a486318c8104466))


### Bug Fixes

* **ai:** restrict in-app chat to read-only tools and authorize authors ([10f687c](https://github.com/diegoquinfa/learnia/commit/10f687caeb54e430864af282889e6eb1e7489627))
* **api:** return the documented envelope for validation errors ([0e23f82](https://github.com/diegoquinfa/learnia/commit/0e23f8272bf90139b2057eda12263e1da0bbde82))
* **db:** reference oauth resources by identifier ([5031549](https://github.com/diegoquinfa/learnia/commit/50315499665703da3cd9f48706141e8335f49992))
* **invites:** reserve uses atomically and refuse instance invites with a session ([2bfe487](https://github.com/diegoquinfa/learnia/commit/2bfe48745ae099cf045bcb25c70f712925a4e6d9))
* **mcp:** enable OAuth client registration for external clients ([914d17e](https://github.com/diegoquinfa/learnia/commit/914d17e72611f4e76bba26264641c43582dddc72))
* **mcp:** enforce HTTP validation rules in every MCP tool ([b8259b1](https://github.com/diegoquinfa/learnia/commit/b8259b19c5d7b0f546e7133816dfe9501e192362))
* **mcp:** serve OAuth discovery metadata at the root ([136e7b8](https://github.com/diegoquinfa/learnia/commit/136e7b8b4dc5bf1bf5a3faabf4102a3a6bbed84b))
* **web:** add page titles, 404 landmark and single-request quiz actions ([dee90cb](https://github.com/diegoquinfa/learnia/commit/dee90cb13ae144475c7ccc215a5eac9940929edc))
* **web:** keep focus on submit, block double submits and contain wide tables ([8fda72e](https://github.com/diegoquinfa/learnia/commit/8fda72e20d3efb2a5ae64b1719c910ccaf7334b2))
* **web:** keep keyboard focus and stable skeletons in admin and studio ([6b025ca](https://github.com/diegoquinfa/learnia/commit/6b025ca4e469c468817351525932ac3d0f0fdeec))
* **web:** keep the tooltip uncontrolled when disabled ([4cf9383](https://github.com/diegoquinfa/learnia/commit/4cf93839e0bb0bf394e197eb0d230dcf5c49ec4c))
* **web:** unify invite rules and cache invalidation seam ([6354596](https://github.com/diegoquinfa/learnia/commit/6354596a6080c8427fcb613e38dbbade5f4f090b))


### Code Refactoring

* **web:** consolidate ai provider metadata and chat transport ([87b7984](https://github.com/diegoquinfa/learnia/commit/87b7984b23bc4e5757dcd60369b8932ae3ccfa02))
* **web:** deepen shared seams and standardize feature layout ([ade0a23](https://github.com/diegoquinfa/learnia/commit/ade0a23df9bbcbb1cae09429e5ae85f7ce91f763))
* **web:** organize admin, auth, and settings with api/components/lib and route pages ([1a92405](https://github.com/diegoquinfa/learnia/commit/1a92405ba70f71f429416b389e39770550a446b9))
* **web:** organize learning with api/components/lib and route pages ([8137d2a](https://github.com/diegoquinfa/learnia/commit/8137d2af0ace9a1215c6b3186f0609deda0b01bb))
* **web:** organize studio and learning by domain sub-slices ([ef7d23f](https://github.com/diegoquinfa/learnia/commit/ef7d23f1bd9bb4824eb35ad5abe152b49b640874))
* **web:** organize studio with api/components/hooks/lib and targeted invalidation ([3f1f860](https://github.com/diegoquinfa/learnia/commit/3f1f86008ba1095f99b1968f4c7e5cb327ba6b16))
* **web:** unify confirm dialog and copy field seams ([392a1f5](https://github.com/diegoquinfa/learnia/commit/392a1f50157f9cf03fa92de567b1209000a03d0f))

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
