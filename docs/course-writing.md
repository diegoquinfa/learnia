# Background course writing

How the AI writes a whole course while the author does something else. Screens: [screens.md](screens.md).

## Context every prompt gets

- `course_briefs`: what the author told the AI about the course. It lives outside `courses` because those rows reach learners.
- `lessons.objective`: what the learner can do after the lesson.
- The API sends both, and `hasContent` per lesson, only to owners, editors and super admins.
- Prompts and parsers for lessons, reviews and quizzes live in [`course-writing.ts`](../packages/domain/src/course-writing.ts), shared by the lesson editor and the background writer. Only the writer reviews.

## Flow

1. `POST /api/courses/:courseId/writing` reserves each empty lesson with a row in `lesson_drafts` and starts one Workflow instance (`COURSE_WRITER`) per group of 8. The Workflow receives IDs, never an API key.
2. [`writeLessonDrafts`](../apps/api/src/modules/ai/application/write-lesson-drafts.ts) runs three steps per lesson, one AI request each: write it, review it and write its quiz from the reviewed text. Each step reads the key of whoever started it.
3. The author reviews the draft in the lesson editor, or publishes them from the course editor. `POST .../lessons/:lessonId/draft/accept` turns a draft into the lesson. It answers `409` if the lesson already has a text, unless `replace` is true, `404` if `runId` names a draft that is no longer there, and never replaces a quiz.

Learners never read `lesson_drafts`: no learner query touches it.

## Review

The reviewer looks for errors, contradictions, exercises with several valid answers, and anything the brief asks for that is missing. It answers with replacements, not with the lesson, so it cannot lose or cut text. One that does not match exactly one place is ignored. The author sees the corrected draft, without a list of changes.

## Rules

- **One run per lesson.** A row belongs to its `run_id`, and every write checks it. Starting twice, stopping, or discarding a draft leaves the older run without effect.
- **Failures stay small.** A step retries 3 times (30, 60 and 120 seconds). A rejected key or model (4xx except 408 and 429) is not retried. A failed lesson does not stop the others, one whose review fails stays as written, and one whose quiz fails is ready without it.
- **No run stays pending.** `GET .../writing` asks Workflows about rows without news for a minute, and closes those whose instance is over.
- **Optional.** Without the `COURSE_WRITER` binding, the API reports `available: false` and lessons are written one by one.

## Cloudflare plan

Learnia needs Workers Paid, with or without this feature. The Free plan allows 10 ms of CPU per invocation. Median CPU measured on Cloudflare on 2026-12-24, with a simulated AI provider:

| Invocation                               | CPU                |
| ---------------------------------------- | ------------------ |
| Sign in                                  | 103 ms             |
| Course page, course editor               | 55 ms, 76 ms       |
| `GET /api/courses/:courseId`             | 12 ms              |
| Workflow of 8 lessons with their quizzes | 1,594 ms (one run) |

Cloudflare tolerates occasional excess, so light use can look fine. With the limit set to 10 ms on a Paid account, the course editor answered 15 requests and then failed 135 of 150 with `exceededCpu`. Of 48 lessons written at once, 46 were ready and the 2 that were cut ended as failed.
