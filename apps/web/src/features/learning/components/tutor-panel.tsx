import {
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
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '#/shared/ui/dialog'
import { Markdown } from '#/shared/ui/markdown'
import { learningKeys } from '../api/learning.keys'
import { memoryProposals } from '../lib/memory-proposal'
import { mergeReplies } from '../lib/merge-replies'
import { messageText, requestTutor, tutorSource, type TutorStyle } from '../lib/tutor-request'
import { focusLabel, sameFocus } from '../lib/tutor-focus'
import { buildPracticeEventId, parsePracticeExercises, segmentsText } from '../lib/tutor-practice'
import type { TutorStarter } from '../lib/tutor-starters'
import { useLessonPracticeSummary } from '../hooks/use-lesson-practice-summary'
import { usePersonalizeStarter } from '../hooks/use-personalize-starter'
import { useTutorThread } from '../hooks/use-tutor-thread'
import { useTutorWidth } from '../hooks/use-tutor-width'
import { TutorAdaptiveCard } from './tutor-adaptive-card'
import { TutorComposer } from './tutor-composer'
import { TutorEarlierMessages, TutorThreadControls, TutorTurnStatus } from './tutor-panel-thread'
import {
  SaveToNotesButton,
  TutorPracticeExercise,
  TutorSavedFlashcards,
} from './tutor-practice-exercise'
import { TutorMemoryProposals } from './tutor-memory-proposal'
import { focusText, isFocusError, PassageUsed } from './tutor-source'
import type { TutorHistoryItem } from '../api/tutor-thread.queries'
import { ContinuedConversation } from './tutor-history-sheet'
import { TutorResizeHandle } from './tutor-resize-handle'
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

const wide = () => window.matchMedia('(min-width: 1024px)').matches

export function TutorPanel({ available, ...props }: TutorProps & { available: boolean }) {
  if (available) return <Tutor key={props.lessonId} {...props} />
  return (
    <>
      <Button variant="outline" size="sm" disabled>
        <SparklesIcon aria-hidden />
        {m.learning_tutor_open()}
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
  // Replaced on New conversation or history deletion: a fresh chat client and server thread.
  const [conversationId, setConversationId] = useState<string>(() => crypto.randomUUID())
  // The style each question was first sent in: reload() resends only the chat-level props.
  const [turnStyles] = useState(() => new Map<string, TutorStyle>())
  // Likewise the activity mode: a retry resends the mode the turn started in.
  const [turnModes] = useState(() => new Map<string, TutorActivityMode>())
  const [stopped, setStopped] = useState(false)
  // Assistant answers cut by Stop or a failure; they stay partial after later turns.
  const [partials] = useState(() => new Set<string>())
  // The transcript while the learner reads an earlier answer.
  const [reading, setReading] = useState<HTMLElement | null>(null)
  // Beside the lesson (desktop) the learner sets the width; as a modal sheet it fills the screen.
  const { width, resize } = useTutorWidth()
  // The earlier conversation this one continues, until the conversation is replaced.
  const [continued, setContinued] = useState<TutorHistoryItem | null>(null)
  const { evidenceByEvent, savedCardEvents } = useLessonPracticeSummary(courseId, lessonId, open)
  const showPersonalize = usePersonalizeStarter(open, conversationId)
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
  const thread = useTutorThread({
    courseId,
    lessonId,
    conversationId,
    onRotate: (id) => {
      setStopped(false)
      setContinued(null)
      setConversationId(id)
    },
    messages,
    setMessages,
    persistEnabled: !isLoading && !error && !stopped,
    partials,
    turnStyles,
    turnModes,
    perTurn: [turnFocus, sources, rejected],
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
  const replies = mergeReplies(messages)
  const last = replies.at(-1)
  // Idempotent, so recording it while rendering is safe; the error or stop flag is gone later.
  if ((stopped || error) && !isLoading && last?.role === 'assistant') partials.add(last.id)

  return (
    <Sheet open={open} modal={modal} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          <SparklesIcon aria-hidden />
          {m.learning_tutor_open()}
        </Button>
      </SheetTrigger>
      <SheetContent
        title={m.learning_tutor()}
        description={lessonTitle}
        actions={
          <TutorThreadControls
            courseId={courseId}
            lessonId={lessonId}
            thread={thread}
            empty={messages.length === 0}
            onContinue={setContinued}
          />
        }
        className={cn(
          'max-w-none gap-4 p-4 sm:max-w-sm sm:p-5 lg:top-16',
          !modal && 'sm:max-w-none',
        )}
        style={modal ? undefined : { width }}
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
        {modal ? null : <TutorResizeHandle width={width} onResize={resize} />}
        <div
          className="flex min-h-40 flex-1 flex-col-reverse overflow-y-auto overscroll-contain"
          // Reversed, scrollTop is 0 at the newest text and negative above it.
          onScroll={({ currentTarget }) =>
            setReading(currentTarget.scrollTop < -48 ? currentTarget : null)
          }
        >
          <div className="mb-auto flex flex-col gap-5">
            {continued ? (
              <ContinuedConversation courseId={courseId} lessonId={lessonId} item={continued} />
            ) : null}
            {messages.length === 0 && !isLoading ? (
              <TutorWelcome
                lessonTitle={lessonTitle}
                showPersonalize={showPersonalize}
                onStart={start}
              />
            ) : null}
            <TutorEarlierMessages thread={thread} />
            <div aria-live="polite" aria-busy={isLoading} className="flex flex-col gap-6">
              {replies.map((message, index) => {
                const text = messageText(message)
                const proposals = memoryProposals(message.parts)
                if (!text && proposals.length === 0) return null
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
                      className="flex max-w-[85%] scroll-mt-4 flex-col gap-1.5 self-end border-r border-line-strong bg-surface px-3 py-2 outline-none focus-visible:border-signal"
                    >
                      <span className="sr-only">{m.learning_tutor_you()}</span>
                      {focus ? (
                        <p className="line-clamp-2 border-l border-signal pl-2 text-sm break-words text-muted-foreground">
                          {focusText(projection, focus)}
                        </p>
                      ) : null}
                      <p className="text-base break-words whitespace-pre-wrap text-ink">{text}</p>
                    </div>
                  )
                }
                // The answer's own question: a passage belongs to its turn, not the latest one.
                const turn = replies.findLast((other, i) => i < index && other.role === 'user')?.id
                const source = turn ? sources.get(turn) : undefined
                const segments = parsePracticeExercises(text, message.id)
                const plain = segmentsText(segments)
                const turnMode = turn ? (turnModes.get(turn) ?? activityMode) : activityMode
                return (
                  <div key={message.id} className="flex flex-col gap-2">
                    <span className="label-mono flex items-center gap-2 text-muted-foreground">
                      <SparklesIcon aria-hidden className="size-3 text-signal" />
                      {partials.has(message.id) ? m.learning_tutor_partial() : m.learning_tutor()}
                    </span>
                    {segments.map((segment, segmentIndex) =>
                      segment.kind === 'text' ? (
                        <Markdown
                          // oxlint-disable-next-line react/no-array-index-key
                          key={segmentIndex}
                          streaming={isLoading && message === last}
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
                          disabled={isLoading}
                          recordedEvidence={evidenceByEvent.get(segment.sourceEventId)}
                          savedAsCard={savedCardEvents.has(segment.sourceEventId)}
                          // An answered exercise continues the session in its own turn's mode.
                          onSubmitted={(answer) => {
                            setStopped(false)
                            dropRejected()
                            void sendMessage(answer, { body: { activityMode: turnMode } })
                          }}
                        />
                      ),
                    )}
                    <TutorMemoryProposals turn={message.id} proposals={proposals} />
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
                <p className="label-mono flex animate-pulse items-center gap-2 text-muted-foreground">
                  <SparklesIcon aria-hidden className="size-3 text-signal" />
                  {m.learning_tutor_thinking()}
                </p>
              ) : null}
            </div>
            <TutorTurnStatus error={error} stopped={stopped && !isLoading} onRetry={retry} />
            <TutorAdaptiveCard
              courseId={courseId}
              lessonId={lessonId}
              disabled={isLoading}
              onStart={(prompt) => {
                setActivityMode('review')
                setStopped(false)
                dropRejected()
                void sendMessage(prompt, { body: { activityMode: 'review' } })
              }}
            />
            <TutorSavedFlashcards courseId={courseId} lessonId={lessonId} />
          </div>
        </div>
        <TutorComposer
          composer={composer}
          input={input}
          onInput={setInput}
          onSend={send}
          isLoading={isLoading}
          onStop={() => {
            stop()
            setStopped(true)
          }}
          tutorStyle={tutorStyle}
          onStyle={setTutorStyle}
          activityMode={activityMode}
          onActivityMode={setActivityMode}
          attached={attached}
          onDetach={() => setAttached(null)}
          offer={offer}
          onAttachOffer={() => {
            setAttached(offer)
            setOffer(null)
          }}
          viewport={viewport}
          projection={projection}
          reading={reading}
          thread={thread}
        />
      </SheetContent>
    </Sheet>
  )
}
