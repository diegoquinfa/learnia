import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { createMemory, NOTE_TOPIC } from '../api/memory.queries'
import type { MemoryProposal } from '../lib/memory-proposal'
import { topicLabel } from './tutor-memory-sheet'

/** A memory the tutor proposed: nothing is stored until the learner saves it. */
export function TutorMemoryProposal({ proposal }: { proposal: MemoryProposal }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<unknown>(null)

  const save = async () => {
    setStatus('saving')
    setError(null)
    try {
      await createMemory(queryClient, {
        scope: 'learner',
        kind: proposal.topic === NOTE_TOPIC ? 'observation' : 'preference',
        topicKey: proposal.topic,
        content: proposal.content,
        captureMode: 'confirmed',
      })
      setStatus('saved')
    } catch (failure) {
      setError(failure)
      setStatus('idle')
    }
  }

  return (
    <div className="flex flex-col items-start gap-2 border-l border-signal pl-3">
      <p className="text-sm break-words text-soft">
        {`${topicLabel(proposal.topic)}: ${proposal.content}`}
      </p>
      {status === 'saved' ? (
        <p role="status" className="text-sm text-muted-foreground">
          {m.learning_memory_proposal_saved()}
        </p>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={status === 'saving'}
          onClick={() => void save()}
        >
          {m.learning_memory_proposal_save()}
        </Button>
      )}
      {error ? <InlineError error={error} /> : null}
    </div>
  )
}
