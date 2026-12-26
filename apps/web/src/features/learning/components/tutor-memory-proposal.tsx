import { m } from '@learnia/i18n/messages'
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { BrainIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/shared/ui/button'
import {
  createMemory,
  memorySettingsQuery,
  NOTE_TOPIC,
  updateMemorySettings,
} from '../api/memory.queries'
import { introducesMemory } from '../lib/memory-intro'
import type { MemoryProposal } from '../lib/memory-proposal'
import { MemoryError, topicLabel } from './tutor-memory-sheet'

const saveProposal = (queryClient: QueryClient, proposal: MemoryProposal) =>
  createMemory(queryClient, {
    scope: 'learner',
    kind: proposal.topic === NOTE_TOPIC ? 'observation' : 'preference',
    topicKey: proposal.topic,
    content: proposal.content,
    captureMode: 'confirmed',
  })

/** What the tutor would remember from one reply. */
export function TutorMemoryProposals({
  turn,
  proposals,
}: {
  turn: string
  proposals: MemoryProposal[]
}) {
  const off = proposals.filter((proposal) => proposal.off)
  return (
    <>
      {proposals
        .filter((proposal) => !proposal.off)
        .map((proposal) => (
          <TutorMemoryProposal key={proposal.id} proposal={proposal} />
        ))}
      {off.length > 0 ? <TutorMemoryOff turn={turn} proposals={off} /> : null}
    </>
  )
}

// Replies whose card the learner closed; it stays closed when the panel reopens.
const dismissed = new Set<string>()

/** Explains the memory while it is off, once, or whenever the learner asks to be remembered. */
export function TutorMemoryOff({ turn, proposals }: { turn: string; proposals: MemoryProposal[] }) {
  const queryClient = useQueryClient()
  const settings = useQuery(memorySettingsQuery())
  const [visible, setVisible] = useState(
    () =>
      !dismissed.has(turn) &&
      (introducesMemory(turn) || proposals.some((proposal) => proposal.off?.asked)),
  )
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<unknown>(null)

  const turnOn = async () => {
    setStatus('saving')
    setError(null)
    try {
      await updateMemorySettings(queryClient, { memoryEnabled: true })
      for (const proposal of proposals) await saveProposal(queryClient, proposal)
      setStatus('saved')
    } catch (failure) {
      setError(failure)
      setStatus('idle')
    }
  }

  if (!visible) return null
  // Turned on from the memory panel, or the save after turning it on failed: only saving is left.
  if (settings.data?.memoryEnabled && status === 'idle') {
    return (
      <>
        {proposals.map((proposal) => (
          <TutorMemoryProposal key={proposal.id} proposal={proposal} />
        ))}
        {error ? <MemoryError error={error} /> : null}
      </>
    )
  }
  return (
    <div className="flex flex-col items-start gap-2 border-l border-signal pl-3 text-sm text-soft">
      {status === 'saved' ? (
        <p role="status">{m.learning_memory_intro_saved()}</p>
      ) : (
        <>
          <p className="text-base text-ink">{m.learning_memory_intro_title()}</p>
          <p>{m.learning_memory_intro_body()}</p>
          <ul className="break-words text-ink">
            {proposals.map(({ id, topic, content }) => (
              <li key={id}>{`${topicLabel(topic)}: ${content}`}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={status === 'saving'}
              onClick={() => void turnOn()}
            >
              {m.learning_memory_intro_turn_on()}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={status === 'saving'}
              onClick={() => {
                dismissed.add(turn)
                setVisible(false)
              }}
            >
              {m.learning_memory_intro_dismiss()}
            </Button>
          </div>
        </>
      )}
      <p className="text-muted-foreground">
        <BrainIcon aria-hidden className="mr-1.5 inline size-4 align-text-bottom" />
        {m.learning_memory_intro_where({ name: m.learning_tutor_memory() })}
      </p>
      {error ? <MemoryError error={error} /> : null}
    </div>
  )
}

/** A memory the tutor proposed: nothing is stored until the learner saves it. */
export function TutorMemoryProposal({ proposal }: { proposal: MemoryProposal }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<unknown>(null)

  const save = async () => {
    setStatus('saving')
    setError(null)
    try {
      await saveProposal(queryClient, proposal)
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
      {error ? <MemoryError error={error} /> : null}
    </div>
  )
}
