import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { authClient } from '#/shared/auth/auth-client'
import type { SignedOutSearch } from '#/shared/auth/session'
import { safeRedirect } from '#/shared/lib/safe-redirect'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { authErrorMessage } from './auth-error'
import { AuthLayout } from './auth-layout'
import { emailSchema, nameSchema, newPasswordSchema } from './schemas'

const schema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
})

export function RegisterPage({ search }: { search: SignedOutSearch }) {
  const [error, setError] = useState<string>()
  const form = useAppForm({
    defaultValues: { name: '', email: '', password: '' },
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        const result = await authClient.signUp.email({
          ...value,
          name: value.name.trim(),
        })
        if (result.error) {
          setError(authErrorMessage(result.error))
          return
        }
        // With an OAuth query, Better Auth's client follows the next step by itself.
        if (!search.sig) window.location.assign(safeRedirect(search.redirect))
      } catch {
        setError(m.common_error_network())
      }
    },
  })

  return (
    <AuthLayout
      title={m.auth_register_title()}
      intro={search.sig ? m.auth_login_oauth_intro() : m.auth_register_intro()}
    >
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
        {error ? <InlineError>{error}</InlineError> : null}
        <form.AppForm>
          <form.SubmitButton>{m.auth_register_submit()}</form.SubmitButton>
        </form.AppForm>
      </form>
      <p className="mt-6 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        {m.auth_invite_have_account()}
        <Button asChild variant="link" size="inline">
          <Link to="/login" search={search}>
            {m.auth_invite_sign_in_plain()}
          </Link>
        </Button>
      </p>
    </AuthLayout>
  )
}

export function RegistrationClosedPage({ search }: { search: SignedOutSearch }) {
  return (
    <AuthLayout
      title={m.auth_register_closed_title()}
      intro={m.auth_register_closed_body()}
    >
      <Button asChild variant="outline">
        <Link to="/login" search={search}>
          {m.auth_invite_sign_in_plain()}
        </Link>
      </Button>
    </AuthLayout>
  )
}
