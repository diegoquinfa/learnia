import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { memoriesQuery } from '../api/memory.queries'
import { needsPersonalizeStarter } from '../lib/tutor-starters'

/** Checks whether the learner still lacks core preferences when the tutor panel opens. */
export function usePersonalizeStarter(open: boolean, conversationId: string): boolean {
  const queryClient = useQueryClient()
  const [showPersonalize, setShowPersonalize] = useState(false)
  useEffect(() => {
    if (!open || typeof queryClient.fetchQuery !== 'function') return
    let cancelled = false
    void queryClient
      .fetchQuery(memoriesQuery())
      .then(({ memories }) => {
        if (!cancelled) setShowPersonalize(needsPersonalizeStarter(memories))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [open, conversationId])

  return showPersonalize
}
