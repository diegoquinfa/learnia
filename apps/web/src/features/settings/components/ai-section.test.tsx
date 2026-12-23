import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { AiSection } from './ai-section'

const data = vi.hoisted(() => ({ role: 'super_admin', source: 'instance' }))

vi.mock('#/shared/api/client', () => ({ api: {}, errorMessage: () => 'Error', ApiError: Error }))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: () => ({}),
  useMutation: () => ({ isError: false, isSuccess: false }),
  useSuspenseQuery: ({ queryKey }: { queryKey: readonly string[] }) => ({
    data:
      queryKey[0] === 'me'
        ? { user: { instanceRole: data.role } }
        : { source: data.source, provider: 'openai', baseUrl: null, model: 'shared-model' },
  }),
}))

const html = (role: string, source = 'instance') => {
  Object.assign(data, { role, source })
  return renderToStaticMarkup(<AiSection />)
}

it('lets a super admin change the shared model without typing a key', () => {
  const page = html('super_admin')
  expect(page).toContain('Change model for everyone')
  expect(page).toContain('value="shared-model"')
})

it('does not offer it to other roles or with a personal key', () => {
  expect(html('learner')).not.toContain('Change model for everyone')
  expect(html('super_admin', 'user')).not.toContain('Change model for everyone')
})
