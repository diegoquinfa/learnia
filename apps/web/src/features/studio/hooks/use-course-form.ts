import { useStore } from '@tanstack/react-form'
import { useEffect, useState } from 'react'
import { focusInvalid } from '#/shared/ui/focus'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { courseFormSchema, withoutBlanks, type CourseValues } from '../lib/outline-schema'

export type CourseFormOptions = {
  /** Without modules, for a course that already exists: its path saves on its own. */
  initial: Omit<CourseValues, 'modules'>
  onSubmit: (value: CourseValues) => Promise<unknown>
  onDirtyChange: (dirty: boolean) => void
}

export function useCourseForm({ initial, onSubmit, onDirtyChange }: CourseFormOptions) {
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const form = useAppForm({
    defaultValues: { ...initial, modules: [] } as CourseValues,
    validationLogic: submitThenChange,
    validators: { onDynamic: courseFormSchema },
    onSubmitInvalid: () => focusInvalid(document.getElementById('content')),
    onSubmit: async ({ value }) => {
      setError(undefined)
      setSaved(false)
      try {
        const clean = withoutBlanks(courseFormSchema.parse(value))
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
  return { form, error, saved, dirty }
}
