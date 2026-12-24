import { useEffect, useState } from 'react'
import { clearDraft, draftKey, readDraft, writeDraft, type LessonText } from '../lib/lesson-draft'

/** Keeps unsaved lesson text in this browser and offers it back; never applies it alone. */
export function useLessonDraft({
  userId,
  lessonId,
  value,
  saved,
  taken,
}: {
  userId: string
  lessonId: string
  value: LessonText
  saved: LessonText
  taken: string | null
}) {
  const key = draftKey(userId, lessonId)
  const [offer, setOffer] = useState<ReturnType<typeof readDraft> | undefined>()
  const { title, contentMarkdown } = value

  // Storage only exists in the browser, so the draft is read after hydration.
  useEffect(() => {
    setOffer(readDraft(key, saved))
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    // Not read yet, or still on offer: writing now would destroy it.
    if (offer !== null) return
    if (title === saved.title && contentMarkdown === saved.contentMarkdown) {
      clearDraft(key)
    } else writeDraft(key, { value: { title, contentMarkdown }, base: saved, taken })
  }, [offer, key, title, contentMarkdown, saved.title, saved.contentMarkdown, taken])

  return {
    offer: offer ?? null,
    /** Restore or discard: either way the author has answered. */
    dismiss: () => setOffer(null),
  }
}
