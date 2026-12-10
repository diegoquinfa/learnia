import { useChat } from '@tanstack/ai-react'
import { expect, it, vi } from 'vitest'
import { useAiDraft } from './use-ai-draft'

vi.mock('@tanstack/ai-react', () => ({
  useChat: vi.fn(() => ({ messages: [] })),
}))
vi.mock('react', () => ({ useState: () => ['draft-conversation'] }))
vi.mock('#/shared/api/client', () => ({ errorMessage: vi.fn() }))

it('sends Studio requests with the conversation ID, not the changing run ID', async () => {
  const fetch = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>(
    async () => new Response(),
  )
  vi.stubGlobal('fetch', fetch)
  try {
    useAiDraft({ courseId: 'course-1' })
    const [{ fetcher, threadId }] = vi.mocked(useChat).mock.calls[0]!
    const { signal } = new AbortController()
    for (const runId of ['run-1', 'run-2']) {
      await fetcher!(
        {
          threadId,
          runId,
          messages: [{ id: runId, role: 'user', parts: [{ type: 'text', content: runId }] }],
        },
        { signal },
      )
    }
    expect(fetch.mock.calls.map(([path, init]) => [path, JSON.parse(String(init?.body))])).toEqual(
      ['run-1', 'run-2'].map((content) => [
        '/api/ai/chat',
        {
          mode: 'author',
          courseId: 'course-1',
          threadId: 'draft-conversation',
          messages: [{ role: 'user', content }],
        },
      ]),
    )
  } finally {
    vi.unstubAllGlobals()
  }
})
