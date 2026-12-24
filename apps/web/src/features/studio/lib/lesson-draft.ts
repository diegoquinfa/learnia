import { z } from 'zod'

const lessonText = z.object({ title: z.string(), contentMarkdown: z.string() })
const draftSchema = z.object({
  value: lessonText,
  base: lessonText,
  /** The AI draft of the course the text comes from: saving publishes it. */
  taken: z.string().nullish().catch(null),
})

export type LessonText = z.infer<typeof lessonText>
/** Unsaved text, and the lesson it was written over. */
export type LessonDraft = z.infer<typeof draftSchema>

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export const draftKey = (userId: string, lessonId: string) =>
  `learnia:lesson-draft:${userId}:${lessonId}`

const same = (a: LessonText, b: LessonText) =>
  a.title === b.title && a.contentMarkdown === b.contentMarkdown

// Reading `localStorage` itself throws when the browser blocks it: only ask inside a `try`.
const browser = (storage?: DraftStorage) => storage ?? window.localStorage

// Private browsing and full quotas throw: losing the draft must not break the editor.
export function writeDraft(key: string, draft: LessonDraft, storage?: DraftStorage) {
  try {
    browser(storage).setItem(key, JSON.stringify(draft))
  } catch {}
}

export function clearDraft(key: string, storage?: DraftStorage) {
  try {
    browser(storage).removeItem(key)
  } catch {}
}

/** The draft worth offering over `saved`; `stale` when the lesson changed under it. */
export function readDraft(
  key: string,
  saved: LessonText,
  storage?: DraftStorage,
): (LessonDraft & { stale: boolean }) | null {
  try {
    const draft = draftSchema.parse(JSON.parse(browser(storage).getItem(key) ?? 'null'))
    if (same(draft.value, saved)) return null
    return { ...draft, stale: !same(draft.base, saved) }
  } catch {
    return null
  }
}
