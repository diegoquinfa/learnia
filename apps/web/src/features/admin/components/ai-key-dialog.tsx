import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import {
  aiFormDefaults,
  aiKeySchema,
  COMPATIBLE_APIS,
  CUSTOM_PROVIDER,
  PROVIDERS,
} from '#/shared/ai'
import { ModelSuggestions, useModelSuggestions } from '#/shared/ai/model-suggestions'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { invalidateInstanceAiConfig, type InstanceAiConfig } from '../api/admin.queries'

export function AiKeyDialog({ config }: { config: InstanceAiConfig }) {
  const [open, setOpen] = useState(false)
  const title = config.configured ? m.admin_ai_edit() : m.admin_ai_add()
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={config.configured ? 'outline' : 'primary'}>{title}</Button>
      </DialogTrigger>
      <DialogContent title={title} description={m.admin_ai_form_body()}>
        {/* Mounted only while open, so a typed key never outlives the dialog. */}
        <AiKeyForm config={config} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}

function AiKeyForm({
  config,
  onSaved,
}: {
  config: InstanceAiConfig
  onSaved: () => void
}) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<unknown>()
  const stored = config.configured
    ? { provider: config.provider, baseUrl: config.baseUrl }
    : null
  const schema = aiKeySchema(stored)
  const listId = useId()
  const form = useAppForm({
    defaultValues: aiFormDefaults(config.configured ? config : null, 'openai'),
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        await api.put('/admin/ai-config', schema.parse(value))
      } catch (cause) {
        setError(cause)
        return
      }
      await invalidateInstanceAiConfig(queryClient)
      onSaved()
    },
  })
  const values = useStore(form.store, (state) => state.values)
  const suggestions = useModelSuggestions('/admin/ai-models', values, stored)

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="provider">
        {(field) => (
          <field.SelectField
            label={m.admin_ai_provider()}
            options={[...PROVIDERS, { value: CUSTOM_PROVIDER, label: m.settings_ai_custom() }]}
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
                label={m.admin_ai_base_url()}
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
            label={m.admin_ai_key()}
            hint={
              config.configured ? m.admin_ai_key_keep_hint() : m.admin_ai_key_hint()
            }
            type="password"
            autoComplete="off"
          />
        )}
      </form.AppField>
      <form.AppField name="model">
        {(field) => (
          <field.TextField
            label={m.admin_ai_model()}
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
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{m.common_cancel()}</Button>
        </DialogClose>
        <form.AppForm>
          <form.SubmitButton>{m.common_save()}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
