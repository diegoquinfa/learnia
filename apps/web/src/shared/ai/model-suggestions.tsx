import { m } from '@learnia/i18n/messages'
import { useMemo, useState } from 'react'
import { api, errorMessage } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { type AiFormValues, modelListRequest, type StoredAi } from './index'

type ModelsEndpoint = '/ai/models' | '/admin/ai-models'

/** The provider's models for the form's key and URL, plus a hint for the model field. */
export function useModelSuggestions(
  endpoint: ModelsEndpoint,
  values: AiFormValues,
  stored: StoredAi | null,
) {
  const request = modelListRequest(values, stored)
  // Never put a typed API key in a shared query key or cache.
  const revision = useMemo(
    () => Symbol(),
    [endpoint, request?.provider, request?.baseUrl, request?.apiKey],
  )
  const [result, setResult] = useState<{
    revision: symbol
    models?: string[]
    error?: string
  }>()
  const [loading, setLoading] = useState(false)
  const current = result?.revision === revision ? result : undefined
  async function load() {
    if (!request || loading) return
    setLoading(true)
    try {
      const { models } = await api.post<{ models: string[] }>(endpoint, request)
      setResult({ revision, models })
    } catch (error) {
      setResult({ revision, error: errorMessage(error) })
    } finally {
      setLoading(false)
    }
  }
  const hint = !request
    ? m.settings_ai_models_need_key()
    : loading
      ? m.settings_ai_models_loading()
      : current?.error ??
        (current?.models?.length ? m.settings_ai_models_hint() : m.settings_ai_models_manual())
  return { models: current?.models ?? [], hint, load, canLoad: Boolean(request) && !loading }
}

/** Suggestions for the model field; any other ID can still be typed. */
export function ModelSuggestions({
  id,
  suggestions: { models, load, canLoad },
}: {
  id: string
  suggestions: ReturnType<typeof useModelSuggestions>
}) {
  return (
    <div>
      <Button type="button" variant="outline" disabled={!canLoad} onClick={load}>
        {m.settings_ai_models_load()}
      </Button>
      <datalist id={id}>
        {models.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>
    </div>
  )
}
