import {
  ERROR_CODES,
  tutorActivityModeSchema,
  tutorFocusSchema,
  type LessonProjection,
  type TutorActivityMode,
  type TutorFocus,
} from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { useChat } from '@tanstack/ai-react'
import { Link } from '@tanstack/react-router'
import { SparklesIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { errorMessage } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { Textarea } from '#/shared/ui/input'
import { Markdown } from '#/shared/ui/markdown'
import { learningKeys } from '../api/learning.keys'
import {
  MAX_MESSAGE_LENGTH,
  messageText,
  requestTutor,
  tutorSource,
  type TutorStyle,
} from '../lib/tutor-request'
import { focusLabel, sameFocus } from '../lib/tutor-focus'
import { buildPracticeEventId, parsePracticeExercises } from '../lib/tutor-practice'
import type { TutorStarter } from '../lib/tutor-starters'
import { useTutorThread } from '../hooks/use-tutor-thread'
import { StyleToggle, TutorActivityBar } from './tutor-activity-bar'
import { TutorAdaptiveCard } from './tutor-adaptive-card'
import { TutorMemorySheet } from './tutor-memory-sheet'
import { SaveToNotesButton, TutorPracticeExercise } from './tutor-practice-exercise'
import { FocusChip, focusText, PassageUsed } from './tutor-source'
import { TutorWelcome } from './tutor-welcome'

export type TutorAction = { kind: 'explain' | 'example' | 'ask'; focus: TutorFocus }

type TutorProps = {
  courseId: string
  lessonId: string
  lessonTitle: string
  open: boolean
  onOpenChange: (open: boolean) => void
  projection?: LessonProjection
  action?: TutorAction
  viewport?: TutorFocus
  onSource?: (focus: TutorFocus, turnId: string) => void
  returnTurnId?: string
}

const consumed = new WeakSet<TutorAction>()

const FOCUS_ERRORS = new Set<string>([
  ERROR_CODES.TUTOR_FOCUS_STALE,
  ERROR_CODES.TUTOR_FOCUS_TOO_LONG,
])
const isFocusError = (error: unknown) => error instanceof Error && FOCUS_ERRORS.has(error.message)

const wide = () => window.matchMedia('(min-width: 1024px)').matches

export function TutorPanel({ available, ...props }: TutorProps & { available: boolean }) {
  if (available) return <Tutor key={props.lessonId} {...props} />
  return (
    <>
      <Button variant="outline" size="sm" disabled>
        <SparklesIcon aria-hidden />
        {m.learning_tutor()}
      </Button>
      <p className="text-sm text-muted-foreground">
        {m.learning_tutor_unavailable()}{' '}
        <Link
          to="/settings"
          className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-signal"
        >
          {m.learning_tutor_connect()}
        </Link>
      </p>
    </>
  )
}

function Tutor({
  courseId,
  lessonId,
  lessonTitle,
  open,
  onOpenChange,
  projection,
  action,
  viewport,
  onSource,
  returnTurnId,
}: TutorProps) {
  const queryClient = useQueryClient()
  // Beside the text on large screens (the lesson stays usable), a modal sheet below.
  const [modal, setModal] = useState(() => open && !wide())
  // The parent may open the panel itself, so the layout is chosen on each opening.
  const [shown, setShown] = useState(open)
  if (open !== shown) {
    setShown(open)
    if (open) setModal(!wide())
  }
  const [input, setInput] = useState('')
  // The passage the next question is about: detached once sent, so later questions don't carry it.
  const [attached, setAttached] = useState<TutorFocus | null>(null)
  // A passage that arrived over a draft or a streaming answer, waiting for consent.
  const [offer, setOffer] = useState<TutorFocus | null>(null)
  // The focus each question was first sent with, and the passage the server verified for it.
  const [turnFocus] = useState(() => new Map<string, TutorFocus | undefined>())
  const [sources] = useState(() => new Map<string, TutorFocus>())
  // Questions whose passage the server rejected before inference.
  const [rejected] = useState(() => new Set<string>())
  const [turnElements] = useState(() => new Map<string, HTMLElement>())
  const composer = useRef<HTMLTextAreaElement>(null)
  const [tutorStyle, setTutorStyle] = useState<TutorStyle>('socratic')
  const [activityMode, setActivityMode] = useState<TutorActivityMode>('chat')
  const [conversationId] = useState(() => crypto.randomUUID())
  // The style each question was first sent in: reload() resends only the chat-level props.
  const [turnStyles] = useState(() => new Map<string, TutorStyle>())
  // Likewise the activity mode: a retry resends the mode the turn started in.
  const [turnModes] = useState(() => new Map<string, TutorActivityMode>())
  const [stopped, setStopped] = useState(false)
  // Assistant answers cut by Stop or a failure; they stay partial after later turns.
  const [partials] = useState(() => new Set<string>())
  // The transcript while the learner reads an earlier answer.
  const [reading, setReading] = useState<HTMLElement | null>(null)
  const { messages, sendMessage, setMessages, isLoading, error, stop, reload } = useChat({
    threadId: conversationId,
    // useChat keeps the first fetcher, so the style in use arrives through `data`.
    forwardedProps: { tutorStyle, activityMode },
    fetcher: async ({ messages: history, data, threadId }, { signal }) => {
      const question = history.findLast(({ role }) => role === 'user')
      const turn = question?.id ?? ''
      const style = turnStyles.get(turn) ?? (data?.tutorStyle === 'qa' ? 'qa' : 'socratic')
      turnStyles.set(turn, style)
      const mode =
        turnModes.get(turn) ?? tutorActivityModeSchema.safeParse(data?.activityMode).data ?? 'chat'
      turnModes.set(turn, mode)
      // Like the style, a retry resends the passage first sent, not the current one.
      const focus = turnFocus.has(turn)
        ? turnFocus.get(turn)
        : tutorFocusSchema.safeParse(data?.focus).data
      turnFocus.set(turn, focus)
      try {
        const response = await requestTutor(
          {
            messages: history,
            threadId,
            courseId,
            lessonId,
            tutorStyle: style,
            activityMode: mode,
            focus,
          },
          signal,
        )
        const source = tutorSource(response)
        if (source) sources.set(turn, source)
        else sources.delete(turn)
        return response
      } catch (failure) {
        // The passage needs reselecting: hand the question back unless a newer draft exists.
        if (focus && isFocusError(failure) && question) {
          // Never sent to the model: the next send drops it, so it is not asked twice.
          rejected.add(turn)
          setInput((draft) => (draft.trim() ? draft : messageText(question)))
          // Only the rejected passage: a newer attachment stays.
          setAttached((current) => (current && sameFocus(current, focus) ? null : current))
        }
        throw failure
      }
    },
    onFinish: () => void queryClient.invalidateQueries({ queryKey: learningKeys.all }),
  })
  const { resetConversation } = useTutorThread({
    courseId,
    lessonId,
    messages,
    setMessages,
    persistEnabled: !isLoading && !error && !stopped,
    turnStyles,
    turnModes,
  })
  // A rejected question comes back in the composer; drop its turn before any new send.
  const dropRejected = () => {
    if (rejected.size === 0) return
    setMessages(messages.filter(({ id }) => !rejected.has(id)))
    rejected.clear()
  }
  const send = () => {
    const question = input.trim()
    if (!question || isLoading) return
    // An attached passage wins; the reading position is only a default.
    const focus = attached ?? viewport
    setInput('')
    setAttached(null)
    setStopped(false)
    setOffer(null)
    dropRejected()
    void (focus ? sendMessage(question, { body: { focus } }) : sendMessage(question))
  }
  // Explain/Example send one Direct turn; Ask only attaches; neither replaces a draft.
  useEffect(() => {
    if (!action || consumed.has(action)) return
    consumed.add(action)
    if (action.kind !== 'ask' && (isLoading || input.trim())) {
      setOffer(action.focus)
      return
    }
    setOffer(null)
    if (action.kind === 'ask') {
      setAttached(action.focus)
      composer.current?.focus()
      return
    }
    // The turn carries its passage; a different attachment stays for the learner's question.
    setAttached((current) => (current && sameFocus(current, action.focus) ? null : current))
    setStopped(false)
    const prompt =
      action.kind === 'explain'
        ? m.learning_tutor_source_prompt_explain()
        : m.learning_tutor_source_prompt_example()
    dropRejected()
    void sendMessage(prompt, { body: { tutorStyle: 'qa', focus: action.focus } })
  }, [action])
  // Returning from a source while the panel stayed open (desktop): land on that turn.
  useEffect(() => {
    if (open && returnTurnId) turnElements.get(returnTurnId)?.focus()
  }, [open, returnTurnId])
  // A starter picks its style for this one turn and leaves any draft in the composer.
  const start = (starter: TutorStarter) => {
    if (isLoading) return
    setStopped(false)
    dropRejected()
    void sendMessage(starter.prompt, { body: { tutorStyle: starter.style } })
  }
  // Resends the last question in place: no second copy, same style, draft untouched.
  const retry = () => {
    // reload() replaces the cut answer; its replacement is judged on its own.
    if (last?.role === 'assistant') partials.delete(last.id)
    setStopped(false)
    void reload()
  }
  const last = messages.at(-1)
  // Idempotent, so recording it while rendering is safe; the error or stop flag is gone later.
  if ((stopped || error) && !isLoading && last?.role === 'assistant') partials.add(last.id)

  return (
    <Sheet open={open} modal={modal} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <SparklesIcon aria-hidden />
          {m.learning_tutor()}
        </Button>
      </SheetTrigger>
      <SheetContent
        title={m.learning_tutor()}
        description={lessonTitle}
        className="max-w-none sm:max-w-sm lg:top-16"
        onInteractOutside={(event) => {
          if (!modal) event.preventDefault()
        }}
        // Back from a source lands on its turn; Ask lands on the composer.
        onOpenAutoFocus={(event) => {
          const target =
            (returnTurnId ? turnElements.get(returnTurnId) : undefined) ??
            (action?.kind === 'ask' ? composer.current : null)
          if (!target) return
          event.preventDefault()
          target.focus()
        }}
      >
        <div
          className="flex min-h-40 flex-1 flex-col-reverse overflow-y-auto overscroll-contain"
          // Reversed, scrollTop is 0 at the newest text and negative above it.
          onScroll={({ currentTarget }) =>
            setReading(currentTarget.scrollTop < -48 ? currentTarget : null)
          }
        >
          <div className="mb-auto flex flex-col gap-6">
            {messages.length === 0 && !isLoading ? (
              <TutorWelcome lessonTitle={lessonTitle} onStart={start} />
            ) : null}
            <div aria-live="polite" aria-busy={isLoading} className="flex flex-col gap-8">
              {messages.map((message, index) => {
                const text = messageText(message)
                if (!text) return null
                if (message.role === 'user') {
                  const focus = turnFocus.get(message.id)
                  return (
                    <div
                      key={message.id}
                      data-turn={message.id}
                      tabIndex={-1}
                      ref={(element) => {
                        if (element) turnElements.set(message.id, element)
                        else turnElements.delete(message.id)
                      }}
                      className="flex scroll-mt-4 flex-col gap-2 outline-none"
                    >
                      <span className="label-mono text-muted-foreground">
                        {m.learning_tutor_you()}
                      </span>
                      {focus ? (
                        <p className="line-clamp-3 text-sm break-words text-muted-foreground">
                          {focusText(projection, focus)}
                        </p>
                      ) : null}
                      <p className="text-base break-words whitespace-pre-wrap text-soft">{text}</p>
                    </div>
                  )
                }
                // The answer's own question: a passage belongs to its turn, not the latest one.
                const turn = messages.findLast((other, i) => i < index && other.role === 'user')?.id
                const source = turn ? sources.get(turn) : undefined
                const segments = parsePracticeExercises(text, message.id)
                const plain = segments
                  .flatMap((segment) => (segment.kind === 'text' ? [segment.text] : []))
                  .join('\n\n')
                  .trim()
                const turnMode = turn ? (turnModes.get(turn) ?? activityMode) : activityMode
                return (
                  <div key={message.id} className="flex flex-col gap-2">
                    <span className="label-mono text-muted-foreground">
                      {partials.has(message.id) ? m.learning_tutor_partial() : m.learning_tutor()}
                    </span>
                    {segments.map((segment, segmentIndex) =>
                      segment.kind === 'text' ? (
                        <Markdown
                          // oxlint-disable-next-line react/no-array-index-key
                          key={segmentIndex}
                          streaming={isLoading && message === messages.at(-1)}
                          className="md:prose-base"
                        >
                          {segment.text}
                        </Markdown>
                      ) : (
                        <TutorPracticeExercise
                          key={segment.sourceEventId}
                          courseId={courseId}
                          lessonId={lessonId}
                          exercise={segment.exercise}
                          sourceEventId={segment.sourceEventId}
                          activityMode={turnMode}
                        />
                      ),
                    )}
                    {plain ? (
                      <SaveToNotesButton
                        courseId={courseId}
                        lessonId={lessonId}
                        content={plain}
                        sourceEventId={buildPracticeEventId(message.id, ':note')}
                      />
                    ) : null}
                    {turn && source ? (
                      <PassageUsed
                        label={focusLabel(projection, source)}
                        onJump={onSource && (() => onSource(source, turn))}
                      />
                    ) : null}
                  </div>
                )
              })}
              {isLoading ? (
                <p className="label-mono animate-pulse text-muted-foreground">
                  {m.learning_tutor_thinking()}
                </p>
              ) : null}
            </div>
            {error ? (
              // A rejected passage is reselected, never retried as it was.
              <InlineError onRetry={isFocusError(error) ? undefined : retry}>
                {Object.hasOwn(ERROR_CODES, error.message)
                  ? errorMessage(error)
                  : m.learning_tutor_error()}
                {isFocusError(error) ? ` ${m.learning_tutor_source_reselect()}` : null}
              </InlineError>
            ) : stopped && !isLoading ? (
              <div
                role="status"
                className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground"
              >
                <span>{m.learning_tutor_stopped()}</span>
                <Button variant="outline" size="sm" onClick={retry}>
                  {m.common_retry()}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
        <form
          className="relative -mx-6 flex flex-col gap-3 border-t border-line px-6 pt-6"
          onSubmit={(event) => {
            event.preventDefault()
            send()
          }}
        >
          <TutorAdaptiveCard courseId={courseId} lessonId={lessonId} disabled={isLoading} onStart={(prompt) => { setActivityMode('review'); setStopped(false); dropRejected(); void sendMessage(prompt, { body: { activityMode: 'review' } }) }} />
          {reading?.isConnected ? (
            <Button
              variant="outline"
              size="sm"
              className="absolute right-6 -top-12 bg-raised"
              onClick={() => reading.scrollTo({ top: 0 })}
            >
              {m.learning_tutor_latest()}
            </Button>
          ) : null}
          {offer ? (
            <div
              role="status"
              className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground"
            >
              <span>{m.learning_tutor_source_offer()}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setAttached(offer)
                  setOffer(null)
                }}
              >
                {m.learning_tutor_source_attach()}
              </Button>
            </div>
          ) : null}
          {attached ? (
            <FocusChip text={focusText(projection, attached)} onRemove={() => setAttached(null)} />
          ) : viewport && focusText(projection, viewport) ? (
            <p className="label-mono text-muted-foreground">{focusText(projection, viewport)}</p>
          ) : null}
          <Field label={m.learning_tutor_input()}>
            {(control) => (
              <Textarea
                {...control}
                ref={composer}
                className="max-h-48 min-h-20"
                maxLength={MAX_MESSAGE_LENGTH}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.shiftKey) return
                  // Enter also confirms an IME composition.
                  if (event.nativeEvent.isComposing) return
                  event.preventDefault()
                  send()
                }}
              />
            )}
          </Field>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => void resetConversation()}>
              {m.learning_tutor_new_conversation()}
            </Button>
            <TutorMemorySheet courseId={courseId} />
          </div>
          <TutorActivityBar value={activityMode} onChange={setActivityMode} />
          <div className="flex items-center justify-between gap-3">
            <StyleToggle value={tutorStyle} onChange={setTutorStyle} />
            {isLoading ? (
              <Button
                variant="outline"
                onClick={() => {
                  stop()
                  setStopped(true)
                }}
              >
                {m.learning_tutor_stop()}
              </Button>
            ) : (
              <Button type="submit" disabled={!input.trim()}>
                {m.learning_tutor_send()}
              </Button>
            )}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
