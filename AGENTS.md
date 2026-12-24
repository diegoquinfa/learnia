# Learnia Agent Guide

## Always-On Rules

- **Minimal scope:** load the `ponytail` skill before coding, refactoring, reviewing, or adding dependencies.
- **Authorize mutations:** keep investigation, review, and design read-only until implementation is requested.
- **Evidence-first close:** end every change with observed verification output and a `Risk:` line (`Risk: none` or `Risk: item N (reason)`).

## Context Pointers

- **Code, tests, i18n, or commits:** read `CODING_STANDARDS.md` — Worker bindings, vertical slicing, errors/i18n, value-first testing, and commit format.
- **UI, styling, or screen layout:** read `DESIGN.md` — tokens, type scale, layout patterns; then `docs/screens.md` — what each screen holds.
- **Architecture, RBAC, D1 schema, or AI/MCP:** read `docs/architecture.md` — system design and domain contracts.
- **Large or high-risk tasks:** read `docs/odd-workflow.md` — ODD protocol, risk checklist, and task tracking.

<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->
