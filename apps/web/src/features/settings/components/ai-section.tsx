import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { useId, useState } from 'react'
import type { z } from 'zod'
import {
  aiFormDefaults,
  aiKeySchema,
  COMPATIBLE_APIS,
  CUSTOM_PROVIDER,
  PROVIDERS,
  providerLabel,
} from '#/shared/ai'
import { ModelSuggestions, useModelSuggestions } from '#/shared/ai/model-suggestions'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { aiConfigQuery, type AiConfig } from '../api/settings.queries'
import { InstanceModelForm } from './instance-model-form'

const [openai, anthropic, ...otherProviders] = PROVIDERS
const settingsProviders = [anthropic, openai, ...otherProviders]

export function AiSection() {
  const queryClient = useQueryClient()
  const { data: config } = useSuspenseQuery(aiConfigQuery)
  const { data: me } = useSuspenseQuery(meQuery)
  const [deleted, setDeleted] = useState(false)
  const stored = config.source === 'user'
  const storedAi = stored ? { provider: config.provider, baseUrl: config.baseUrl } : null
  const schema = aiKeySchema(storedAi)
  const listId = useId()

  const applied = (next: AiConfig) => {
    queryClient.setQueryData(aiConfigQuery.queryKey, next)
    // `hasInAppAi` may have changed.
    return queryClient.invalidateQueries(meQuery)
  }
  const save = useMutation({
    mutationFn: (value: z.infer<typeof schema>) => api.put<AiConfig>('/ai/config', value),
    onSuccess: applied,
  })
  const form = useAppForm({
    defaultValues: aiFormDefaults(stored ? config : null, 'anthropic'),
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value, formApi }) => {
      setDeleted(false)
      try {
        await save.mutateAsync(schema.parse(value))
        formApi.reset({ ...value, apiKey: '' })
      } catch {
        // Shown from `save.error`.
      }
    },
  })
  const values = useStore(form.store, (state) => state.values)
  const suggestions = useModelSuggestions('/ai/models', values, storedAi)

  return (
    <div className="flex max-w-prose flex-col gap-8">
      <p className="text-muted-foreground">{m.settings_ai_intro()}</p>
      {stored ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border-y border-line py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="label-mono text-muted-foreground">{m.settings_ai_stored()}</span>
            <span className="break-words">
              {providerLabel(config.provider)}
              {config.baseUrl ? ` (${config.baseUrl})` : ''} / {config.model}{' '}
              <span aria-hidden className="font-mono text-sm">
                ••••
              </span>
            </span>
          </div>
          <ConfirmDialog
            destructive
            trigger={
              <Button variant="destructive" size="sm">
                {m.settings_ai_delete()}
              </Button>
            }
            copy={{
              title: m.settings_ai_delete_title(),
              description: m.settings_ai_delete_body(),
              confirm: m.settings_ai_delete(),
            }}
            onConfirm={async () => {
              const next = await api.delete<AiConfig>('/ai/config')
              save.reset()
              await applied(next)
              setDeleted(true)
            }}
          />
        </div>
      ) : (
        <p>
          {config.source === 'instance'
            ? m.settings_ai_using_instance({
                provider: providerLabel(config.provider),
                model: config.model ?? '',
              })
            : m.settings_ai_none()}
        </p>
      )}
      {config.source === 'instance' && me.user.instanceRole === 'super_admin' ? (
        // Remounted when the shared config changes, so the field shows the saved model.
        <InstanceModelForm key={`${config.provider} ${config.model}`} config={config} />
      ) : null}
      <form
        method="post"
        noValidate
        className="flex max-w-md flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.AppField name="provider">
          {(field) => (
            <field.SelectField
              label={m.settings_ai_provider()}
              options={[
                ...settingsProviders,
                { value: CUSTOM_PROVIDER, label: m.settings_ai_custom() },
              ]}
            />
          )}
        </form.AppField>
        {values.provider === CUSTOM_PROVIDER ? (
          <>
            <form.AppField name="compatible">
              {(field) => (
                <field.SelectField
                  label={m.settings_ai_compatible()}
                  hint={m.settings_ai_compatible_hint()}
                  options={COMPATIBLE_APIS}
                />
              )}
            </form.AppField>
            <form.AppField name="baseUrl">
              {(field) => (
                <field.TextField
                  label={m.settings_ai_base_url()}
                  hint={m.settings_ai_base_url_hint()}
                  type="url"
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                />
              )}
            </form.AppField>
          </>
        ) : null}
        <form.AppField name="apiKey">
          {(field) => (
            <field.TextField
              label={m.settings_ai_key()}
              hint={stored ? m.settings_ai_key_keep_hint() : undefined}
              type="password"
              autoComplete="off"
            />
          )}
        </form.AppField>
        <form.AppField name="model">
          {(field) => (
            <field.TextField
              label={m.settings_ai_model()}
              hint={suggestions.hint}
              list={listId}
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </form.AppField>
        <ModelSuggestions id={listId} suggestions={suggestions} />
        {save.isError ? <InlineError error={save.error} /> : null}
        <div className="flex flex-wrap items-center gap-4">
          <form.AppForm>
            <form.SubmitButton>{stored ? m.common_save() : m.settings_ai_save()}</form.SubmitButton>
          </form.AppForm>
          <p role="status" className="text-sm text-soft">
            {save.isSuccess ? m.settings_saved() : deleted ? m.settings_ai_deleted() : null}
          </p>
        </div>
      </form>
    </div>
  )
}
