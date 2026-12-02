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
import { emailSchema } from './schemas'

const schema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: () => m.auth_error_password_required() }),
})

export function LoginPage({
  search,
  canRegister,
}: {
  search: SignedOutSearch
  canRegister: boolean
}) {
  // An MCP client sent the user here with a signed authorization query.
  const isOAuth = Boolean(search.sig)
  const [error, setError] = useState<string>()
  const form = useAppForm({
    defaultValues: { email: '', password: '' },
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        const result = await authClient.signIn.email(value)
        if (result.error) {
          setError(authErrorMessage(result.error))
          return
        }
        // Better Auth answers an OAuth login with the next step and its client follows it.
        if (!isOAuth) window.location.assign(safeRedirect(search.redirect))
      } catch {
        setError(m.common_error_network())
      }
    },
  })

  return (
    <AuthLayout
      title={m.auth_login_title()}
      intro={
        isOAuth
          ? m.auth_login_oauth_intro()
          : canRegister
            ? m.auth_login_intro_open()
            : m.auth_login_intro()
      }
    >
      {/* method=post: a submit before hydration must not put the password in the URL */}
      <form
        method="post"
        noValidate
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.AppField name="email">
          {(field) => (
            <field.TextField label={m.auth_email()} type="email" autoComplete="email" />
          )}
        </form.AppField>
        <form.AppField name="password">
          {(field) => (
            <field.TextField
              label={m.auth_password()}
              type="password"
              autoComplete="current-password"
            />
          )}
        </form.AppField>
        {error ? <InlineError>{error}</InlineError> : null}
        <form.AppForm>
          <form.SubmitButton>{m.auth_login_submit()}</form.SubmitButton>
        </form.AppForm>
      </form>
      {canRegister ? (
        <p className="mt-6 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
          {m.auth_register_no_account()}
          <Button asChild variant="link" size="inline">
            <Link to="/register" search={search}>
              {m.auth_register_link()}
            </Link>
          </Button>
        </p>
      ) : null}
    </AuthLayout>
  )
}
