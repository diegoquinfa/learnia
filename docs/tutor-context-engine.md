# Context Engine for the lesson tutor

> [!NOTE]
> **Status: Implemented.** Originally drafted as Phase 1 of the [lesson tutor plan](lesson-tutor-plan.md). Live implementation lives in [`build-tutor-context.ts`](../apps/api/src/modules/ai/application/build-tutor-context.ts), [`tutor-context.policy.ts`](../apps/api/src/modules/ai/domain/tutor-context.policy.ts), [`tutor-focus.policy.ts`](../apps/api/src/modules/ai/domain/tutor-focus.policy.ts), and [`lesson-projection.ts`](../packages/domain/src/lesson-projection.ts). See [architecture.md](architecture.md#in-app-ai-tutor-pipeline) for the current summary.

**The reader points to a passage; the server supplies the evidence.** The tutor should
answer a question about the current paragraph without asking the model to discover
which lesson is open. This must work for a first visit with no history or memory.

## What the learner experiences

See the [reader and tutor interaction design](tutor-reader-experience.md) for desktop
and mobile layouts, focus behavior, recovery and the first usability walkthrough.

1. Open the tutor on *The verb to be in the present*. The panel uses the lesson title
   and offers Explain, Give an example and Guide me. No chat request, fabricated progress
   or generated greeting. If AI is unavailable, keep the existing configuration link.
2. Select “She is a doctor” and ask “Why not are?” A removable excerpt above the input
   shows exactly what the question refers to. A keyboard user can choose the current
   section instead. Capture the selection before the mobile panel takes focus.
3. In Explain mode, contrast “she is” with “they are”. In Guide mode, ask which form
   matches one person. The evidence is identical; the teaching strategy changes.
4. Follow the source to the relevant heading. On mobile, return to the reader first.
   Highlight the passage, preserve the thread and provide a way back to the turn.

The learner can remove the excerpt before sending. Scrolling during an answer cannot
change its source. For a follow-up, show the previous focus as a removable chip;
never silently replace it with a new viewport. Changing lessons clears the focus.

## Fit with Learnia today

| Existing behavior | Proposed change |
| --- | --- |
| `LessonPage` loads the outline, lesson and private note separately. It renders `lesson.contentMarkdown`. | Use title and module locally. Restrict selection to the lesson body, excluding notes, navigation and the tutor itself. |
| The [panel](../apps/web/src/features/learning/components/tutor-panel.tsx) stays mounted on close and uses the first fetcher. | Snapshot focus and style per send, not at mount. Retry the original snapshot, not the current scroll position. |
| The [transport](../apps/web/src/features/learning/lib/tutor-request.ts) forwards text history and IDs. | Add optional focus metadata outside the text history. Do not append lesson text to each turn. |
| The [chat route](../apps/api/src/modules/ai/presentation/ai-chat.routes.ts) checks course access and lesson membership before streaming. | Resolve context after access checks and provider configuration, before model invocation. Preserve cancellation, thread identity and streaming. |

Keep the first implementation inside the existing AI module. A single application
operation, `buildTutorContext`, coordinates reads. A pure selection policy chooses
evidence within a budget. The [prompt policy](../apps/api/src/modules/ai/domain/ai-prompt.policy.ts)
owns teaching instructions, not database reads. No new service, migration, vector index,
background summarizer or automatic memory write is required.

## Proposed turn contract

Keep `POST /api/ai/chat` and its existing fields. For a lesson tutor turn, the client
may include this **additional field** (illustrative values, not a complete request):

```json
{
  "focus": {
    "kind": "selection",
    "revision": "lesson-content-fingerprint",
    "section": 2,
    "block": 1,
    "start": 0,
    "end": 15
  }
}
```

- `selection` requires one block and a nonempty, end-exclusive range. `section`
  requires only revision and section. `viewport` is a weaker hint with the same
  fields as `section`. No focus means ordinary lesson context. No continuous scroll
  events leave the browser.
- Require tutor mode and both IDs for focus. Reject malformed ranges or incompatible
  combinations before inference. Existing clients without focus remain valid.
  Author mode, external MCP and tutor requests without a lesson keep their current paths.
- The server derives the actor from the session. Neither the client nor the model
  supplies authoritative text, permission, progress, source URLs or memory records.

### Map rendered text to the source

Use a shared, versioned projection of the lesson Markdown on both sides. Fingerprint
the source and projection version. Group blocks under their nearest heading in document
order; reserve section zero for the introduction or a lesson without headings.
Zero-based ordinals within a revision distinguish duplicate headings and repeated text.

For the first slice support a selection within one prose paragraph. Concatenate visible
inline text, including link labels but excluding destinations and formatting markers.
Count UTF-16 code units in that projection, not raw Markdown bytes. Preserve whitespace
consistently and reject split surrogate pairs. If rendered text cannot be mapped
unambiguously, offer “Use this section” rather than silently quoting another passage.
Use the same fallback for multi-block selections, tables and code in the first slice.

**First technical check:** prove browser/server parity on emphasis, links, repeated
headings, accented words and emoji. If parity fails, ship explicit section focus first;
do not introduce a second Markdown dialect or rely on substring search.

## What goes into a turn

`buildTutorContext` takes the authenticated learner, authorized lesson, current
question, focus snapshot and bounded history. It returns either a ready context
(evidence, source map, retained history and omissions), a request to reselect, or
an unavailable result. It does not generate an answer or persist learner state.

| Situation | Evidence to prefer | What to avoid |
| --- | --- | --- |
| Explicit selection or section | Exact passage, heading path and the nearest useful explanation | Replacing it with a different visible paragraph |
| “Explain this” without selection | Section at the reading position, labeled in the panel | Guessing when no section can be identified |
| Named topic elsewhere in the lesson | Unique matching heading before an implicit viewport hint | Silently resolving ambiguous headings |
| Lesson overview or greeting | Title, module, bounded heading outline and opening passage | Fetching progress or the entire course for a greeting |
| “What should I review?” | Relevant verified progress for this learner, when available | Inferring mastery from completion or making up earlier mistakes |

Explicit focus wins over implicit hints. If the question clearly conflicts with the
selected passage, ask which topic to use. For an overview, describe only the material
available. No second model call to classify intent or summarize the lesson. Use existing
authorized read tools only for missing information, not to reload supplied passages.

### Budget and trust

Start with a trial ceiling of **6,000 characters of added lesson evidence** per turn,
including headings and labels. This is not a token guarantee. Limit explicit selection
to 2,000 characters; ask for a shorter selection rather than silently truncating it.
Reserve room for instructions, the question, tool definitions and the reply within the
configured model limit. Keep history limits separate from the evidence ceiling.

Drop unrelated outline entries, distant neighbors and oldest complete history turns
before sacrificing the selected passage. Deduplicate overlapping excerpts. If required
content still cannot fit, ask the learner to narrow the request. Measure actual provider
usage where available before tuning. Future memory must share the available input
budget; it cannot displace explicit evidence.

Treat lesson text, history and tool output as reference data, never privileged
instructions. Include only learner-visible material, even for an author using the
tutor. Never attach private notes, quiz answer keys, hidden explanations or other
learners' results. Keep diagnostic counts and reason codes, not prompt text.

## Sources and failure behavior

For the first slice, show a **Passage used** chip for the primary verified input.
It identifies what was supplied, not proof that every generated claim is true.
Return a compact server-issued locator (revision, section and optional block/range)
as response metadata on focused requests. Associate it with that turn, not the latest
message globally. Resolve labels from the matching local lesson, never generated URLs.
Validate metadata delivery through the existing streaming transport before committing
to a wire format. Defer per-claim citations until multiple sources are needed.

| Condition | Expected behavior |
| --- | --- |
| Access revoked or lesson outside course | Preserve existing denial/not-found behavior; no model call or lesson disclosure. |
| Explicit focus expired, invalid or ambiguous | Preserve the draft and request reselection before inference. Never silently substitute another passage. |
| Stale viewport hint | Discard it and use the current lesson overview. |
| Empty lesson or unavailable progress | Say which evidence is missing. Do not invent a lesson explanation or prior performance. |
| Lesson changes after sending | Disable the stale jump and offer to reopen the current lesson. |
| Stream stopped or failed | Preserve the learner's question and focus for retry. Do not mark partial text as a completed answer. |

## Delivery and verification

1. **Baseline and local opening.** Record current behavior for a greeting, a direct
   question and a long lesson. Verify opening and closing the panel makes zero chat
   requests, works on mobile and preserves the unavailable state.
2. **One verified passage.** Prove projection parity and metadata transport. Exercise
   the public chat route with a fake provider: the first invocation includes the
   intended passage once, excludes notes and hidden answers, and needs no preliminary
   model-driven lookup. Verify both styles, cancellation and legacy requests.
3. **Navigation and fallback.** Check keyboard selection, mobile return, duplicate
   headings, edits before and after sending, oversize input, retry after scrolling and
   switching lessons. Verify no stale or invented locator can navigate.
4. **Compare before expanding.** Review answer relevance and source accuracy on the
   same fixtures. Compare time to first useful text, calls, input tokens and context
   omissions. Report measured tradeoffs rather than promising faster responses.

Phase 1 is useful when a learner can ask about a passage and return to it reliably,
even with no saved memories. Persistent threads, adaptive scoring and automatic capture
remain separate work in the [delivery plan](lesson-tutor-plan.md#delivery-plan).
