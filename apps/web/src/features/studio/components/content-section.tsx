import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ApiError, api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'
import { courseQuery, useRefresh, type OutlineModule } from '../api/courses.queries'
import { moveItem, moveLesson, nextPosition } from '../lib/rules'
import { MoveButtons, moveButtonId } from './move-buttons'
import { TitleDialog } from './title-dialog'

type Move = (step: -1 | 1) => void

export function ContentSection({
  courseId,
  modules,
}: {
  courseId: string
  modules: OutlineModule[]
}) {
  const queryClient = useQueryClient()
  const refresh = useRefresh()
  const [announcement, setAnnouncement] = useState('')
  const moved = useRef<string>(null)
  const reorder = useMutation({
    mutationFn: (next: OutlineModule[]) =>
      api.put(`/courses/${courseId}/order`, {
        modules: next.map((mod) => ({
          id: mod.id,
          lessonIds: mod.lessons.map((lesson) => lesson.id),
        })),
      }),
    onError: () => setAnnouncement(''),
    onSettled: refresh,
  })

  // Moving a row in the DOM drops focus; a lesson that changes module is a new row.
  useEffect(() => {
    if (moved.current) document.getElementById(moved.current)?.focus()
    moved.current = null
  }, [modules])

  function apply(next: OutlineModule[], id: string, step: -1 | 1) {
    if (reorder.isPending || next === modules) return
    moved.current = moveButtonId(id, step)
    queryClient.setQueryData(courseQuery(courseId).queryKey, (data) =>
      data ? { ...data, modules: next } : data,
    )
    const home = next.find((mod) => mod.lessons.some((lesson) => lesson.id === id))
    const siblings = home?.lessons ?? next
    const place = {
      position: siblings.findIndex((item) => item.id === id) + 1,
      total: siblings.length,
    }
    setAnnouncement(
      home ? m.studio_moved_in({ ...place, name: home.title }) : m.studio_moved(place),
    )
    reorder.mutate(next)
  }

  const addModule = (
    <TitleDialog
      trigger={
        <Button variant="outline">
          <PlusIcon aria-hidden />
          {m.studio_module_add()}
        </Button>
      }
      title={m.studio_module_add()}
      submitLabel={m.studio_module_add()}
      onSubmit={async (title) => {
        await api.post(`/courses/${courseId}/modules`, {
          title,
          position: nextPosition(modules),
        })
        await refresh()
      }}
    />
  )

  if (modules.length === 0) {
    return (
      <EmptyState title={m.studio_content_empty_title()} action={addModule}>
        {m.studio_content_empty_body()}
      </EmptyState>
    )
  }

  return (
    <div className="flex flex-col items-start gap-8">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {reorder.error instanceof ApiError && reorder.error.status === 400 ? (
        <InlineError>{m.studio_order_changed()}</InlineError>
      ) : reorder.error ? (
        <InlineError error={reorder.error} />
      ) : null}
      <ol className="flex w-full flex-col gap-10">
        {modules.map((mod, index) => (
          <li key={mod.id}>
            <ModuleBlock
              courseId={courseId}
              mod={mod}
              index={index}
              count={modules.length}
              onMove={(step) => apply(moveItem(modules, mod.id, step), mod.id, step)}
              onMoveLesson={(id) => (step) => apply(moveLesson(modules, id, step), id, step)}
            />
          </li>
        ))}
      </ol>
      {addModule}
    </div>
  )
}

function ModuleBlock({
  courseId,
  mod,
  index,
  count,
  onMove,
  onMoveLesson,
}: {
  courseId: string
  mod: OutlineModule
  index: number
  count: number
  onMove: Move
  onMoveLesson: (id: string) => Move
}) {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const path = `/courses/${courseId}/modules/${mod.id}` as const
  return (
    <>
      <div className="flex flex-col gap-2 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="type-heading-sm min-w-0 break-words">
          <span aria-hidden className="label-mono mr-3 text-muted-foreground tabular-nums">
            {String(index + 1).padStart(2, '0')}
          </span>
          {mod.title}
        </h3>
        <div className="-ml-3 flex shrink-0 sm:ml-0">
          <MoveButtons
            id={mod.id}
            name={mod.title}
            isFirst={index === 0}
            isLast={index === count - 1}
            onMove={onMove}
          />
          <TitleDialog
            trigger={
              <Button variant="ghost" size="icon">
                <PencilIcon aria-hidden />
                <span className="sr-only">{m.studio_rename_named({ name: mod.title })}</span>
              </Button>
            }
            title={m.studio_module_rename()}
            initial={mod.title}
            submitLabel={m.common_save()}
            onSubmit={async (title) => {
              await api.patch(path, { title })
              await refresh()
            }}
          />
          <ConfirmDialog
            destructive
            trigger={
              <Button variant="ghost" size="icon">
                <Trash2Icon aria-hidden />
                <span className="sr-only">{m.studio_delete_named({ name: mod.title })}</span>
              </Button>
            }
            copy={{
              title: m.studio_delete_named({ name: mod.title }),
              description: m.studio_module_delete_body({ count: mod.lessons.length }),
              confirm: m.studio_module_delete(),
            }}
            onConfirm={async () => {
              await api.delete(path)
              await refresh()
            }}
          />
        </div>
      </div>
      <ol className={rowsClass}>
        {mod.lessons.map((lesson, position) => (
          <li
            key={lesson.id}
            className="flex flex-col py-2 sm:flex-row sm:items-center sm:gap-4"
          >
            <Link
              to="/studio/courses/$courseId/lessons/$lessonId"
              params={{ courseId, lessonId: lesson.id }}
              className="group flex min-h-11 min-w-0 flex-1 items-center gap-4 text-base text-soft transition-colors hover:text-ink"
            >
              <span
                aria-hidden
                className="label-mono shrink-0 text-muted-foreground tabular-nums"
              >
                {index + 1}.{position + 1}
              </span>
              <span className="min-w-0 break-words">{lesson.title}</span>
              {lesson.quiz ? (
                <span className="label-mono ml-auto shrink-0 text-muted-foreground">
                  {m.common_quiz()}
                </span>
              ) : null}
            </Link>
            <div className="-ml-3 flex shrink-0 sm:ml-0">
              <MoveButtons
                id={lesson.id}
                name={lesson.title}
                isFirst={index === 0 && position === 0}
                isLast={index === count - 1 && position === mod.lessons.length - 1}
                onMove={onMoveLesson(lesson.id)}
              />
              <ConfirmDialog
                destructive
                trigger={
                  <Button variant="ghost" size="icon">
                    <Trash2Icon aria-hidden />
                    <span className="sr-only">
                      {m.studio_delete_named({ name: lesson.title })}
                    </span>
                  </Button>
                }
                copy={{
                  title: m.studio_delete_named({ name: lesson.title }),
                  description: m.studio_lesson_delete_body(),
                  confirm: m.studio_lesson_delete(),
                }}
                onConfirm={async () => {
                  await api.delete(`/courses/${courseId}/lessons/${lesson.id}`)
                  await refresh()
                }}
              />
            </div>
          </li>
        ))}
        <li className="py-2">
          <TitleDialog
            trigger={
              <Button variant="ghost" className="-ml-5">
                <PlusIcon aria-hidden />
                {m.studio_lesson_add()}
                <span className="sr-only">{`: ${mod.title}`}</span>
              </Button>
            }
            title={m.studio_lesson_add()}
            submitLabel={m.studio_lesson_add()}
            onSubmit={async (title) => {
              const lesson = await api.post<{ id: string }>(`${path}/lessons`, {
                title,
                position: nextPosition(mod.lessons),
              })
              await refresh()
              await navigate({
                to: '/studio/courses/$courseId/lessons/$lessonId',
                params: { courseId, lessonId: lesson.id },
              })
            }}
          />
        </li>
      </ol>
    </>
  )
}
