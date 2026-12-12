import { ERROR_CODES } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { useChat } from '@tanstack/ai-react'
import { Link } from '@tanstack/react-router'
import { SparklesIcon } from 'lucide-react'
import { useState } from 'react'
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
  type TutorStyle,
} from '../lib/tutor-request'
import type { TutorStarter } from '../lib/tutor-starters'
import { TutorWelcome } from './tutor-welcome'

type TutorProps = {
  courseId: string
  lessonId: string
  lessonTitle: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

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

function Tutor({ courseId, lessonId, lessonTitle, open, onOpenChange }: TutorProps) {
  const queryClient = useQueryClient()
  // Beside the text on large screens (the lesson stays usable), a modal sheet below.
  const [modal, setModal] = useState(false)
  const [input, setInput] = useState('')
  const [tutorStyle, setTutorStyle] = useState<TutorStyle>('socratic')
  const [conversationId] = useState(() => crypto.randomUUID())
  // The style each question was first sent in: reload() resends only the chat-level props.
  const [turnStyles] = useState(() => new Map<string, TutorStyle>())
  const [stopped, setStopped] = useState(false)
  // Assistant answers cut by Stop or a failure; they stay partial after later turns.
  const [partials] = useState(() => new Set<string>())
  // The transcript while the learner reads an earlier answer.
  const [reading, setReading] = useState<HTMLElement | null>(null)
  // Lives outside the sheet content so closing it keeps the conversation.
  const { messages, sendMessage, isLoading, error, stop, reload } = useChat({
    threadId: conversationId,
    // useChat keeps the first fetcher, so the style in use arrives through `data`.
    forwardedProps: { tutorStyle },
    fetcher: ({ messages: history, data, threadId }, { signal }) => {
      const turn = history.findLast(({ role }) => role === 'user')?.id ?? ''
      const style = turnStyles.get(turn) ?? (data?.tutorStyle === 'qa' ? 'qa' : 'socratic')
      turnStyles.set(turn, style)
      return requestTutor(
        { messages: history, threadId, courseId, lessonId, tutorStyle: style },
        signal,
      )
    },
    onFinish: () => void queryClient.invalidateQueries({ queryKey: learningKeys.all }),
  })
  const send = () => {
    const question = input.trim()
    if (!question || isLoading) return
    setInput('')
    setStopped(false)
    void sendMessage(question)
  }
  // A starter picks its style for this one turn and leaves any draft in the composer.
  const start = (starter: TutorStarter) => {
    if (isLoading) return
    setStopped(false)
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
    <Sheet
      open={open}
      modal={modal}
      onOpenChange={(next) => {
        if (next) setModal(!window.matchMedia('(min-width: 1024px)').matches)
        onOpenChange(next)
      }}
    >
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
      >
        {/* Reversed column: the browser keeps the newest text in view unless the user scrolls up. */}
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
              {messages.map((message) => {
                const text = messageText(message)
                if (!text) return null
                return (
                  <div key={message.id} className="flex flex-col gap-2">
                    <span className="label-mono text-muted-foreground">
                      {message.role === 'user'
                        ? m.learning_tutor_you()
                        : partials.has(message.id)
                          ? m.learning_tutor_partial()
                          : m.learning_tutor()}
                    </span>
                    {message.role === 'user' ? (
                      <p className="text-base break-words whitespace-pre-wrap text-soft">{text}</p>
                    ) : (
                      <Markdown
                        streaming={isLoading && message === messages.at(-1)}
                        className="md:prose-base"
                      >
                        {text}
                      </Markdown>
                    )}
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
              <InlineError onRetry={retry}>
                {Object.hasOwn(ERROR_CODES, error.message)
                  ? errorMessage(error)
                  : m.learning_tutor_error()}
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
          {/* Offered, never forced: streaming text does not pull the learner down. */}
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
          <Field label={m.learning_tutor_input()}>
            {(control) => (
              <Textarea
                {...control}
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

function StyleToggle({
  value,
  onChange,
}: {
  value: TutorStyle
  onChange: (value: TutorStyle) => void
}) {
  const options = [
    { id: 'socratic', label: m.learning_tutor_socratic() },
    { id: 'qa', label: m.learning_tutor_qa() },
  ] as const
  return (
    <fieldset>
      <legend className="sr-only">{m.learning_tutor_style()}</legend>
      <div className="flex border border-line-strong">
        {options.map(({ id, label }) => (
          <label
            key={id}
            className="flex h-9 cursor-pointer items-center px-3 text-sm text-muted-foreground transition-colors hover:text-ink has-checked:bg-surface has-checked:text-ink has-focus-visible:outline has-focus-visible:outline-signal"
          >
            <input
              type="radio"
              name="tutor-style"
              className="sr-only"
              value={id}
              checked={value === id}
              onChange={() => onChange(id)}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
