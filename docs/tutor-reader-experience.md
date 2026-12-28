# Reading with the tutor

> [!NOTE]
> **Status: Implemented.** Originally drafted as the Phase 1 UX spec ([Context contract](tutor-context-engine.md) · [Delivery plan](lesson-tutor-plan.md)). For the current live UI specification across desktop and mobile, see [screens.md](screens.md#lesson-reader).

**Keep the lesson in charge.** A learner should be able to ask about one sentence,
understand the answer and continue at the same line. The panel is a workspace for
that question, not a second page competing with the lesson.

## Desktop: two ways in

Keep the existing dark surfaces, quiet borders and large reading type. Use the
existing focus accent for the selected passage and its matching source. Pair color
with a label or underline. No new global navigation, persistent floating assistant
or automatic opening on scroll.

### Opening from the lesson

```text
Course contents                                │ Tutor                          Close
                                               │ Present tense of “to be”
FUNDAMENTALS                                   │
Present tense of “to be”                       │ What would help right now?
                                               │
The three present forms                        │ [ Explain this section         ]
                                               │ [ Give me an example           ]
I am a student. She is a doctor.               │ [ Guide me with a question     ]
They are friends.                              │
                                               │ ─────────────────────────────────
                                               │ Section: The three present forms
                                               │ [ Ask about this section…      ]
                                               │ [ Guide ▾ ]              [ Send ]
```

The welcome is local, not an assistant message. Use the actual title. Show the
section only when known; otherwise offer lesson-level actions. Do not claim to know
what the learner has mastered. Keep the short accuracy notice in the empty state.
Remove the starter cards after the first send. Keep one compact style control:
Guide maps to Socratic, Direct to Q&A. A starter overrides style for one turn only.

### Opening from a passage

```text
The three present forms                        │ Tutor                          Close
                                               │
       [ Explain | Example | Ask | Note ]      │ You · “She is a doctor.”
I am a student. She is a doctor.               │ Why not “are”?
                ────────────────               │
They are friends.                              │ Tutor · Direct
                                               │ “She” takes “is”. Compare:
                                               │ “They are doctors.”
                                               │
                                               │ [ Passage used · The three… ↗ ]
                                               │ ─────────────────────────────────
                                               │ [ “She is a doctor.”       × ]
                                               │ [ Ask a follow-up…            ]
                                               │ [ Guide ▾ ]              [ Send ]
```

Show the contextual actions only after a deliberate selection inside the lesson
body. Place them above or below the text without covering it. Preserve native copy.
Offer the same actions through a keyboard-accessible control beside the heading.

| Action | Result | Model request |
| --- | --- | --- |
| Explain | Open the panel and send a short, visible explanation request in Direct style. | One initial turn |
| Example | Ask for a contrasting example tied to this passage, not a lesson recap. | One initial turn |
| Ask | Attach the selection and focus the empty composer. | Only on Send |
| Note | Open the existing note editor with a quote preview. Never replace a draft or send it to the tutor. | None |

If there is an unsent question, never auto-send or discard it. Offer to attach the
new passage instead. If a previous answer is streaming, preserve its original source
and wait for completion or Stop before another send. Keep the composer compact until
typing; make Stop easy to find without replacing the draft.

## Mobile: one task at a time

Use the existing modal presentation on narrow screens. Keep native text selection;
offer actions below the selected paragraph or through the section control. Capture
the range before moving focus. Do not open the keyboard for Explain or Example.

```text
Reader                   Tutor                     Reader · source
┌────────────────────┐   ┌────────────────────┐    ┌────────────────────┐
│ Present tense      │   │ ‹ Lesson     Tutor │    │ The three forms    │
│                    │   │ “She is a doctor.”│    │                    │
│ She is a doctor.   │ → │ Why not “are”?    │ →  │ She is a doctor.   │
│ ────────────────   │   │                    │    │ ────────────────   │
│ [Explain] [Ask]    │   │ “She” takes “is”… │    │ They are friends.  │
│ [Example] [Note]   │   │ [Passage used ↗]  │    │                    │
│                    │   │ [Follow-up…] [↑]  │    │ [Return to answer] │
└────────────────────┘   └────────────────────┘    └────────────────────┘
```

Close returns to the original reading position. Following a source deliberately
moves to that passage instead. Return to answer reopens the same turn, not the bottom
of the chat. Preserve draft, style and scroll position while on the same lesson.
Keep the composer visible above the on-screen keyboard; avoid nested page scrolling.
Do not promise persistence after a reload or navigation to another lesson in phase 1.

## Feedback and recovery

| State | Behavior |
| --- | --- |
| No selection | Show the verified section or lesson as the default. A removable excerpt takes precedence. |
| Ambiguous selection | Offer Use this section. Never silently change the subject of a question. |
| Waiting | Show only observed states: sending, fetching material if signaled, then streaming. No invented tool narration. |
| Reading an earlier answer | Keep scroll position; offer Jump to latest rather than forcing a scroll. |
| Stopped or failed | Keep question and focus available for retry. Mark partial responses and distinguish them from completed answers. |
| Content changed | Preserve the question, disable the stale link and offer reselection. |
| AI unavailable | Keep the configuration link. Reading, copying and notes still work. |

Restore focus to the triggering control on dismissal or the referenced passage on
navigation. Label icon buttons, support Escape, announce status transitions rather
than every streamed token, and respect reduced motion. Use localized labels; allow
long translated headings to wrap without hiding Close, Stop or Send.

## First walkthrough before implementation

Test the layouts with the original Spanish lesson and a long lesson containing
repeated headings. Ask someone to explain one sentence, ask a follow-up, find the
source and resume reading. Observe whether they can tell **what the tutor is using**
and **where they will return** without prompting.

- Verify desktop, narrow phone with keyboard open, keyboard-only use and enlarged text.
- Check that opening, selecting, copying, taking notes and dismissing never send a turn.
- Check one-click actions send only once, clearing a chip detaches the selection, and
  opening the desktop panel does not move the target paragraph out of view.
- Defer interactive assessments, generated flashcards and memory notifications until
  their respective phases. Show no placeholder controls for unavailable features.
