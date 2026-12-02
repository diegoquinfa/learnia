import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { COVER_COLORS, CourseCover, type CoverColor } from '#/shared/ui/course-cover'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { courseSchema } from './schemas'

export type CourseValues = {
  title: string
  description: string
  coverColor: CoverColor
}

const COLOR_NAMES: Record<CoverColor, () => string> = {
  ink: () => m.studio_color_ink(),
  signal: () => m.studio_color_signal(),
  sand: () => m.studio_color_sand(),
  moss: () => m.studio_color_moss(),
  clay: () => m.studio_color_clay(),
  ocean: () => m.studio_color_ocean(),
}

export function CourseForm({
  initial,
  submitLabel,
  onSubmit,
  onDirtyChange,
}: {
  initial: CourseValues
  submitLabel: string
  onSubmit: (value: CourseValues) => Promise<unknown>
  onDirtyChange: (dirty: boolean) => void
}) {
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const form = useAppForm({
    defaultValues: initial,
    validationLogic: submitThenChange,
    validators: {
      onDynamic: courseSchema.extend({ coverColor: z.enum(COVER_COLORS) }),
    },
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
  const title = useStore(form.store, (state) => state.values.title)
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  return (
    <form
      method="post"
      noValidate
      className="flex max-w-2xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="title">
        {(field) => <field.TextField label={m.studio_field_title()} autoComplete="off" />}
      </form.AppField>
      <form.AppField name="description">
        {(field) => (
          <field.TextareaField
            label={m.studio_field_description()}
            hint={m.common_optional()}
          />
        )}
      </form.AppField>
      <form.AppField name="coverColor">
        {(field) => (
          <fieldset className="flex flex-col gap-3">
            <legend className="label-mono mb-3 text-muted-foreground">
              {m.studio_field_cover()}
            </legend>
            <div className="flex flex-wrap gap-4">
              {COVER_COLORS.map((color) => (
                <label key={color} className="flex cursor-pointer flex-col gap-2">
                  <input
                    type="radio"
                    name={field.name}
                    value={color}
                    checked={field.state.value === color}
                    onChange={() => field.handleChange(color)}
                    className="peer sr-only"
                  />
                  <CourseCover
                    color={color}
                    title={title || '-'}
                    className="outline-offset-2 outline-ink peer-checked:outline peer-focus-visible:outline peer-focus-visible:outline-signal"
                  />
                  <span className="label-mono text-muted-foreground peer-checked:text-ink">
                    {COLOR_NAMES[color]()}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
      </form.AppField>
      {error ? <InlineError error={error} /> : null}
      <div className="flex items-center gap-4">
        <form.AppForm>
          <form.SubmitButton>{submitLabel}</form.SubmitButton>
        </form.AppForm>
        <SaveStatus dirty={dirty} saved={saved} />
      </div>
    </form>
  )
}

export function SaveStatus({ dirty, saved }: { dirty: boolean; saved: boolean }) {
  return (
    <span role="status" className="label-mono text-muted-foreground">
      {dirty ? m.studio_status_unsaved() : saved ? m.studio_status_saved() : null}
    </span>
  )
}
