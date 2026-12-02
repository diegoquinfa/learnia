import { m } from '@learnia/i18n/messages'
import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query'
import { useState } from 'react'
import { z } from 'zod'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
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

type AiConfig = {
  source: 'user' | 'instance' | 'none'
  provider: string | null
  model: string | null
}

export const aiConfigQuery = queryOptions({
  queryKey: ['ai-config'],
  queryFn: () => api.get<AiConfig>('/ai/config'),
})

const PROVIDERS = [
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'openrouter', label: 'OpenRouter' },
]

const providerLabel = (value: string | null) =>
  PROVIDERS.find((provider) => provider.value === value)?.label ?? value ?? ''

// Same limits as the API.
const schema = z.object({
  provider: z.string(),
  model: z.string().trim().min(1, { error: () => m.settings_ai_error_model() }).max(120, {
    error: () => m.settings_ai_error_model(),
  }),
  apiKey: z.string().trim().min(8, { error: () => m.settings_ai_error_key() }).max(512, {
    error: () => m.settings_ai_error_key(),
  }),
})

export function AiSection() {
  const queryClient = useQueryClient()
  const { data: config } = useSuspenseQuery(aiConfigQuery)
  const [confirming, setConfirming] = useState(false)
  const stored = config.source === 'user'

  const applied = (next: AiConfig) => {
    queryClient.setQueryData(aiConfigQuery.queryKey, next)
    // `hasInAppAi` may have changed.
    return queryClient.invalidateQueries(meQuery)
  }
  const save = useMutation({
    mutationFn: (value: z.infer<typeof schema>) => api.put<AiConfig>('/ai/config', value),
    onSuccess: applied,
  })
  const remove = useMutation({
    mutationFn: () => api.delete<AiConfig>('/ai/config'),
    onSuccess: async (next) => {
      save.reset()
      setConfirming(false)
      await applied(next)
    },
  })
  const form = useAppForm({
    defaultValues: {
      provider: (stored && config.provider) || 'anthropic',
      model: (stored && config.model) || '',
      apiKey: '',
    },
    validationLogic: submitThenChange,
    validators: { onDynamic: schema },
    onSubmit: async ({ value, formApi }) => {
      remove.reset()
      try {
        await save.mutateAsync(schema.parse(value))
        formApi.reset({ ...value, apiKey: '' })
      } catch {
        // Shown from `save.error`.
      }
    },
  })

  return (
    <div className="flex max-w-prose flex-col gap-8">
      <p className="text-muted-foreground">{m.settings_ai_intro()}</p>
      {stored ? (
        <div className="flex flex-wrap items-center justify-between gap-4 border-y border-line py-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="label-mono text-muted-foreground">
              {m.settings_ai_stored()}
            </span>
            <span className="break-words">
              {providerLabel(config.provider)} / {config.model}{' '}
              <span aria-hidden className="font-mono text-sm">
                ••••
              </span>
            </span>
          </div>
          <Dialog open={confirming} onOpenChange={setConfirming}>
            <DialogTrigger asChild>
              <Button variant="destructive" size="sm">
                {m.settings_ai_delete()}
              </Button>
            </DialogTrigger>
            <DialogContent
              title={m.settings_ai_delete_title()}
              description={m.settings_ai_delete_body()}
            >
              {remove.isError ? <InlineError error={remove.error} /> : null}
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">{m.common_cancel()}</Button>
                </DialogClose>
                <Button
                  variant="destructive"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  {m.settings_ai_delete()}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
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
            <field.SelectField label={m.settings_ai_provider()} options={PROVIDERS} />
          )}
        </form.AppField>
        <form.AppField name="model">
          {(field) => (
            <field.TextField
              label={m.settings_ai_model()}
              hint={m.settings_ai_model_hint()}
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </form.AppField>
        <form.AppField name="apiKey">
          {(field) => (
            <field.TextField
              label={m.settings_ai_key()}
              hint={stored ? m.settings_ai_key_replace_hint() : undefined}
              type="password"
              autoComplete="off"
            />
          )}
        </form.AppField>
        {save.isError ? <InlineError error={save.error} /> : null}
        <div className="flex flex-wrap items-center gap-4">
          <form.AppForm>
            <form.SubmitButton>
              {stored ? m.settings_ai_replace() : m.settings_ai_save()}
            </form.SubmitButton>
          </form.AppForm>
          <p role="status" className="text-sm text-soft">
            {save.isSuccess
              ? m.settings_saved()
              : remove.isSuccess
                ? m.settings_ai_deleted()
                : null}
          </p>
        </div>
      </form>
    </div>
  )
}
