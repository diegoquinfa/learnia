import { useStore } from '@tanstack/react-form'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { COVER_COLORS, type CoverColor } from '#/shared/ui/course-cover'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { courseSchema } from '../lib/course-schema'

export type CourseValues = {
  title: string
  description: string
  coverColor: CoverColor
}

export type CourseFormOptions = {
  initial: CourseValues
  onSubmit: (value: CourseValues) => Promise<unknown>
  onDirtyChange: (dirty: boolean) => void
}

export function useCourseForm({ initial, onSubmit, onDirtyChange }: CourseFormOptions) {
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
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])
  return { form, error, saved, dirty }
}
