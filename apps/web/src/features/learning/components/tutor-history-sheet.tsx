import { m } from '@learnia/i18n/messages'
import { getLocale } from '@learnia/i18n/runtime'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronRightIcon,
  HistoryIcon,
  PlayIcon,
  SparklesIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '#/shared/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '#/shared/ui/dialog'
import { InlineError, Skeleton } from '#/shared/ui/feedback'
import { Markdown } from '#/shared/ui/markdown'
import { rowsClass } from '#/shared/ui/page'
import {
  archivedThreadQuery,
  tutorHistoryQuery,
  type TutorHistoryItem,
} from '../api/tutor-thread.queries'
import { threadToMessages } from '../hooks/use-tutor-thread'
import { exerciseToNoteMarkdown, parsePracticeExercises } from '../lib/tutor-practice'

export const conversationDate = (iso: string) =>
  new Intl.DateTimeFormat(getLocale(), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso))

/** Earlier conversations of this lesson: a list, then one of them read-only. */
export function TutorHistorySheet({
  courseId,
  lessonId,
  onContinue,
  footer,
}: {
  courseId: string
  lessonId: string
  /** Actions over the whole history, below the list. */
  footer?: ReactNode
  /** Continues an earlier conversation in the panel; rejects when it could not. */
  onContinue: (item: TutorHistoryItem) => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState<TutorHistoryItem | null>(null)
  const history = useQuery({ ...tutorHistoryQuery(courseId, lessonId), enabled: open })

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setSelected(null)
      }}
    >
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground hover:bg-surface hover:text-ink"
          title={m.learning_tutor_history()}
        >
          <HistoryIcon aria-hidden />
          <span className="sr-only">{m.learning_tutor_history()}</span>
        </Button>
      </SheetTrigger>
      <SheetContent
        title={m.learning_tutor_history()}
        description={m.learning_tutor_history_description()}
      >
        {selected ? (
          <ArchivedConversation
            courseId={courseId}
            lessonId={lessonId}
            item={selected}
            onBack={() => setSelected(null)}
            onContinue={async () => {
              await onContinue(selected)
              setOpen(false)
              setSelected(null)
            }}
          />
        ) : history.error ? (
          <InlineError error={history.error} onRetry={() => void history.refetch()} />
        ) : !history.data ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : history.data.threads.length === 0 ? (
          <p className="border-y border-line py-6 text-sm text-muted-foreground">
            {m.learning_tutor_history_empty()}
          </p>
        ) : (
          <ul className={rowsClass}>
            {history.data.threads.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="group flex w-full items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-surface focus-visible:outline focus-visible:outline-signal"
                  onClick={() => setSelected(item)}
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="line-clamp-2 text-base text-ink">
                      {item.preview ?? m.learning_tutor_history_untitled()}
                    </span>
                    <span className="label-mono text-muted-foreground">
                      {conversationDate(item.createdAt)}
                      <span aria-hidden className="text-faint">
                        {' / '}
                      </span>
                      {m.learning_tutor_history_messages({ count: item.messageCount })}
                    </span>
                  </span>
                  <ArrowRightIcon
                    aria-hidden
                    className="size-4 shrink-0 text-faint transition-transform duration-300 ease-out-expo group-hover:translate-x-0.5 group-hover:text-ink"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
        {selected ? null : footer}
      </SheetContent>
    </Sheet>
  )
}

/** One earlier conversation as it was saved, with the option to continue it. */
function ArchivedConversation({
  courseId,
  lessonId,
  item,
  onBack,
  onContinue,
}: {
  courseId: string
  lessonId: string
  item: TutorHistoryItem
  onBack: () => void
  onContinue: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<unknown>(undefined)
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col items-start gap-2">
        <Button variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={onBack}>
          <ArrowLeftIcon aria-hidden />
          {m.learning_tutor_history_back()}
        </Button>
        <span className="label-mono text-muted-foreground">{conversationDate(item.createdAt)}</span>
      </div>
      <div className="flex flex-col items-start gap-2 border-y border-line py-3">
        <Button
          size="sm"
          disabled={busy}
          aria-busy={busy}
          onClick={async () => {
            setBusy(true)
            setFailure(undefined)
            try {
              await onContinue()
            } catch (error) {
              setFailure(error)
            } finally {
              setBusy(false)
            }
          }}
        >
          <PlayIcon aria-hidden />
          {m.learning_tutor_history_continue()}
        </Button>
        <p className="text-sm text-muted-foreground">{m.learning_tutor_history_continue_note()}</p>
        {failure ? <InlineError error={failure} /> : null}
      </div>
      <ArchivedMessages courseId={courseId} lessonId={lessonId} threadId={item.id} />
    </div>
  )
}

/** An earlier conversation's messages, read-only: nothing here sends or changes it. */
export function ArchivedMessages({
  courseId,
  lessonId,
  threadId,
}: {
  courseId: string
  lessonId: string
  threadId: string
}) {
  const conversation = useQuery(archivedThreadQuery(courseId, lessonId, threadId))
  const thread = conversation.data?.thread ?? null
  if (conversation.error) {
    return <InlineError error={conversation.error} onRetry={() => void conversation.refetch()} />
  }
  if (!conversation.data) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="ml-auto h-12 w-3/4" />
        <Skeleton className="h-24" />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-6">
      {thread?.hasMore ? (
        <p className="text-sm text-muted-foreground">{m.learning_tutor_history_older()}</p>
      ) : null}
      {threadToMessages(thread).map((message) => {
        const text = message.parts[0].content
        if (message.role === 'user') {
          return (
            <div
              key={message.id}
              className="flex max-w-[85%] flex-col self-end border-r border-line-strong bg-surface px-3 py-2"
            >
              <span className="sr-only">{m.learning_tutor_you()}</span>
              <p className="text-base break-words whitespace-pre-wrap text-ink">{text}</p>
            </div>
          )
        }
        // Practice cards were interactive in their turn; here they read like a saved note.
        const prose = parsePracticeExercises(text, message.id)
          .map((segment) =>
            segment.kind === 'text' ? segment.text : exerciseToNoteMarkdown(segment.exercise),
          )
          .join('\n\n')
        return (
          <div key={message.id} className="flex flex-col gap-2">
            <span className="label-mono flex items-center gap-2 text-muted-foreground">
              <SparklesIcon aria-hidden className="size-3 text-signal" />
              {m.learning_tutor()}
            </span>
            <Markdown>{prose}</Markdown>
          </div>
        )
      })}
    </div>
  )
}

/** The earlier conversation a fresh one continues, named above the new turns. */
export function ContinuedConversation({
  courseId,
  lessonId,
  item,
}: {
  courseId: string
  lessonId: string
  item: TutorHistoryItem
}) {
  return (
    // The full earlier text stays readable here; the model only gets its summary.
    <details className="group border-l border-signal pl-3">
      <summary className="flex cursor-pointer list-none flex-col gap-1 outline-none focus-visible:outline focus-visible:outline-signal">
        <span className="label-mono flex items-center gap-2 text-muted-foreground">
          <ChevronRightIcon
            aria-hidden
            className="size-3 transition-transform group-open:rotate-90"
          />
          {m.learning_tutor_continued({ date: conversationDate(item.createdAt) })}
        </span>
        <span className="line-clamp-2 text-sm text-soft">
          {item.preview ?? m.learning_tutor_history_untitled()}
        </span>
      </summary>
      <div className="pt-4">
        <ArchivedMessages courseId={courseId} lessonId={lessonId} threadId={item.id} />
      </div>
    </details>
  )
}
