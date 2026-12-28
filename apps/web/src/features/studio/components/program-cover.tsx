import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useEffect, useState } from 'react'
import { CoursePlate } from '#/features/learning/components/course-plate'
import type { Ring } from '#/features/learning/lib/course-rings'
import { InlineError } from '#/shared/ui/feedback'
import { focusInvalid } from '#/shared/ui/focus'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import type { ProgramCourse } from '../api/programs.queries'
import { courseSchema } from '../lib/course-schema'
import { titleArea } from '../lib/title-area'
import { onCover, posterClass } from './cover-editor'
import { SaveStatus } from './status'

type ProgramValues = { title: string; description: string }

/** The program poster: its title and description open for editing around the pile of its courses. */
export function ProgramCover({
  initial,
  onSubmit,
  onDirtyChange,
  ...pile
}: {
  initial: ProgramValues
  onSubmit: (value: ProgramValues) => Promise<unknown>
  onDirtyChange: (dirty: boolean) => void
} & PileProps) {
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const form = useAppForm({
    defaultValues: initial,
    validationLogic: submitThenChange,
    // Programs share the title and description limits of courses.
    validators: { onDynamic: courseSchema },
    onSubmitInvalid: () => focusInvalid(document.getElementById('content')),
    onSubmit: async ({ value }) => {
      setError(undefined)
      setSaved(false)
      try {
        const clean = { ...value, title: value.title.trim() }
        await onSubmit(clean)
        form.reset(clean)
        setSaved(true)
      } catch (caught) {
        setError(caught)
      }
    },
  })
  const dirty = useStore(form.store, (state) => !state.isDefaultValue)
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  return (
    <form
      method="post"
      noValidate
      className={`${posterClass} bg-surface`}
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="title">
        {(field) => (
          <field.TextareaField
            label={m.studio_field_title()}
            {...titleArea}
            className={`type-heading! ${onCover}`}
          />
        )}
      </form.AppField>
      <CoursePile {...pile} />
      <form.AppField name="description">
        {(field) => (
          <field.TextareaField
            label={`${m.studio_field_description()} (${m.common_optional()})`}
            rows={2}
            className={`text-sm ${onCover}`}
          />
        )}
      </form.AppField>
      {error ? <InlineError error={error} /> : null}
      <div className="flex items-center gap-4">
        <form.AppForm>
          <form.SubmitButton>{m.common_save()}</form.SubmitButton>
        </form.AppForm>
        <SaveStatus dirty={dirty} saved={saved} />
      </div>
    </form>
  )
}

type PileProps = {
  courses: Array<Pick<ProgramCourse, 'id' | 'coverColor'>>
  /** Course under the pointer or focus, here or in the list. */
  pointed: string | null
  onPoint: (courseId: string | null) => void
}

const relief = (ring: Ring): Ring[] => Array.from({ length: 9 }, () => ring)

/** One slice of each course's relief, stacked in study order like the spines of a pile of books. */
export function CoursePile({ courses, pointed, onPoint }: PileProps) {
  if (courses.length === 0) return <div className="flex-1" />
  const share = 100 / courses.length
  return (
    <div aria-hidden className="relative min-h-48 flex-1 bg-canvas">
      {courses
        .map((course, index) => ({ course, index }))
        // A fixed DOM order lets each slice slide to its new place.
        .toSorted((a, b) => (a.course.id < b.course.id ? -1 : 1))
        .map(({ course, index }) => (
          <div
            key={course.id}
            className="absolute inset-x-0 animate-in transition-[top,height] duration-500 ease-out fade-in motion-reduce:transition-none"
            style={{ top: `${index * share}%`, height: `${share}%` }}
            onMouseEnter={() => onPoint(course.id)}
            onMouseLeave={() => onPoint(null)}
          >
            <CoursePlate
              course={course}
              rings={relief(pointed === course.id ? 'done' : 'todo')}
              className="size-full border-b border-surface"
              artClassName="top-1/2 left-0 w-full -translate-y-1/2"
            />
          </div>
        ))}
    </div>
  )
}
