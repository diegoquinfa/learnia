# Organic Driven Development (ODD) — Contributor Workflow

Standard workflow for agents and contributors working on Learnia, even without external harness tools installed.

## Protocol (In Order)

1. **Authorize:** Confirm the request asks for a change. Investigation, review, explanation, and design requests stay read-only until implementation is requested.
2. **Explore:** Inspect relevant code and docs proportionately before proposing or editing. Verify technical claims against code or primary docs.
3. **Resolve uncertainty:** Ask one focused question only when a real product or scope decision is open, then stop and wait.
4. **Classify task size:**
   - **Small:** outcome and target files are clear, risk is contained (no high-risk item below), and another contributor could resume purely from the request and `git diff`. Execute inline with no tracking file.
   - **Large:** the diff-resume test fails (multi-session work, separate deliverables, or long requirements). Track in `odd/tasks/<feature-name>.md` before the first source write.
5. **Implement in vertical slices:**
   - Follow the value-first testing policy in `CODING_STANDARDS.md` (RED → GREEN → refactor for deterministic behavior changes).
   - Keep work-unit commits around ~400 authored changed lines (planning heuristic, not a hard cap) with behavior, tests, and docs together using Conventional Commits.
   - Give any high-risk unit its own commit so it can be reviewed and verified in isolation.
6. **Close with evidence:** Report the observed outcome, exact verification commands run (including any skipped or failed checks), and a closing risk line: `Risk: none` or `Risk: item N (reason)`.

## High-Risk Checklist

Name the item in your closing `Risk:` line whenever a change touches:

1. **Data / irreversible effects:** DB migrations, destructive schema changes, persisted format changes.
2. **Security:** auth, RBAC permissions, invites, credentials, API key encryption (`ENCRYPTION_SECRET`), route guards.
3. **Shared contracts:** breaking changes to public HTTP/OpenAPI endpoints, MCP tools, `@learnia/domain` exports, or config formats.
4. **Concurrency:** locks, race conditions, async ordering, queue consumers.
5. **Delivery / environment:** Wrangler/Cloudflare config, CI, deploy scripts, workspace dependencies.
6. **Untested regression surface:** executable changes with no test capable of catching a regression.

High-risk changes require explicit verification of the affected boundary (re-running targeted integration/E2E checks and reviewing the diff carefully).

## Feature Document Format (`odd/tasks/<feature-name>.md`)

Used only for **Large** tasks. Keep sections in this fixed order:

```markdown
# <Feature Name>
Objective: <one sentence> | Branch: <branch> | Runner: <test command>

## Specs
- S1: "<verbatim user requirement, strings, or examples>"
- S2: ...

## Tasks
- [ ] T1 (S1): <coherent vertical slice> — commit: <hash or pending>
- [ ] T2 (S2): ...

## Log
- L1: "<verbatim original user request>"
- L2 (YYYY-MM-DD): <accepted correction, decision, or verification evidence>
```

Check off a task only after its code and verification checks have been observed passing.
