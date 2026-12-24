import { m } from '@learnia/i18n/messages'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { api } from '#/shared/api/client'
import { cn } from '#/shared/lib/utils'
import { CourseCover } from '#/shared/ui/course-cover'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/shared/ui/dropdown-menu'
import { InlineError } from '#/shared/ui/feedback'
import { PathLine } from '#/shared/ui/path'
import { allCoursesQuery, myCoursesQuery, useRefresh } from '../api/courses.queries'
import { programPath, programQuery, type ProgramDetail } from '../api/programs.queries'
import { moveItem } from '../lib/rules'
import { AddRow, RowActions, rowClass } from './path-editor'
import { focusMoved } from './row-menu'

/** The path of a program: its courses in study order, on the same line as the lessons of a course. */
export function ProgramCourses({
  program,
  isSuperAdmin,
  pointed,
  onPoint,
}: {
  program: ProgramDetail
  isSuperAdmin: boolean
  /** Course under the pointer or focus, here or on the poster. */
  pointed: string | null
  onPoint: (courseId: string | null) => void
}) {
  const { courses } = program
  const queryClient = useQueryClient()
  const refresh = useRefresh()
  const [announcement, setAnnouncement] = useState('')
  const moved = useRef<{ id: string; step: -1 | 1 }>(null)
  const save = useMutation({
    mutationFn: (courseIds: string[]) =>
      api.put<ProgramDetail>(`${programPath(program.id)}/courses`, { courseIds }),
    onError: () => setAnnouncement(''),
    onSettled: refresh,
  })

  useEffect(() => {
    if (!moved.current) return
    focusMoved(moved.current.id, moved.current.step)
    moved.current = null
  }, [courses])

  function move(id: string, step: -1 | 1) {
    const next = moveItem(courses, id, step)
    if (save.isPending || next === courses) return
    moved.current = { id, step }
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
    <div className="flex flex-col gap-6">
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {save.error ? <InlineError error={save.error} /> : null}
      <div className="-mx-4">
        <ol>
          {courses.map((course, index) => (
            <li
              key={course.id}
              className={cn(rowClass, 'transition-colors', pointed === course.id && 'bg-surface')}
              onMouseEnter={() => onPoint(course.id)}
              onMouseLeave={() => onPoint(null)}
              onFocus={() => onPoint(course.id)}
              onBlur={() => onPoint(null)}
            >
              <span
                aria-hidden
                className="label-mono relative flex items-center justify-center self-stretch text-signal"
              >
                <PathLine className={index === 0 ? 'top-1/2' : undefined} />
                <span
                  className={cn(
                    'relative py-2 transition-colors',
                    pointed === course.id ? 'bg-surface' : 'bg-canvas',
                  )}
                >
                  {String(index + 1).padStart(2, '0')}
                </span>
              </span>
              <Link
                to="/courses/$courseId/edit"
                params={{ courseId: course.id }}
                className="flex min-w-0 items-center gap-4 py-3"
              >
                <CourseCover
                  color={course.coverColor}
                  title={course.title}
                  className="max-sm:hidden"
                />
                <span className="min-w-0 py-2 break-words sm:type-heading-sm">{course.title}</span>
              </Link>
              <RowActions
                place={{
                  id: course.id,
                  name: course.title,
                  isFirst: index === 0,
                  isLast: index === courses.length - 1,
                  onMove: (step) => move(course.id, step),
                }}
                remove={{
                  label: m.programs_remove_course(),
                  title: m.programs_remove_course_title({ title: course.title }),
                  description: m.programs_remove_course_body(),
                  confirm: m.programs_remove_course(),
                  onConfirm: () =>
                    save.mutateAsync(courses.flatMap(({ id }) => (id === course.id ? [] : [id]))),
                }}
              />
            </li>
          ))}
        </ol>
        <AddCourse
          isSuperAdmin={isSuperAdmin}
          alone={courses.length === 0}
          onAdd={(id) => {
            if (!save.isPending) save.mutate([...courses.map((course) => course.id), id])
          }}
        />
      </div>
    </div>
  )
}

function AddCourse({
  isSuperAdmin,
  alone,
  onAdd,
}: {
  isSuperAdmin: boolean
  alone: boolean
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
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <AddRow
            last={!alone}
            alone={alone}
            disabled={available.length === 0}
            className={cn('text-base text-ink', !alone && 'mt-6')}
          >
            {m.programs_add_label()}
          </AddRow>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-80 w-(--radix-dropdown-menu-trigger-width) overflow-y-auto"
        >
          {available.map((course) => (
            <DropdownMenuItem key={course.id} onSelect={() => onAdd(course.id)}>
              <CourseCover color={course.coverColor} title={course.title} className="size-7 p-1" />
              <span className="min-w-0 break-words">{course.title}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <p className="max-w-prose pr-4 pl-14 text-sm text-muted-foreground">
        {m.programs_add_hint()}
      </p>
    </>
  )
}
