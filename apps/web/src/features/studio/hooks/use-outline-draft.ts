import { useEffect, useEffectEvent, useState } from 'react'
import { parseOutlineDraft, type OutlineDraft } from '../lib/ai-draft'
import type { useAiDraft } from './use-ai-draft'

/** Hands over each finished outline once. An answer that is not an outline changes nothing. */
export function useOutlineDraft(
  ai: ReturnType<typeof useAiDraft>,
  onDraft: (draft: OutlineDraft) => void,
) {
  const [unreadable, setUnreadable] = useState(false)
  const finish = useEffectEvent(() => {
    const draft = parseOutlineDraft(ai.text)
    if (draft) onDraft(draft)
    else setUnreadable(true)
    ai.clear()
  })
  const isDone = !ai.isLoading && ai.text !== '' && !ai.error
  useEffect(() => {
    if (isDone) finish()
  }, [isDone])
  return {
    unreadable,
    generate(prompt: string) {
      setUnreadable(false)
      ai.generate(prompt)
    },
  }
}
