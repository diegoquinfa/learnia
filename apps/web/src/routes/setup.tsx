import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { AuthLayout } from '#/features/auth/components/auth-layout'
import { authErrorMessage } from '#/features/auth/lib/auth-error'
import { emailSchema, nameSchema, newPasswordSchema } from '#/features/auth/lib/schemas'
import { authClient } from '#/shared/auth/auth-client'
import { requireBootstrap } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'

export const Route = createFileRoute('/setup')({
  beforeLoad: ({ context }) => requireBootstrap(context.queryClient, 'setup'),
  head: () => pageTitle(m.auth_setup_title()),
  component: SetupPage,
})

const schema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ['confirm'],
    error: () => m.auth_error_password_mismatch(),
  })

function SetupPage() {
  const [error, setError] = useState<string>()
  const form = useAppForm({
    defaultValues: { name: '', email: '', password: '', confirm: '' },
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        const result = await authClient.signUp.email({
          name: value.name.trim(),
          email: value.email,
          password: value.password,
        })
        if (result.error) setError(authErrorMessage(result.error))
        else window.location.assign('/')
      } catch {
        setError(m.common_error_network())
      }
    },
  })

  return (
    <AuthLayout title={m.auth_setup_title()} intro={m.auth_setup_intro()}>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.AppField name="name">
          {(field) => <field.TextField label={m.auth_name()} autoComplete="name" />}
        </form.AppField>
        <form.AppField name="email">
          {(field) => (
            <field.TextField label={m.auth_email()} type="email" autoComplete="email" />
          )}
        </form.AppField>
        <form.AppField name="password">
          {(field) => (
            <field.TextField
              label={m.auth_password()}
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
              type="password"
              autoComplete="new-password"
            />
          )}
        </form.AppField>
        {error ? <InlineError>{error}</InlineError> : null}
        <form.AppForm>
          <form.SubmitButton>{m.auth_setup_submit()}</form.SubmitButton>
        </form.AppForm>
      </form>
    </AuthLayout>
  )
}
