import { ERROR_CODES } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { z } from 'zod'
import { ApiError, errorMessage } from '#/shared/api/client'
import { loadMe, meQuery } from '#/shared/auth/session'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { acceptInvite, inviteQuery, isUnusableInvite } from '../api/auth.queries'
import { openJoined } from '../lib/invite-navigation'
import { emailSchema, nameSchema, newPasswordSchema } from '../lib/schemas'

const schema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
})

export function InviteRegisterForm({ token }: { token: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [error, setError] = useState<string>()
  const form = useAppForm({
    defaultValues: { name: '', email: '', password: '' },
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        // Signed in from another tab: the API would join that account instead.
        queryClient.removeQueries(meQuery)
        if (await loadMe(queryClient)) {
          await router.invalidate()
          return
        }
        const { courseId } = await acceptInvite(token, {
          ...value,
          name: value.name.trim(),
        })
        openJoined(courseId)
      } catch (cause) {
        if (isUnusableInvite(cause)) {
          await queryClient.invalidateQueries(inviteQuery(token))
        } else if (
          cause instanceof ApiError &&
          cause.code === ERROR_CODES.INVITE_REQUIRES_NEW_ACCOUNT
        ) {
          // A session appeared after the check above: show the signed-in explanation.
          queryClient.removeQueries(meQuery)
          await router.invalidate()
        } else if (
          cause instanceof ApiError &&
          cause.code === ERROR_CODES.VALIDATION_ERROR
        ) {
          // The API answers the same for every rejected sign-up, including a taken email.
          setError(m.auth_invite_register_failed())
        } else setError(errorMessage(cause))
      }
    },
  })

  return (
    <>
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
          <form.SubmitButton>{m.auth_invite_register()}</form.SubmitButton>
        </form.AppForm>
      </form>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        {m.auth_invite_have_account()}
        <Button asChild variant="link" size="inline">
          <Link to="/login" search={{ redirect: `/invite/${encodeURIComponent(token)}` }}>
            {m.auth_invite_sign_in()}
          </Link>
        </Button>
      </p>
    </>
  )
}
