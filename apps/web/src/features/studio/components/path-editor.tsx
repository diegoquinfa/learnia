import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { PlusIcon } from 'lucide-react'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { ApiError, api } from '#/shared/api/client'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { PathBranch, PathLine, PathStop } from '#/shared/ui/path'
import { courseQuery, type CourseModule } from '#/features/learning/api/courses.queries'
import { useRefresh } from '../api/courses.queries'
import type { DraftStatus } from '../api/writing.queries'
import { moveItem, moveLesson, nextPosition } from '../lib/rules'
import { MoveButtons } from './move-buttons'
import { RowMenu, focusMoved } from './row-menu'
import { TitleDialog } from './title-dialog'

type Move = (step: -1 | 1) => void

type Pointing = {
  /** Lesson under the pointer or focus, here or on the cover. */
  pointed: string | null
  onPoint: (lessonId: string | null) => void
}

type DraftStatuses = ReadonlyMap<string, DraftStatus>

const DRAFT_LABELS: Record<DraftStatus, () => string> = {
  queued: () => m.writer_status_queued(),
  writing: () => m.writer_status_writing(),
  ready: () => m.writer_status_ready(),
  failed: () => m.writer_status_failed(),
}

export const rowClass = 'grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-4 px-4'

/** The course path open for editing: same line and stops as the page learners see. */
export function PathEditor({
  courseId,
  modules,
  drafts,
  ...pointing
}: {
  courseId: string
  modules: CourseModule[]
  drafts?: DraftStatuses
} & Pointing) {
  const queryClient = useQueryClient()
  const refresh = useRefresh()
  const [announcement, setAnnouncement] = useState('')
  const moved = useRef<{ id: string; step: -1 | 1 }>(null)
  const reorder = useMutation({
    mutationFn: (next: CourseModule[]) =>
      api.put(`/courses/${courseId}/order`, {
        modules: next.map((mod) => ({
          id: mod.id,
          lessonIds: mod.lessons.map((lesson) => lesson.id),
        })),
      }),
    onError: () => setAnnouncement(''),
    onSettled: refresh,
  })

  // A lesson that changes module is a new row.
  useEffect(() => {
    if (!moved.current) return
    focusMoved(moved.current.id, moved.current.step)
    moved.current = null
  }, [modules])

  function apply(next: CourseModule[], id: string, step: -1 | 1) {
    if (reorder.isPending || next === modules) return
    moved.current = { id, step }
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

  const addModule = {
    title: m.studio_module_add(),
    submitLabel: m.studio_module_add(),
    onSubmit: async (title: string) => {
      await api.post(`/courses/${courseId}/modules`, { title, position: nextPosition(modules) })
      await refresh()
    },
  }

  if (modules.length === 0) {
    return (
      <EmptyState
        title={m.studio_content_empty_title()}
        action={
          <TitleDialog
            {...addModule}
            trigger={
              <Button>
                <PlusIcon aria-hidden />
                {m.studio_module_add()}
              </Button>
            }
          />
        }
      >
        {m.studio_content_empty_body()}
      </EmptyState>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {reorder.error instanceof ApiError && reorder.error.status === 400 ? (
        <InlineError>{m.studio_order_changed()}</InlineError>
      ) : reorder.error ? (
        <InlineError error={reorder.error} />
      ) : null}
      <div className="-mx-4">
        <ol>
          {modules.map((mod, index) => (
            <li key={mod.id}>
              <ModuleBlock
                courseId={courseId}
                mod={mod}
                drafts={drafts}
                index={index}
                count={modules.length}
                onMove={(step) => apply(moveItem(modules, mod.id, step), mod.id, step)}
                onMoveLesson={(id) => (step) => apply(moveLesson(modules, id, step), id, step)}
                {...pointing}
              />
            </li>
          ))}
        </ol>
        <TitleDialog
          {...addModule}
          trigger={
            <AddRow last className="mt-6 text-base text-ink">
              {m.studio_module_add()}
            </AddRow>
          }
        />
      </div>
    </div>
  )
}

function ModuleBlock({
  courseId,
  mod,
  drafts,
  index,
  count,
  onMove,
  onMoveLesson,
  pointed,
  onPoint,
}: {
  courseId: string
  mod: CourseModule
  drafts?: DraftStatuses
  index: number
  count: number
  onMove: Move
  onMoveLesson: (id: string) => Move
} & Pointing) {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const path = `/courses/${courseId}/modules/${mod.id}` as const
  const place = {
    id: mod.id,
    name: mod.title,
    isFirst: index === 0,
    isLast: index === count - 1,
    onMove,
  }
  return (
    <>
      <div className={cn(rowClass, index > 0 && 'pt-6')}>
        <span
          aria-hidden
          className="label-mono relative flex items-center justify-center self-stretch text-signal"
        >
          <PathLine className={index === 0 ? 'top-1/2' : '-top-6'} />
          <span className="relative bg-canvas py-2">{String(index + 1).padStart(2, '0')}</span>
        </span>
        <h3 className="type-heading-sm min-w-0 py-4 break-words">{mod.title}</h3>
        <RowActions
          place={place}
          rename={{
            title: m.studio_module_rename(),
            onSubmit: async (title) => {
              await api.patch(path, { title })
              await refresh()
            },
          }}
          remove={{
            description: m.studio_module_delete_body({ count: mod.lessons.length }),
            confirm: m.studio_module_delete(),
            onConfirm: async () => {
              await api.delete(path)
              await refresh()
            },
          }}
        />
      </div>
      {mod.lessons.length > 0 ? (
        <ol>
          {mod.lessons.map((lesson, position) => {
            const lit = pointed === lesson.id
            const draft = drafts?.get(lesson.id)
            return (
              <li
                key={lesson.id}
                className="group transition-colors focus-within:bg-surface hover:bg-surface"
                onMouseEnter={() => onPoint(lesson.id)}
                onMouseLeave={() => onPoint(null)}
                onFocus={() => onPoint(lesson.id)}
                onBlur={() => onPoint(null)}
              >
                <div className={rowClass}>
                  <span
                    aria-hidden
                    className="relative flex items-center justify-center self-stretch"
                  >
                    <PathLine />
                    <PathStop kind="lesson" state={lit ? 'current' : 'todo'} />
                  </span>
                  <Link
                    to="/courses/$courseId/lessons/$lessonId/edit"
                    params={{ courseId, lessonId: lesson.id }}
                    className={cn(
                      'flex min-h-12 min-w-0 items-center gap-2 transition-colors hover:text-ink',
                      lit ? 'text-ink' : 'text-soft',
                    )}
                  >
                    <span aria-hidden className="label-mono w-8 shrink-0 text-faint tabular-nums">
                      {index + 1}.{position + 1}
                    </span>
                    <span className="min-w-0 py-2 break-words">{lesson.title}</span>
                    {draft ? (
                      <span
                        className={cn(
                          'label-mono ml-auto shrink-0 pl-2',
                          draft === 'ready' ? 'text-signal' : 'text-muted-foreground',
                        )}
                      >
                        {DRAFT_LABELS[draft]()}
                      </span>
                    ) : null}
                  </Link>
                  <RowActions
                    place={{
                      id: lesson.id,
                      name: lesson.title,
                      isFirst: index === 0 && position === 0,
                      isLast: index === count - 1 && position === mod.lessons.length - 1,
                      onMove: onMoveLesson(lesson.id),
                    }}
                    remove={{
                      description: m.studio_lesson_delete_body(),
                      confirm: m.studio_lesson_delete(),
                      onConfirm: async () => {
                        await api.delete(`/courses/${courseId}/lessons/${lesson.id}`)
                        await refresh()
                      },
                    }}
                  />
                </div>
                {lesson.quiz ? (
                  <div className={cn(rowClass, 'items-start pb-3 text-sm text-muted-foreground')}>
                    <span aria-hidden className="relative -mb-3 self-stretch">
                      <PathLine />
                    </span>
                    <Link
                      to="/courses/$courseId/lessons/$lessonId/quiz/edit"
                      params={{ courseId, lessonId: lesson.id }}
                      className="flex min-w-0 gap-2 transition-colors hover:text-ink"
                    >
                      <span className="w-8 shrink-0">
                        <PathBranch />
                        <span className="sr-only">{m.common_quiz()}: </span>
                      </span>
                      <span className="min-w-0 break-words">{lesson.quiz.title}</span>
                    </Link>
                    <span className="label-mono pr-3 leading-5 whitespace-nowrap tabular-nums">
                      {lesson.quiz.questionCount === 1
                        ? m.learning_quiz_meta_one()
                        : m.learning_quiz_meta({ count: lesson.quiz.questionCount })}
                    </span>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      ) : null}
      <TitleDialog
        trigger={
          <AddRow>
            {m.studio_lesson_add()}
            <span className="sr-only">{`: ${mod.title}`}</span>
          </AddRow>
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
            to: '/courses/$courseId/lessons/$lessonId/edit',
            params: { courseId, lessonId: lesson.id },
          })
        }}
      />
    </>
  )
}

export function RowActions({
  place,
  ...menu
}: {
  place: ComponentProps<typeof MoveButtons>
} & Pick<ComponentProps<typeof RowMenu>, 'rename' | 'remove'>) {
  return (
    <div className="-mr-3 flex">
      <span className="flex max-sm:hidden">
        <MoveButtons {...place} />
      </span>
      <RowMenu {...place} {...menu} />
    </div>
  )
}

/** The next free stop of the path. */
export function AddRow({
  last = false,
  alone = false,
  className,
  children,
  ...props
}: ComponentProps<'button'> & {
  /** Closes the path. */
  last?: boolean
  /** The path has no other stop yet. */
  alone?: boolean
}) {
  return (
    <button
      type="button"
      className={cn(
        rowClass,
        'min-h-12 w-full cursor-pointer text-left text-sm text-muted-foreground transition-colors enabled:hover:text-ink disabled:cursor-default disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <span aria-hidden className="relative flex items-center justify-center self-stretch">
        {alone ? null : <PathLine className={last ? '-top-6 bottom-1/2' : undefined} />}
        <span className="relative bg-canvas py-1">
          <PlusIcon className="size-4" />
        </span>
      </span>
      <span>{children}</span>
    </button>
  )
}
