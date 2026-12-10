import type { RegistrationMode } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import {
  adminSettingsQuery,
  instanceAiConfigQuery,
  invalidateInstanceAiConfig,
  type AdminSettings,
} from '#/features/admin/api/admin.queries'
import { AdminLayout } from '#/features/admin/components/admin-layout'
import { AiKeyDialog } from '#/features/admin/components/ai-key-dialog'
import { formatDate } from '#/features/admin/lib/labels'
import { providerLabel } from '#/shared/ai'
import { api } from '#/shared/api/client'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError, Skeleton } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { Section } from '#/shared/ui/page'
import { Select } from '#/shared/ui/select'

export const Route = createFileRoute('/_app/admin/')({
  loader: ({ context: { queryClient } }) =>
    Promise.all([
      queryClient.ensureQueryData(adminSettingsQuery),
      queryClient.ensureQueryData(instanceAiConfigQuery),
    ]),
  head: () => pageTitle(m.admin_instance_title()),
  pendingComponent: InstancePending,
  component: InstancePage,
})

function InstancePage() {
  return (
    <AdminLayout title={m.admin_instance_title()}>
      <Section index={1} title={m.admin_registration_title()}>
        <RegistrationForm />
      </Section>
      <Section index={2} title={m.admin_ai_title()}>
        <InstanceAi />
      </Section>
    </AdminLayout>
  )
}

function InstancePending() {
  return (
    <AdminLayout title={m.admin_instance_title()}>
      <span className="sr-only">{m.common_loading()}</span>
      <div aria-busy>
        <Section index={1} title={m.admin_registration_title()}>
          <Skeleton className="h-32 max-w-md" />
        </Section>
        <Section index={2} title={m.admin_ai_title()}>
          <Skeleton className="h-32 max-w-prose" />
        </Section>
      </div>
    </AdminLayout>
  )
}

function RegistrationForm() {
  const queryClient = useQueryClient()
  const { data } = useSuspenseQuery(adminSettingsQuery)
  const [mode, setMode] = useState(data.registrationMode)
  const save = useMutation({
    // Offline must fail now, not queue the change and run it on reconnect.
    networkMode: 'always',
    mutationFn: (registrationMode: RegistrationMode) =>
      api.patch<AdminSettings>('/admin/settings', { registrationMode }),
    onSuccess: (settings) =>
      queryClient.setQueryData(adminSettingsQuery.queryKey, settings),
  })

  return (
    <form
      className="flex max-w-md flex-col items-start gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate(mode)
      }}
    >
      <div className="w-full">
        <Field
          label={m.admin_registration_label()}
          hint={
            mode === 'open'
              ? m.admin_registration_open_hint()
              : m.admin_registration_invite_hint()
          }
        >
          {(control) => (
            <Select
              {...control}
              value={mode}
              onValueChange={(next) => {
                save.reset()
                setMode(next)
              }}
              options={[
                { value: 'invite_only', label: m.admin_registration_invite_only() },
                { value: 'open', label: m.admin_registration_open() },
              ]}
            />
          )}
        </Field>
      </div>
      {save.error ? <InlineError error={save.error} /> : null}
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={save.isPending} aria-busy={save.isPending}>
          {m.common_save()}
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {save.isSuccess ? m.admin_saved() : null}
        </p>
      </div>
    </form>
  )
}

function InstanceAi() {
  const queryClient = useQueryClient()
  const { data: config } = useSuspenseQuery(instanceAiConfigQuery)

  return (
    <div className="flex flex-col items-start gap-6">
      <p className="max-w-prose text-base text-soft">{m.admin_ai_intro()}</p>
      {config.configured ? (
        <dl className="grid w-full grid-cols-2 gap-6 border-y border-line py-6 md:grid-cols-4">
          <Detail
            label={m.admin_ai_provider()}
            value={providerLabel(config.provider ?? '')}
          />
          {config.baseUrl ? (
            <Detail label={m.admin_ai_base_url()} value={config.baseUrl} />
          ) : null}
          <Detail label={m.admin_ai_model()} value={config.model} />
          <Detail label={m.admin_ai_key()} value="••••" />
          <Detail
            label={m.admin_ai_updated()}
            value={config.updatedAt ? formatDate(config.updatedAt) : null}
          />
        </dl>
      ) : (
        <p className="w-full border-y border-line py-6 text-base text-muted-foreground">
          {m.admin_ai_empty()}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <AiKeyDialog config={config} />
        {config.configured ? (
          <ConfirmDialog
            trigger={<Button variant="destructive">{m.admin_ai_delete()}</Button>}
            copy={{
              title: m.admin_ai_delete_title(),
              description: m.admin_ai_delete_body(),
              confirm: m.admin_ai_delete(),
            }}
            onConfirm={async () => {
              await api.delete('/admin/ai-config')
              await invalidateInstanceAiConfig(queryClient)
            }}
          />
        ) : null}
      </div>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <dt className="label-mono text-muted-foreground">{label}</dt>
      <dd className="text-base break-words">{value}</dd>
    </div>
  )
}
