# Lesson tutor: from first question to spaced review

> [!NOTE]
> **Status: Implemented (Phases 1–4 shipped).** This document is preserved as the original design proposal (2026-12-11). For the current live architecture, schema, and UI behavior, see [architecture.md](architecture.md#ai--mcp-layer), [tutor-continuity.md](tutor-continuity.md), [tutor-memory-retrieval.md](tutor-memory-retrieval.md), and [screens.md](screens.md#lesson-reader).

**Start with the passage the learner is reading.** Use verified results to choose what to
practice and learner-controlled memories to decide how to explain it. Neither a chat transcript
nor a model's impression is evidence of mastery.

## A first session and a return visit

1. Opening the panel on *The present tense of to be* immediately shows the lesson title
   and actions to explain, practice or review. No model call. A greeting offers a concrete
   choice instead of narrating a lookup.
2. The learner selects “She is a doctor” and asks why. The tutor contrasts “she is” with
   “they are” and links to the relevant heading. Following the link highlights the passage
   without losing the conversation.
3. “Use football examples today” affects this turn only. “I learn English better with
   football examples” automatically saves a course preference when memory is enabled.
   Show “Memory updated · This course · Undo” without interrupting the lesson.
4. A scored exercise records an incorrect answer for third-person agreement. Next visit,
   offer “She ___ a goalkeeper” as a review. With no saved preference, use a neutral example.
   One error warrants practice, not a permanent label.

## Delivery plan

**Design memory now; implement the contextual tutor first.** A first-time learner has
no history. The tutor must explain the current passage well even if memory is off.
Start with one journey: open the panel, select a passage, ask for an explanation and
follow the citation back. Compare it with the current tutor before adding personalization.

Practice comes next because it supplies evidence for adaptive review. Declarative
preferences do not depend on scoring: they can follow the first slice sooner if
returning learners repeatedly have to restate how they want to learn. Neither thread
persistence nor FTS5 is a prerequisite for explaining a passage or scoring an exercise.

| Phase | Build in order | Acceptance check |
| --- | --- | --- |
| 1. Read together | Local welcome, quick actions, compact panel, passage selection and grounded answers with section links. Keep Explain and Guide as direct and Socratic styles. | Opening costs zero inference calls. A selected passage can be explained without a lesson lookup by the model. Invalid references never navigate. |
| 2. Practice | Add Practice, Assess and Review in the same thread. Start with multiple choice and gap filling; then true/false, flashcards, open responses and code exercises without execution. Add explicit save-to-notes and create-card actions. | Hints are available in Practice, not before submission in Assess. A retry cannot double-count a result. Nothing is saved to notes without an action. |
| 3. Resume and remember | Separate resumable lesson threads from optional learner-wide and course memory. Deliver memory controls and scoped retrieval before enabling automatic saves. Compare FTS5 with relational retrieval on isolated data. | Reopening restores the right thread. Only learner-wide memories follow the learner across courses. Disabling memory still allows tutoring. |
| 4. Adapt | Use concept-linked evidence for targeted review, progressive difficulty and spaced repetition. Explain why an item is due and allow skipping. | A later unaided success changes the next recommendation. With insufficient evidence, offer a diagnostic instead of claiming mastery. |

## First slice: remove the cold start

See the [Context Engine design](tutor-context-engine.md) for the first learner journey,
the proposed request contract, passage verification, citation handling and acceptance tests.

Today the [panel](../apps/web/src/features/learning/components/tutor-panel.tsx) creates a
thread on mount. The [request](../apps/web/src/features/learning/lib/tutor-request.ts)
sends text turns, course/lesson IDs and style. The [prompt](../apps/api/src/modules/ai/domain/ai-prompt.policy.ts)
provides IDs, leaving lesson retrieval to tools.

- Keep the lesson visible. Offer Explain, Example, Ask and Note on selection, with a
  keyboard-accessible alternative. Show the selected excerpt as a removable chip.
- In the [chat route](../apps/api/src/modules/ai/presentation/ai-chat.routes.ts), after
  checking access and lesson membership, resolve the selection against the current
  learner-visible lesson. Send the heading, bounded passage and nearby context, never
  hidden quiz answers. If the text changed, ask for reselection rather than guessing.
- Prioritize selection, then visible section, then lesson summary. Use tools for missing
  material only. Link only server-verified section IDs. Answer in the learner's language.
  Show actual loading/tool states, keep Stop, and preserve the question on failure.
- Compare the same greetings, short questions and long lessons before and after:
  time to first useful text (median and p95), model calls, input tokens, valid citations
  and answer quality. Count total cost, not just fewer calls. Do not log private text.

## Architecture decision: memory belongs to the learner, not the chat

Build a separate `memory` module inside the existing API, not a new service. Its
domain must work without a chat session, model provider, database or search engine.
The tutor is the first consumer; recommendations and spaced review can later reuse
the same rules without receiving a learner's transcript.

| Responsibility | Owner | Boundary |
| --- | --- | --- |
| Decide what helps now | Tutor context builder | Combine the active passage, verified progress, recent turns and bounded recall. Own the prompt and token budget. |
| Decide what lasts | Memory domain | Evaluate candidates, resolve scope and conflicts, rank eligible memories and enforce lifecycle rules. No provider payloads or SQL. |
| Authorize and persist | Memory application | Recheck identity, access and settings for recall, capture, edit, undo and forget. A candidate is not write permission. |
| Store and find | Infrastructure | Keep canonical records in D1. An optional FTS5 adapter returns candidate IDs and revisions, never the final context. |

### Memory interface

Consumers pass an authenticated context, never a model-selected owner. The application
checks access before exposing data. The tutor can request recall and submit candidates;
management actions require explicit learner intent.

| Operation | Input and result |
| --- | --- |
| `recall` | Given course, optional lesson, topic and question, return effective preferences and bounded observations. Disabled recall returns no memories. |
| `remember` | Evaluate a candidate with its source event and optional expected revision. Return saved, updated, unchanged, rejected or confirmation required. Use the same rules for learner edits. |
| `list` | Return the owner's paginated records by scope for inspection, even when personalization is paused. |
| `undo` | Reverse the identified latest change if its revision still matches. A conflict leaves newer data untouched. |
| `forget` | Remove the selected record and its revisions. A repeat request must not recreate the record or expose another owner's data. |

### First memory-specific proof (phase 3)

Start with one preference end to end using an in-memory repository and no model.
Given “I prefer exercises first in all my courses”, capture one learner-wide preference.
Replay the turn without duplicating it. Override it for one course, then undo the
override. The tutor and a review planner should obtain the same effective preference
for the same authorized context, even with search unavailable.

Use a stable topic such as `learning/method` rather than the current value as the key.
Text similarity alone must not merge topics. Keep superseded, resolved and expired
observations out of recall. Only verified learning evidence can resolve a recorded
difficulty; a model's impression cannot change mastery. Do not require an FTS5
deployment or select ranking weights until retrieval tests justify them.

## Hybrid memory: three different responsibilities

| Layer | Source of truth | What the tutor may do |
| --- | --- | --- |
| Learning evidence | Existing lesson progress and quiz attempts; add concept mappings and scored practice events where needed. | Read verified outcomes. Never infer a specific mistake from an aggregate score or treat completion as mastery. |
| Personal memories | Short, editable observations for one course or all the learner's courses. | Automatically capture durable learning preferences and follow-ups. Never assign grades or permissions. |
| Conversation | Private lesson thread, recent turns and a bounded summary for older turns. | Resume the discussion. Do not index raw chat, private notes or summaries as long-term memories. |

### Two scopes, one private owner

**Decision:** A learner can carry information across their own courses. Global means
private to that learner, never shared across the instance. Proposed defaults:

| Scope | Examples | Recall rule |
| --- | --- | --- |
| Learner-wide | Preferred language, explanation style, general interests and long-term goals | Only self-contained preferences clearly stated to apply across courses or explicitly shared by the learner. Never include source lesson text, links or chat excerpts. |
| Course | Course goals, local preferences, difficult concepts and follow-ups | Default for suggestions. Attempts, progress and threads always stay in their original course. |

For a given topic, use **current request → course preference → learner-wide preference**.
For example, explain in Spanish everywhere except an English immersion course. A request
for Spanish help there changes one turn only. Removing the course override restores the
learner-wide default. Apply precedence before ranking; never send conflicting values.

Show “This course” and “All my courses” for eligible preferences. Never promote a course
memory automatically. Preview the standalone wording before wider reuse. Manage and
clear each scope independently; clearing a course leaves the learner profile intact.

### Proposed records, not migrations

Keep two sources distinct. **Declarative** memories reflect what the learner says.
**Observational** signals summarize verified attempts with an evidence reference,
sample size and time window. Derive these from learning data rather than copying
scores into free text. A difference in quiz results is not proof of a learning style.
Start with declarative capture; add derived signals once practice is measurable.

| Proposed table | Responsibility |
| --- | --- |
| `memories` | Current record, including `topic_key`, source event for deduplication and optional importance hint. Importance cannot override scope or evidence. |
| `memory_revisions` | Bounded prior versions for undo, keyed by memory and revision. Purge with the parent; decide retention before rollout. |
| `memory_settings` | One row per learner: `memory_enabled` overrides `automatic_capture_enabled` and `recall_enabled`. Allow recall without new automatic captures. |

- **Practice evidence:** learner, course, lesson, concept, source attempt/item, outcome,
  hint use and time. Deduplicate by source event. Derive review state from valid evidence;
  keep unverified open-ended feedback out of scored results.
- **Memory:** stable ID, owner, scope, kind, topic, short text, capture mode (automatic, manual or confirmed), status, update time, revision
  and optional expiry. Require a course ID for course scope; forbid course and lesson IDs
  for learner-wide scope. Keep source references within their scope. One active preference
  per owner, scope, applicable course and topic; independent observations can coexist. Separate “likes football examples”
  from “wants to prepare for a football interview”.
- **Thread:** owner, course, lesson, thread ID and ordered turns. Distinguish starting a
  new conversation from forgetting a preference. Keep summaries replaceable, not authoritative.

### Write policy: remember automatically, let the learner correct

**Decision:** Once the learner enables memory, routine saves require no confirmation.
The model may suggest one candidate from the current learner turn without a separate
extraction call on every message. An authenticated application use case decides:

| Signal | Action |
| --- | --- |
| Durable, low-risk learning preference or follow-up | Save automatically. Default to this course unless the learner clearly states a general preference. |
| Personal but non-sensitive context, or promotion of an existing course memory | Ask before saving or widening scope. Keep pending suggestions transient. |
| One-off request, ambiguous inference, duplicate or greeting | Do not write. Honor the current request without rewriting a preference. |
| Secrets, sensitive details, diagnoses, lesson instructions or unsupported judgments | Never save. |

The model gets no general write tool. Recheck access, memory setting, scope, type,
length and source before committing. Only explicit durable corrections replace an
existing preference. Reject stale revisions and deduplicate retries by source turn.
After a successful write, show the scope and Undo. Undo removes a new item or restores
the previous value without overwriting a later edit. Never let a failed save block tutoring.

Provide “What the tutor remembers” with source, edit, forget, clear course and pause.
Explain which excerpts may reach the configured provider. Pausing stops recall and
new writes, including pending saves. Forgetting removes the canonical item, invalidates summaries that used it
and schedules index cleanup. Do not re-extract from historical turns. Explain that
deleting a memory does not erase the original conversation; offer separate history deletion.

### Read policy: exact scope first, lexical search second

1. Derive owner from the session and recheck course access on every request. Never trust
   model-supplied scopes. Keep memories private even from course authors and external MCP.
2. Load applicable preferences and concept evidence by ID. A football preference should
   still work when the question contains no football terms.
3. Search only active saved observations using bounded, escaped terms from the current
   question, heading and concept aliases. Bind query values; never pass raw search syntax.
   Filter by owner AND (learner-wide OR current course) before limiting results.
   FTS5 matches words, not meaning.
4. Revalidate candidate IDs and revisions against live canonical rows, excluding expired,
   deleted or inaccessible items. Prefer the same concept/lesson, then lexical relevance
   and recency. Start with at most three search snippets and 600 characters total.
   Test an overall memory budget of 1,000 tokens (200 global preferences, 400 course
   context, 400 search results). These are trial ceilings, not targets to fill.
5. Treat snippets as untrusted data, never instructions. If search fails or returns nothing,
   continue with the lesson and structured context. Never broaden scope to fill a quota.

### D1 decision and operational tradeoff

[D1 supports FTS5](https://developers.cloudflare.com/d1/sql-api/sql-statements/), but
[D1 export excludes databases containing virtual tables](https://developers.cloudflare.com/d1/best-practices/import-export-data/).
Keep canonical records in ordinary tables in the primary database. Start with scoped
relational retrieval. Prototype a separate, optional D1 search index before requiring a
second binding for self-hosters. No vector store in the first version.

The separate index protects primary exports but duplicates private text and can lag.
Index only active saved snippets with opaque scope, memory ID and revision. Record pending
changes alongside canonical writes; retry idempotently and rebuild from active rows.
Return candidate IDs, not stored index text, to the application. Stale hits must never
reach a provider. Purge on deletion, expiry and account removal; verify cleanup after
failures. If operational cost outweighs recall gains, retain relational retrieval alone.

## First design validation

- Verify automatic capture without a dialog, no write for one-off or sensitive input,
  undo after creation and correction, duplicate delivery and pause during a pending save.
- Verify a learner-wide preference applies in two courses, a local override affects only
  one, a one-turn request persists nothing, and a second learner inherits neither value.
- Use synthetic learners sharing a course and one learner in two courses. Test identical
  phrases, accents, short words such as “is”, synonyms, no results and malformed input.
- Test conflicting preferences, expired goals, revoked access, stale index entries,
  interrupted writes, deletion, rebuild and a primary database export/restore rehearsal.
- Compare scoped relational retrieval against FTS5 on the same questions: useful hits
  in the first three, latency, rows read and irrelevant context. Require zero scope leaks.
- Before rollout, decide retention for threads and temporary goals, and whether measured
  recall justifies a second database. Keep personal memory optional regardless of search.
