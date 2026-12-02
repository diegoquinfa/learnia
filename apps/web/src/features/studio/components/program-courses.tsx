import { m } from '@learnia/i18n/messages'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { rowsClass } from '#/shared/ui/page'
import { Select } from '#/shared/ui/select'
import { allCoursesQuery, myCoursesQuery, useRefresh } from '../api/courses.queries'
import {
  programPath,
  programQuery,
  type ProgramCourse,
  type ProgramDetail,
} from '../api/programs.queries'
import { moveItem } from '../lib/rules'
import { MoveButtons, moveButtonId } from './move-buttons'

export function ProgramCourses({
  program,
  isSuperAdmin,
}: {
  program: ProgramDetail
  isSuperAdmin: boolean
}) {
  const { courses } = program
  const queryClient = useQueryClient()
  const refresh = useRefresh()
  const [announcement, setAnnouncement] = useState('')
  const moved = useRef<string>(null)
  const save = useMutation({
    mutationFn: (courseIds: string[]) =>
      api.put<ProgramDetail>(`${programPath(program.id)}/courses`, { courseIds }),
    onError: () => setAnnouncement(''),
    onSettled: refresh,
  })

  // Moving a row in the DOM drops focus.
  useEffect(() => {
    if (moved.current) document.getElementById(moved.current)?.focus()
    moved.current = null
  }, [courses])

  function move(id: string, step: -1 | 1) {
    const next: ProgramCourse[] = moveItem(courses, id, step)
    if (save.isPending || next === courses) return
    moved.current = moveButtonId(id, step)
    queryClient.setQueryData(programQuery(program.id).queryKey, { ...program, courses: next })
    setAnnouncement(
      m.studio_moved({
        position: next.findIndex((course) => course.id === id) + 1,
        total: next.length,
      }),
    )
    save.mutate(next.map((course) => course.id))
  }

  return (
    <div className="flex flex-col gap-8">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {save.error ? <InlineError error={save.error} /> : null}
      {courses.length === 0 ? (
        <EmptyState title={m.programs_no_courses()} />
      ) : (
        <ol className={rowsClass}>
          {courses.map((course, index) => (
            <li key={course.id} className="flex flex-wrap items-center gap-3 py-4">
              <span aria-hidden className="label-mono text-muted-foreground tabular-nums">
                {String(index + 1).padStart(2, '0')}
              </span>
              <Link
                to="/studio/courses/$courseId"
                params={{ courseId: course.id }}
                className="min-w-0 flex-1 text-base break-words hover:text-signal"
              >
                {course.title}
              </Link>
              <MoveButtons
                id={course.id}
                name={course.title}
                isFirst={index === 0}
                isLast={index === courses.length - 1}
                onMove={(step) => move(course.id, step)}
              />
              <ConfirmDialog
                destructive
                trigger={
                  <Button variant="destructive" size="sm">
                    {m.programs_remove_course()}
                    <span className="sr-only">{`: ${course.title}`}</span>
                  </Button>
                }
                copy={{
                  title: m.programs_remove_course_title({ title: course.title }),
                  description: m.programs_remove_course_body(),
                  confirm: m.programs_remove_course(),
                }}
                onConfirm={() =>
                  save.mutateAsync(courses.flatMap(({ id }) => (id === course.id ? [] : [id])))
                }
              />
            </li>
          ))}
        </ol>
      )}
      <AddCourse
        isSuperAdmin={isSuperAdmin}
        onAdd={(id) => {
          if (!save.isPending) save.mutate([...courses.map((course) => course.id), id])
        }}
      />
    </div>
  )
}

function AddCourse({
  isSuperAdmin,
  onAdd,
}: {
  isSuperAdmin: boolean
  onAdd: (courseId: string) => void
}) {
  const every = useQuery({ ...allCoursesQuery, enabled: isSuperAdmin })
  const mine = useQuery({ ...myCoursesQuery, enabled: !isSuperAdmin })
  const { data, error, refetch } = isSuperAdmin ? every : mine
  if (error) return <InlineError error={error} onRetry={() => void refetch()} />
  // Same rule as the API; a course in another program must leave it first.
  const available = (data?.courses ?? []).filter(
    (course) => course.programId === null && (isSuperAdmin || course.myRole === 'owner'),
  )
  return (
    <div className="flex max-w-2xl flex-col gap-3">
      <Select
        aria-label={m.programs_add_label()}
        placeholder={m.programs_add_label()}
        // Always empty: picking a course adds it right away.
        value={undefined}
        disabled={available.length === 0}
        options={available.map((course) => ({ value: course.id, label: course.title }))}
        onValueChange={onAdd}
      />
      <p className="text-sm text-muted-foreground">{m.programs_add_hint()}</p>
    </div>
  )
}
