# Course & Program Packages — Design & Implementation Plan

Status: **Approved design. Work Units 1 and 2 are implemented; progress in `odd/tasks/course-packages.md`**  
Scope: Portable export and import of **courses** (`learnia.course`) and **programs** (`learnia.program`) in Learnia, designed for self-hosters on Cloudflare Workers + D1 with zero new bindings.

---

## 1. Goals & Non-Goals

### Goals

- Let an author export a course or an entire program as a single portable UTF-8 JSON file (`*.learnia.json`).
- Let any self-hoster preview and install pre-made courses or programs in a few clicks without SQL, D1 access, or an AI key.
- Enforce strict trust boundaries: allowlist-only content, zero PII or learner-state leakage, atomic D1 writes, and safe Markdown rendering.
- Preserve forward compatibility (`schemaVersion: 1` + optional stable `key`s) so v1 packages can later support safe in-place updates.

### Non-Goals (MVP)

- Live subscriptions, automatic upstream sync, or destructive overwrite/merge.
- Binary assets, ZIP archives, or R2/KV bindings.
- Public marketplace accounts or cross-instance learner-state sync.

---

## 2. Portable Format (`*.learnia.json`, `schemaVersion: 1`)

Single UTF-8 JSON document (`application/json`). Array order encodes `position` (`0..N-1` on install); no `position` fields appear in the file.

### Course Package (`format: "learnia.course"`)

```json
{
  "format": "learnia.course",
  "schemaVersion": 1,
  "metadata": {
    "packageId": "optional-opaque-lineage-id",
    "release": "1.0.0",
    "credit": "Author or organization",
    "license": "CC-BY-4.0",
    "language": "en",
    "homepage": "https://example.com/course"
  },
  "course": {
    "title": "Course title",
    "description": "Course description",
    "coverColor": "ink",
    "brief": "Optional editor-only AI course brief",
    "modules": [
      {
        "key": "optional-stable-key",
        "title": "Module 1",
        "lessons": [
          {
            "key": "optional-stable-key",
            "title": "Lesson 1",
            "objective": "Optional editor-only learning objective",
            "contentMarkdown": "# Lesson content",
            "quiz": {
              "title": "Check your understanding",
              "questions": [
                {
                  "prompt": "Question text",
                  "options": ["Option A", "Option B"],
                  "correctIndex": 0,
                  "explanation": "Why Option A is correct"
                }
              ]
            }
          }
        ]
      }
    ]
  }
}
```

### Program Package (`format: "learnia.program"`)

Uses the exact same envelope (`schemaVersion: 1` and optional `metadata`), replacing `course` with `program`:

```json
{
  "format": "learnia.program",
  "schemaVersion": 1,
  "metadata": { "credit": "...", "license": "CC-BY-4.0", "release": "1.0.0" },
  "program": {
    "title": "English Track",
    "description": "Ordered sequence of courses",
    "courses": [
      {
        "key": "optional-course-key",
        "title": "English A1",
        "description": "...",
        "coverColor": "ocean",
        "brief": "...",
        "modules": []
      }
    ]
  }
}
```

### Format Rules

- **Allowlist-only:** Only saved authored content (`programs`, `courses`, `modules`, `lessons`, `quizzes`, `quiz_questions`, and opt-in `course_briefs` / `lessons.objective`). Never export DB IDs, timestamps, users, memberships, invites, `lesson_drafts`, progress, notes, attempts, flashcards, practice evidence, tutor memories/threads, analytics, or AI keys.
- **Metadata:** Optional plain strings (≤ 200 chars each); `homepage` validated as an external `https://` URL. `exportedAt` is optional and excluded from digests.
- **Stable keys (`key`):** Optional (`^[A-Za-z0-9_-]{1,64}$`), unique per kind within a course (including lessons across modules) and unique across courses within a program. On export, preserve existing `source_key` or derive a domain-separated opaque SHA-256 hash of `(kind, localUUID)` so raw internal DB UUIDs are never emitted. Same derivation for native `packageId`.
- **AI notes (`course.brief`, `lesson.objective`):** Optional in schema. On export, **"Include AI brief and lesson objectives"** is **always unchecked by default** (even for outline-only courses, where an inline hint explains the benefit for `CourseWriter` without auto-enabling disclosure consent). Imported notes remain editor-only and trigger zero AI calls.
- **Strict validation:** Defined once in `packages/domain` (also unifying the duplicated quiz-question schema between `course.schemas.ts` and `course-writing.ts`). Unknown fields inside `course`/`program` are rejected with bounded error paths and no input excerpts. Unsupported `schemaVersion` returns a localized error naming supported versions.

---

## 3. Authorization & Trust Boundaries

| Operation         | Required Authority                                                                                                                | Notes                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Export course     | Direct course `owner` or `super_admin`                                                                                            | Explicit export policy in `modules/courses/domain`; not `editor` or `student` |
| Export program    | Program manager (`createdByUserId` or `super_admin`) **and** direct `owner` (or `super_admin`) of **every** course in the program | Fails with `403` and no partial file if any child course is unauthorized      |
| Preview / Install | `assertCanCreateCourse` (`creator` or `super_admin`)                                                                              | Enforced before body parsing                                                  |

- **Export safeguards:** Warn prominently that **quiz answers and explanations are included**, list excluded drafts (`N drafts not included`) and empty lessons, refuse to export corrupt multi-quiz lessons, and validate the assembled output through the importer schema before sending.
- **Program isolation on install:** Installing a `learnia.program` creates a fresh program with **zero members** (`program_members` empty), creates all embedded courses in order with `program_id` + `position`, and assigns the importer as direct `owner` of every course. Installing a `learnia.course` always sets `program_id = null` (never silently attaches to an existing program).
- **Attribution:** When `metadata.credit` or `metadata.license` is supplied, persist it and display a quiet attribution line to both editors and learners from day 1 (never claim verified authorship).

---

## 4. Persistence, Digests & Atomic Install (Migration `0015`)

Single additive migration `packages/db/migrations/0015_course_packages.sql`:

```sql
ALTER TABLE courses ADD COLUMN source_key TEXT;
ALTER TABLE modules ADD COLUMN source_key TEXT;
ALTER TABLE lessons ADD COLUMN source_key TEXT;

CREATE TABLE course_installations (
  course_id TEXT PRIMARY KEY REFERENCES courses(id) ON DELETE CASCADE,
  installer_user_id TEXT NOT NULL,
  install_id TEXT NOT NULL,
  preview_digest TEXT NOT NULL,
  allow_duplicate INTEGER NOT NULL DEFAULT 0,
  content_digest TEXT NOT NULL,
  package_id TEXT,
  schema_version INTEGER NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  installed_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX course_installations_install_idx
  ON course_installations(installer_user_id, install_id);
CREATE UNIQUE INDEX course_installations_default_dup_idx
  ON course_installations(installer_user_id, content_digest)
  WHERE allow_duplicate = 0;
CREATE INDEX course_installations_digest_idx
  ON course_installations(installer_user_id, content_digest);

CREATE TABLE program_installations (
  program_id TEXT PRIMARY KEY REFERENCES programs(id) ON DELETE CASCADE,
  installer_user_id TEXT NOT NULL,
  install_id TEXT NOT NULL,
  preview_digest TEXT NOT NULL,
  allow_duplicate INTEGER NOT NULL DEFAULT 0,
  content_digest TEXT NOT NULL,
  package_id TEXT,
  schema_version INTEGER NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  installed_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX program_installations_install_idx
  ON program_installations(installer_user_id, install_id);
CREATE UNIQUE INDEX program_installations_default_dup_idx
  ON program_installations(installer_user_id, content_digest)
  WHERE allow_duplicate = 0;
CREATE INDEX program_installations_digest_idx
  ON program_installations(installer_user_id, content_digest);
```

### Canonical Digests

Canonical serialization: sorted object keys, compact UTF-8 JSON, array order preserved, no Markdown normalization.

- **`contentDigest`:** SHA-256 of normalized `course` or `program` content (including opted-in AI notes and quizzes, excluding `metadata`, `key`, and `packageId`).
- **`previewDigest`:** SHA-256 of the complete normalized package (content + keys + metadata).

### Atomic Single-Batch Write

- Generate fresh local UUIDs for every row.
- Insert program (if `learnia.program`), courses, direct `owner` memberships, `course_briefs` (if included), installation receipt (`course_installations` or `program_installations`), modules, lessons, quizzes, and quiz questions in **one transactional `db.batch()`**.
- Chunk multi-row inserts by column count to stay strictly ≤ 100 bound parameters per statement.
- No multi-batch catch-and-delete fallback: anything over the limits of section 6 is rejected with `413` / `422` before writing.

---

## 5. HTTP API (`apps/api/src/modules/course-packages/`)

All routes are OpenAPI-documented, enforce auth before parsing, and use `@learnia/i18n` error codes:

1. `POST /api/courses/{courseId}/export` — body `{ includeAiNotes?: boolean, metadata?: { credit?, license?, release?, homepage? } }`. Returns `.learnia.json` attachment with `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.
2. `POST /api/programs/{programId}/export` — same body and headers; exports `format: "learnia.program"`.
3. `POST /api/course-packages/preview` — raw JSON package body (`learnia.course` or `learnia.program`). Returns normalized summary (counts, empty lessons, AI notes presence; the web preview finds external hosts and link warnings in the file itself), `contentDigest`, `previewDigest`, and actor-scoped accessible duplicate info. Writes nothing.
4. `POST /api/course-packages/install` — raw JSON package body + required headers `Learnia-Preview-Digest` and `Learnia-Install-Id` (client-generated per confirmed action, reused across retries) + optional `?allowDuplicate=true`.
   - `201 { kind: "course", courseId }` or `201 { kind: "program", programId, courseIds }`.
   - `200 { ..., existing: true }` on replayed/raced `install_id` **only when** `preview_digest` and `allow_duplicate` match the stored receipt **and** the actor still has access to that course/program.
   - `409` (generic) if a replayed `install_id` mismatches `preview_digest`/`allow_duplicate` OR references a resource the actor can no longer access (never `201`, never leaks inaccessible IDs).
   - `409 COURSE_PACKAGE_CHANGED` if recomputed `previewDigest` mismatches `Learnia-Preview-Digest`.
   - `409 COURSE_PACKAGE_DUPLICATE` (with accessible ID) if the actor already has an accessible default installation with the same `contentDigest` and `allowDuplicate` is not set (enforced atomically by the partial unique index).
   - `413` (streamed byte cap before `JSON.parse`), `415` (non-JSON), `422` (validation errors with bounded paths, no input excerpts).

---

## 6. Markdown Safety & Limits

### Markdown Safety & Learner Privacy

- Allow explicit `https://` links, same-page fragments, and `https://` images.
- Reject unsafe schemes (`javascript:`, `vbscript:`, `data:`) and executable HTML (`<script>`, `<iframe>`, event handlers). Warn (do not block) on relative `/`-rooted links at export and import.
- **Dedicated MVP work unit — shared Markdown renderer (`apps/web/src/shared/ui/markdown.tsx`):** Audit raw-HTML stripping in reader and editor, and render external `https://` images behind a **host-labelled click-to-load placeholder** so learners' browsers never silently ping third-party hosts without consent. Preview never loads media and lists all external hosts.
- **CPU split:** Linear URL/HTML scan server-side, which ignores fenced code and code spans (a Markdown parser takes about 1 ms per KB and overflows the stack on nested quotes); rich Markdown host/portability warnings client-side in Preview.

### Limits

Learnia needs Workers Paid (see [course-writing.md](./course-writing.md#cloudflare-plan)), so the 10 ms of the Free plan do not apply. Locked in `PACKAGE_LIMITS` (`packages/domain`), for the whole file and for both formats:

- **512 KiB** of UTF-8 JSON.
- **800 rows**: courses, modules, lessons, quizzes and questions together.

Measured on 2026-12-27 in local `workerd` (i5-12500H), from reading the body to building the D1 batch, without auth. `Cold` is the first request of a new isolate:

| Package                                | Warm  | Cold  |
| -------------------------------------- | ----- | ----- |
| 162 KB, 40 lessons, 200 questions      | 8 ms  | 39 ms |
| 509 KB, 100 lessons, 500 questions     | 17 ms | 48 ms |
| 506 KB of code samples with `<script>` | 14 ms | 41 ms |
| 12,000 invalid modules                 | 21 ms | 38 ms |

A 424 KB package with 711 rows was written to local D1 in one batch of 52 statements, in 42 ms.

- There is no limit per module, lesson or quiz beyond the 50 questions that the editor already allows.
- Export goes through the same limits, so every exported file is importable.
- A program holds at most 50 courses, the limit of its editor.
- No new KV/rate-limit binding in MVP (gated by `canCreateCourses` + streamed byte cap; document optional Cloudflare WAF rule).

---

## 7. Phased Roadmap & Work Units

### Phase 1 — MVP (`learnia.course` + `learnia.program` file packages)

1. **Work Unit 1 — Domain contract & benchmark:** Unify quiz-question schema in `packages/domain`; add `coursePackageV1Schema` & `programPackageV1Schema`, canonical digest, export builder, install planner, and benchmark CPU/D1 batch limits on representative + adversarial fixtures.
2. **Work Unit 2 — Persistence & API:** Migration `0015_course_packages.sql`; export policy for courses and programs; `apps/api/src/modules/course-packages/` (`export` for course & program, `preview`, `install`); `@learnia/i18n` error codes; full HTTP/race/rollback tests.
3. **Work Unit 3 — Shared Markdown privacy & safety:** Audit raw-HTML stripping in reader/editor and implement host-labelled click-to-load external images in `apps/web/src/shared/ui/markdown.tsx` with network-interception verification.
4. **Work Unit 4 — Web UI, starter fixtures & docs:** Export dialogs in `/courses/:id/edit` and `/programs/:id/edit`; `/courses/import` screen (Poster + Path preview for courses and programs, linked from `/courses` including empty state); quiet attribution display; 1–2 licensed CI-validated starter `.learnia.json` files with published SHA-256 digests; update `docs/architecture.md` and `docs/screens.md`.

### Phase 2 — Frictionless Self-Hoster Sharing

- Browser-side Import from URL + `/courses/import?url=` deep link (prefills only, never auto-fetches or auto-installs; Worker never fetches arbitrary URLs).
- Offline CLI validator (`validate`) reusing `packages/domain`.

### Phase 3 — Curated Catalog & MCP

- Configurable static `catalog.json` (browser-fetched with pinned SHA-256 verification and file fallback).
- MCP `preview_course_import` returning a summary + in-app link (never streaming full courses through model context).

### Phase 4 — On Demand

- Safe update-in-place by `source_key` (saved baseline, local-edit conflict UI, attempt-safe quiz revisions, explicit removal policy).
- Optional Ed25519 publisher signatures.
- Optional R2-backed asset bundles (`*.learnia.zip`) when an `ASSETS` binding is configured.
