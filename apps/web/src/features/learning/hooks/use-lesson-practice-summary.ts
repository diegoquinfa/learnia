import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { practiceSummaryQuery, type PracticeSummary } from '../api/practice.queries'

/** Hydrates persisted lesson practice evidence and saved flashcards when the tutor panel opens. */
export function useLessonPracticeSummary(courseId: string, lessonId: string, open: boolean) {
  const queryClient = useQueryClient()
  const [summary, setSummary] = useState<PracticeSummary | null>(null)
  useEffect(() => {
    if (!open || typeof queryClient.fetchQuery !== 'function') return
    let cancelled = false
    void queryClient
      .fetchQuery(practiceSummaryQuery(courseId, lessonId))
      .then((data) => {
        if (!cancelled) setSummary(data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [open, courseId, lessonId])

  return {
    evidenceByEvent: new Map(
      summary?.evidence.map((item) => [item.sourceEventId, item] as const) ?? [],
    ),
    savedCardEvents: new Set(summary?.flashcards.map((card) => card.sourceEventId) ?? []),
  }
}
