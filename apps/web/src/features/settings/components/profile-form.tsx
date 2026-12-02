import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { z } from 'zod'
import { authErrorMessage } from '#/features/auth/lib/auth-error'
import { nameSchema } from '#/features/auth/lib/schemas'
import { authClient } from '#/shared/auth/auth-client'
import { meQuery, type Me } from '#/shared/auth/session'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { Input } from '#/shared/ui/input'

export function ProfileForm({ user }: { user: Me['user'] }) {
  const queryClient = useQueryClient()
  const [result, setResult] = useState<{ error?: string }>()
  const form = useAppForm({
    defaultValues: { name: user.name },
    validationLogic: submitThenChange,
    validators: { onDynamic: z.object({ name: nameSchema }) },
    onSubmit: async ({ value }) => {
      setResult(undefined)
      try {
        const { error } = await authClient.updateUser({ name: value.name.trim() })
        if (error) return setResult({ error: authErrorMessage(error) })
        await queryClient.invalidateQueries(meQuery)
        setResult({})
      } catch {
        setResult({ error: m.common_error_network() })
      }
    },
  })
  return (
    <form
      noValidate
      className="flex max-w-md flex-col items-stretch gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="name">
        {(field) => <field.TextField label={m.auth_name()} autoComplete="name" />}
      </form.AppField>
      <Field label={m.auth_email()}>
        {(control) => <Input {...control} value={user.email} disabled />}
      </Field>
      {result?.error ? <InlineError>{result.error}</InlineError> : null}
      <div className="flex items-center gap-4">
        <form.AppForm>
          <form.SubmitButton>{m.common_save()}</form.SubmitButton>
        </form.AppForm>
        <p role="status" className="text-sm text-soft">
          {result && !result.error ? m.settings_saved() : null}
        </p>
      </div>
    </form>
  )
}
