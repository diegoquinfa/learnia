import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { invalidateInstanceAiConfig } from '#/features/admin/api/admin.queries'
import { aiFormDefaults, aiKeySchema, providerLabel } from '#/shared/ai'
import { ModelSuggestions, useModelSuggestions } from '#/shared/ai/model-suggestions'
import { api } from '#/shared/api/client'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import type { AiConfig } from '../api/settings.queries'

/** Changes the shared model and keeps the instance key: no key is sent. Super admins only. */
export function InstanceModelForm({ config }: { config: AiConfig }) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const stored = { provider: config.provider, baseUrl: config.baseUrl }
  const schema = aiKeySchema(stored)
  const listId = useId()
  const form = useAppForm({
    defaultValues: aiFormDefaults(config, 'openai'),
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      setSaved(false)
      try {
        await api.put('/admin/ai-config', schema.parse(value))
      } catch (cause) {
        setError(cause)
        return
      }
      await invalidateInstanceAiConfig(queryClient)
      setSaved(true)
    },
  })
  const values = useStore(form.store, (state) => state.values)
  const suggestions = useModelSuggestions('/admin/ai-models', values, stored)

  return (
    <form
      method="post"
      noValidate
      className="flex max-w-md flex-col gap-6 border-y border-line py-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="model">
        {(field) => (
          <field.TextField
            label={m.settings_ai_shared_model({ provider: providerLabel(config.provider) })}
            hint={suggestions.hint}
            list={listId}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        )}
      </form.AppField>
      <ModelSuggestions id={listId} suggestions={suggestions} />
      {error ? <InlineError error={error} /> : null}
      <div className="flex flex-wrap items-center gap-4">
        <form.AppForm>
          <form.SubmitButton>{m.settings_ai_shared_save()}</form.SubmitButton>
        </form.AppForm>
        <p role="status" className="text-sm text-soft">
          {saved ? m.settings_saved() : null}
        </p>
      </div>
    </form>
  )
}
