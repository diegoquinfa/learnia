import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useEffect, useState } from 'react'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { courseSchema } from '../lib/course-schema'
import { SaveStatus } from './status'

type ProgramValues = { title: string; description: string }

export function ProgramForm({
  initial,
  onSubmit,
  onDirtyChange,
}: {
  initial: ProgramValues
  onSubmit: (value: ProgramValues) => Promise<unknown>
  onDirtyChange: (dirty: boolean) => void
}) {
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const form = useAppForm({
    defaultValues: initial,
    validationLogic: submitThenChange,
    // Programs share the title and description limits of courses.
    validators: { onDynamic: courseSchema },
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
          <field.TextareaField label={m.studio_field_description()} hint={m.common_optional()} />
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
