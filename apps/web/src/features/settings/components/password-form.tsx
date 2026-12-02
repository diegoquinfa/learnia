import { m } from '@learnia/i18n/messages'
import { useState } from 'react'
import { z } from 'zod'
import { authErrorMessage } from '#/features/auth/lib/auth-error'
import { newPasswordSchema } from '#/features/auth/lib/schemas'
import { authClient } from '#/shared/auth/auth-client'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'

const schema = z
  .object({
    current: z.string().min(1, { error: () => m.auth_error_password_required() }),
    next: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((value) => value.next === value.confirm, {
    path: ['confirm'],
    error: () => m.auth_error_password_mismatch(),
  })

export function PasswordForm({ email }: { email: string }) {
  const [result, setResult] = useState<{ error?: string }>()
  const form = useAppForm({
    defaultValues: { current: '', next: '', confirm: '' },
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value, formApi }) => {
      setResult(undefined)
      try {
        const { error } = await authClient.changePassword({
          currentPassword: value.current,
          newPassword: value.next,
          revokeOtherSessions: true,
        })
        if (error) return setResult({ error: authErrorMessage(error) })
        formApi.reset()
        setResult({})
      } catch {
        setResult({ error: m.common_error_network() })
      }
    },
  })
  return (
    <form
      method="post"
      noValidate
      className="flex max-w-md flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      {/* Tells password managers which account this is. */}
      <input type="hidden" name="username" autoComplete="username" value={email} />
      <form.AppField name="current">
        {(field) => (
          <field.TextField
            label={m.settings_password_current()}
            type="password"
            autoComplete="current-password"
          />
        )}
      </form.AppField>
      <form.AppField name="next">
        {(field) => (
          <field.TextField
            label={m.settings_password_new()}
            hint={m.auth_password_hint()}
            type="password"
            autoComplete="new-password"
          />
        )}
      </form.AppField>
      <form.AppField name="confirm">
        {(field) => (
          <field.TextField
            label={m.auth_password_confirm()}
            hint={m.settings_password_hint()}
            type="password"
            autoComplete="new-password"
          />
        )}
      </form.AppField>
      {result?.error ? <InlineError>{result.error}</InlineError> : null}
      <div className="flex flex-wrap items-center gap-4">
        <form.AppForm>
          <form.SubmitButton>{m.settings_password_submit()}</form.SubmitButton>
        </form.AppForm>
        <p role="status" className="text-sm text-soft">
          {result && !result.error ? m.settings_password_done() : null}
        </p>
      </div>
    </form>
  )
}
