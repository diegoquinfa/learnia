import type {
  AdaptivePlan,
  AdaptiveReasonCode,
  AdaptiveRecommendation,
  DifficultyTier,
} from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { adaptPlanQuery, restoreAdaptConcept, skipAdaptConcept } from '../api/adapt.queries'

const DIFFICULTY: Record<DifficultyTier, () => string> = {
  foundational: () => m.learning_tutor_adapt_difficulty_foundational(),
  standard: () => m.learning_tutor_adapt_difficulty_standard(),
  stretch: () => m.learning_tutor_adapt_difficulty_stretch(),
}

const REASONS: Record<AdaptiveReasonCode, () => string> = {
  recent_mistake: () => m.learning_tutor_adapt_reason_recent_mistake(),
  needed_hint: () => m.learning_tutor_adapt_reason_needed_hint(),
  spaced_due: () => m.learning_tutor_adapt_reason_spaced_due(),
  ready_for_stretch: () => m.learning_tutor_adapt_reason_ready_for_stretch(),
  insufficient_evidence: () => m.learning_tutor_adapt_reason_insufficient_evidence(),
}

export type TutorAdaptiveHandlers = {
  onStart: (recommendation: AdaptiveRecommendation) => void
  onSkip: (concept: string) => void
  onRestore: (concept: string) => void
}

/** Controls only (no fetching): the plan query below is local, never an inference call. */
export function TutorAdaptiveCardView({
  plan,
  error,
  disabled,
  onRetry,
  startedConcept,
  ...handlers
}: TutorAdaptiveHandlers & {
  plan?: AdaptivePlan
  error?: unknown
  disabled?: boolean
  onRetry?: () => void
  /** A recommendation already started in this panel: it is in the thread, not offered again. */
  startedConcept?: string
}) {
  if (!plan && !error) return null
  const next = plan?.nextRecommendation ?? null
  const started = next !== null && next.concept === startedConcept
  return (
    <div className="flex flex-col gap-3">
      {error ? <InlineError error={error} onRetry={onRetry} /> : null}
      {started ? null : plan && next ? (
        // Folded to one line: the conversation keeps the room until the learner wants it.
        <details className="group border-y border-line">
          <summary className="flex cursor-pointer list-none items-center gap-2 py-2 outline-none focus-visible:outline focus-visible:outline-signal">
            <ChevronRightIcon
              aria-hidden
              className="size-3 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
            />
            <h3 className="label-mono shrink-0 text-muted-foreground">
              {m.learning_tutor_adapt_title()}
            </h3>
            <span className="min-w-0 truncate text-sm text-soft">{next.concept}</span>
          </summary>
          <div className="flex flex-col items-start gap-2 pb-3">
            <span className="label-mono border border-line-strong px-2 py-0.5 text-muted-foreground">
              {DIFFICULTY[next.difficulty]()}
            </span>
            <p className="text-sm text-muted-foreground">{REASONS[next.reasonCode]()}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" disabled={disabled} onClick={() => handlers.onStart(next)}>
                {next.kind === 'diagnostic'
                  ? m.learning_tutor_adapt_start_diagnostic()
                  : m.learning_tutor_adapt_start_review()}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => handlers.onSkip(next.concept)}
              >
                {m.learning_tutor_adapt_skip()}
              </Button>
            </div>
          </div>
        </details>
      ) : plan && plan.hasSufficientEvidence ? (
        <section
          aria-label={m.learning_tutor_adapt_caught_up()}
          className="flex items-center gap-2 border-y border-line py-2 text-sm"
        >
          <CheckIcon aria-hidden className="size-4 shrink-0 text-correct" />
          <h3 className="text-soft">{m.learning_tutor_adapt_caught_up()}</h3>
          <p className="truncate text-muted-foreground">
            {m.learning_tutor_adapt_caught_up_note()}
          </p>
        </section>
      ) : plan ? (
        <section aria-label={m.learning_tutor_adapt_title()} className="flex flex-col gap-1">
          <h3 className="label-mono text-muted-foreground">{m.learning_tutor_adapt_title()}</h3>
          <p className="text-sm text-muted-foreground">{REASONS.insufficient_evidence()}</p>
        </section>
      ) : null}
      {plan && plan.skippedItems.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="label-mono text-muted-foreground">{m.learning_tutor_adapt_skipped()}</h3>
          {plan.skippedItems.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-3">
              <span className="text-sm text-soft">{item.concept}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => handlers.onRestore(item.concept)}
              >
                {m.learning_tutor_adapt_restore()}
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/** Fetching wrapper: local plan only. Starting sends one review-mode prompt through the panel. */
export function TutorAdaptiveCard({
  courseId,
  lessonId,
  onStart,
  disabled,
}: {
  courseId: string
  lessonId: string
  onStart: (prompt: string) => void
  disabled?: boolean
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<unknown>(undefined)
  const [busy, setBusy] = useState(false)
  const [startedConcept, setStartedConcept] = useState<string | undefined>(undefined)
  const plan = useQuery(adaptPlanQuery(courseId, lessonId))

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    try {
      setError(undefined)
      await action()
    } catch (failure) {
      setError(failure)
    } finally {
      setBusy(false)
    }
  }

  return (
    <TutorAdaptiveCardView
      plan={plan.data}
      error={error ?? plan.error ?? undefined}
      disabled={disabled || busy}
      onRetry={() => void plan.refetch()}
      startedConcept={startedConcept}
      onStart={(next) => {
        setStartedConcept(next.concept)
        onStart(
          next.kind === 'diagnostic'
            ? m.learning_tutor_adapt_prompt_diagnostic({ concept: next.concept })
            : m.learning_tutor_adapt_prompt_review({ concept: next.concept }),
        )
      }}
      onSkip={(concept) =>
        void run(() => skipAdaptConcept(queryClient, courseId, { concept, lessonId }))
      }
      onRestore={(concept) =>
        void run(() => restoreAdaptConcept(queryClient, courseId, { concept, lessonId }))
      }
    />
  )
}
