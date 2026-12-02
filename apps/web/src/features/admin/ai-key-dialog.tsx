import { m } from '@learnia/i18n/messages'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { z } from 'zod'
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
import type { InstanceAiConfig } from './queries'

const PROVIDERS = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'openrouter', label: 'OpenRouter' },
]

export function providerLabel(provider: string): string {
  return PROVIDERS.find(({ value }) => value === provider)?.label ?? provider
}

// Limits of the API's `upsertAiConfigBodySchema`.
const schema = z.object({
  provider: z.string(),
  model: z
    .string()
    .trim()
    .min(1, { error: () => m.admin_error_model() })
    .max(120, { error: () => m.admin_error_model() }),
  apiKey: z
    .string()
    .trim()
    .min(8, { error: () => m.admin_error_key() })
    .max(512, { error: () => m.admin_error_key() }),
})

export function AiKeyDialog({ config }: { config: InstanceAiConfig }) {
  const [open, setOpen] = useState(false)
  const title = config.configured ? m.admin_ai_replace() : m.admin_ai_add()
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
  const form = useAppForm({
    defaultValues: {
      provider: config.provider ?? 'openai',
      model: config.model ?? '',
      apiKey: '',
    },
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      setError(undefined)
      try {
        await api.put('/admin/ai-config', value)
      } catch (cause) {
        setError(cause)
        return
      }
      // The key also decides `hasInAppAi` and every effective AI config.
      await queryClient.invalidateQueries()
      onSaved()
    },
  })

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
          <field.SelectField label={m.admin_ai_provider()} options={PROVIDERS} />
        )}
      </form.AppField>
      <form.AppField name="model">
        {(field) => (
          <field.TextField
            label={m.admin_ai_model()}
            hint={m.admin_ai_model_hint()}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
        )}
      </form.AppField>
      <form.AppField name="apiKey">
        {(field) => (
          <field.TextField
            label={m.admin_ai_key()}
            hint={m.admin_ai_key_hint()}
            type="password"
            autoComplete="off"
          />
        )}
      </form.AppField>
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
