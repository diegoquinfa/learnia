import { MAX_BRIEF } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { SparklesIcon } from 'lucide-react'
import { useState } from 'react'
import type { CourseModule } from '#/features/learning/api/courses.queries'
import { ApiError, api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError, Progress } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { focusStatic } from '#/shared/ui/focus'
import { Textarea } from '#/shared/ui/input'
import { useRefresh } from '../api/courses.queries'
import { studioKeys } from '../api/studio.keys'
import { draftPath, writingPath, writingQuery, type Writing } from '../api/writing.queries'
import { writingState } from '../lib/writing'

/** Writes every empty lesson in the background, and publishes the drafts once reviewed. */
export function CourseWriter({
  courseId,
  brief,
  modules,
  hasAi,
}: {
  courseId: string
  brief: string
  modules: CourseModule[]
  hasAi: boolean
}) {
  const queryClient = useQueryClient()
  const refresh = useRefresh()
  const { data } = useQuery(writingQuery(courseId))
  /** What the author is typing. Without it, the field follows the saved brief. */
  const [edited, setEdited] = useState<string | null>(null)
  const text = edited ?? brief
  const show = (next: Writing) => {
    // The drafts of its lessons share the prefix: one read a moment ago may say there is none.
    queryClient.removeQueries({ queryKey: studioKeys.writing(courseId), type: 'inactive' })
    queryClient.setQueryData(writingQuery(courseId).queryKey, next)
  }

  const save = useMutation({
    mutationFn: async () => {
      await api.patch(`/courses/${courseId}`, { brief: text })
      await refresh()
      setEdited((now) => (now === text ? null : now))
    },
  })
  const stop = useMutation({
    mutationFn: () => api.delete<Writing>(writingPath(courseId)),
    onSuccess: show,
  })

  if (!data) return null
  const { toWrite, pending, ready, failed, publishable } = writingState(modules, data)
  const canWrite = hasAi && data.available && toWrite.length > 0
  if (!canWrite && pending.length + ready.length + failed.length === 0) return null
  const changed = text.trim() !== brief
  const isWriting = pending.length > 0

  return (
    <section className="flex flex-col gap-5 border border-line bg-raised p-5 md:p-6">
      <h2 className="type-heading-sm flex items-center gap-2">
        <SparklesIcon aria-hidden className="size-4 text-signal" />
        {m.writer_title()}
      </h2>
      {canWrite && !isWriting ? (
        <form
          method="post"
          className="flex flex-col items-start gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (changed && !save.isPending) save.mutate()
          }}
        >
          <div className="w-full">
            <Field label={m.writer_brief()} hint={m.writer_brief_hint()}>
              {(control) => (
                <Textarea
                  {...control}
                  className="min-h-24"
                  maxLength={MAX_BRIEF}
                  value={text}
                  onChange={({ target }) => setEdited(target.value === brief ? null : target.value)}
                />
              )}
            </Field>
          </div>
          {save.isError ? <InlineError error={save.error} /> : null}
          {changed ? (
            <Button type="submit" variant="outline" size="sm" disabled={save.isPending}>
              {m.writer_brief_save()}
            </Button>
          ) : null}
        </form>
      ) : null}
      <div role="status" className="flex flex-col gap-3 text-sm text-muted-foreground empty:hidden">
        {isWriting ? (
          <>
            <Progress
              label={m.writer_progress()}
              value={ready.length + failed.length}
              max={pending.length + ready.length + failed.length}
            />
            <p>{m.writer_busy()}</p>
          </>
        ) : null}
        {ready.length > 0 ? (
          <p>
            {ready.length === 1 ? m.writer_ready_one() : m.writer_ready({ count: ready.length })}
          </p>
        ) : null}
        {failed.length > 0 ? (
          <p>
            {failed.length === 1
              ? m.writer_failed_one()
              : m.writer_failed({ count: failed.length })}
          </p>
        ) : null}
      </div>
      {stop.isError ? <InlineError error={stop.error} /> : null}
      <div className="flex flex-wrap gap-3 empty:hidden">
        {isWriting ? (
          <Button
            variant="outline"
            disabled={stop.isPending}
            onClick={(event) => {
              focusStatic(event.currentTarget.closest('section'))
              stop.mutate()
            }}
          >
            {m.writer_stop()}
          </Button>
        ) : canWrite ? (
          <ConfirmDialog
            trigger={<Button variant="outline">{writeLabel(toWrite.length)}</Button>}
            copy={{
              title: writeLabel(toWrite.length),
              description: m.writer_start_body({ requests: toWrite.length * 2 }),
              confirm: writeLabel(toWrite.length),
            }}
            onConfirm={async () => {
              if (changed) await save.mutateAsync()
              show(await api.post<Writing>(writingPath(courseId)))
            }}
          />
        ) : null}
        {publishable.length > 0 && !isWriting ? (
          <ConfirmDialog
            trigger={<Button variant="outline">{publishLabel(publishable.length)}</Button>}
            copy={{
              title: m.writer_publish_title(),
              description: m.writer_publish_body(),
              confirm: publishLabel(publishable.length),
            }}
            onConfirm={async () => {
              try {
                // One by one: each lesson is a small request, whatever the size of the course.
                for (const { id } of publishable) {
                  await api
                    .post(`${draftPath(courseId, id)}/accept`, {})
                    .catch((error: unknown) => {
                      // Someone else wrote or published it meanwhile: the rest still go.
                      const isSettled =
                        error instanceof ApiError && (error.status === 404 || error.status === 409)
                      if (!isSettled) throw error
                    })
                }
              } finally {
                await refresh()
              }
            }}
          />
        ) : null}
      </div>
    </section>
  )
}

const writeLabel = (count: number) =>
  count === 1 ? m.writer_start_one() : m.writer_start({ count })
const publishLabel = (count: number) =>
  count === 1 ? m.writer_publish_one() : m.writer_publish({ count })
