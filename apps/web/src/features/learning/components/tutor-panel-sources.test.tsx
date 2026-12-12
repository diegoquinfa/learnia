import { projectLesson, TUTOR_FOCUS_HEADER, type TutorFocus } from '@learnia/domain'
import { ChatClient } from '@tanstack/ai-client'
import { expect, it, vi } from 'vitest'
import { chat, chatOptions, remount, render, say, type, type Node } from './tutor-panel.harness'

vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useState: vi.fn(),
  useEffect: vi.fn(),
  useRef: vi.fn(),
}))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useQueryClient: vi.fn(),
}))
vi.mock('@tanstack/ai-react', () => ({ useChat: vi.fn() }))
vi.mock('#/shared/ui/markdown', () => ({ Markdown: () => null }))
vi.mock('#/shared/api/client', () => ({ errorMessage: (error: Error) => error.message }))

const projection = projectLesson(
  'Intro.\n\n## The three forms\n\nI am a student. She is a doctor.\n\nThey are friends.',
)
const { revision } = projection
const selection: TutorFocus = {
  kind: 'selection',
  revision,
  section: 1,
  block: 0,
  start: 16,
  end: 32,
}
const viewport: TutorFocus = { kind: 'viewport', revision, section: 1 }
const action = (kind: 'explain' | 'example' | 'ask', focus: TutorFocus = selection) => ({
  kind,
  focus,
})

const submit = (view: ReturnType<typeof render>) =>
  (
    view.all.find((node) => typeof node.props.onSubmit === 'function')!.props.onSubmit as (
      event: object,
    ) => void
  )({ preventDefault: vi.fn() })

const sources = { projection, viewport }

it('opens without sending and labels the reading position as the default focus', () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const view = render({ ...sources, open: false })
  expect(render(sources).copy).toContain('Section: The three forms')
  expect(view.copy).not.toContain('Remove passage')
  expect(chat.sendMessage).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalled()
})

it('sends Explain and Example once, in Direct style with the passage, on any remount', () => {
  const explain = action('explain')
  render({ ...sources, action: explain })
  expect(chat.sendMessage).toHaveBeenCalledExactlyOnceWith('Explain this passage briefly.', {
    body: { tutorStyle: 'qa', focus: selection },
  })
  render({ ...sources, action: explain })
  remount()
  render({ ...sources, action: explain })
  render({ ...sources, open: false })
  render(sources)
  expect(chat.sendMessage).toHaveBeenCalledOnce()

  render({ ...sources, action: action('example') })
  expect(chat.sendMessage).toHaveBeenLastCalledWith(
    'Give me a contrasting example for this passage, not a lesson recap.',
    { body: { tutorStyle: 'qa', focus: selection } },
  )
  expect(chat.sendMessage).toHaveBeenCalledTimes(2)
  // The turn took the passage: no chip is left for later questions; the composer keeps Guide.
  const after = render(sources)
  expect(after.button('Remove passage')).toBeUndefined()
  expect(after.copy).toContain('Section: The three forms')
  expect(after.style('socratic').props.checked).toBe(true)
})

it('Ask attaches the passage and focuses the composer, sending only on Send', () => {
  const textarea = { focus: vi.fn() }
  ;(render(sources).textarea!.ref as { current: unknown }).current = textarea
  const view = render({ ...sources, action: action('ask') })
  expect(chat.sendMessage).not.toHaveBeenCalled()
  expect(textarea.focus).toHaveBeenCalledOnce()
  // Effects set state; React renders again.
  expect(render(sources).copy).toContain('“She is a doctor.”')
  // Opening the panel for Ask also lands on the composer, not the first control.
  const event = { preventDefault: vi.fn() }
  ;(view.content.onOpenAutoFocus as (event: object) => void)(event)
  expect(event.preventDefault).toHaveBeenCalled()
  expect(textarea.focus).toHaveBeenCalledTimes(2)

  type('Why not are?')
  submit(render(sources))
  expect(chat.sendMessage).toHaveBeenCalledExactlyOnceWith('Why not are?', {
    body: { focus: selection },
  })
  expect(render(sources).button('Remove passage')).toBeUndefined()
})

it('Explain keeps a different attached passage for the learner question', () => {
  const section: TutorFocus = { kind: 'section', revision, section: 1 }
  render({ ...sources, action: action('ask', section) })
  render({ ...sources, action: action('explain') })
  expect(chat.sendMessage).toHaveBeenCalledExactlyOnceWith('Explain this passage briefly.', {
    body: { tutorStyle: 'qa', focus: selection },
  })
  expect(render(sources).button('Remove passage')).toBeDefined()
})

it('a removed chip detaches the passage; the reading position is used only without one', () => {
  render({ ...sources, action: action('ask') })
  render(sources).click('Remove passage')
  const view = render(sources)
  expect(view.copy).not.toContain('“She is a doctor.”')
  type('What is this section about?')
  submit(render(sources))
  expect(chat.sendMessage).toHaveBeenCalledExactlyOnceWith('What is this section about?', {
    body: { focus: viewport },
  })
  render({ projection })
  type('And without a position?')
  submit(render({ projection }))
  expect(chat.sendMessage).toHaveBeenLastCalledWith('And without a position?')
})

it('never sends over a draft or a streaming answer, and offers to attach the passage instead', () => {
  type('My own question')
  render({ ...sources, action: action('explain') })
  expect(chat.sendMessage).not.toHaveBeenCalled()
  const offer = render(sources)
  expect(offer.textarea!.value).toBe('My own question')
  offer.click('Attach passage')
  const attached = render(sources)
  expect(attached.copy).toContain('“She is a doctor.”')
  expect(attached.button('Attach passage')).toBeUndefined()
  expect(attached.textarea!.value).toBe('My own question')

  type('')
  chat.isLoading = true
  render({ ...sources, action: action('example', { kind: 'section', revision, section: 1 }) })
  expect(chat.sendMessage).not.toHaveBeenCalled()
  expect(render(sources).button('Attach passage')).toBeDefined()
})

it('snapshots focus and style per turn, so a retry resends the original passage', async () => {
  const bodies: { focus?: TutorFocus; tutorStyle: string }[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string))
      return new Response(null, { status: 500 })
    }),
  )
  render(sources)
  const client = new ChatClient({
    threadId: 't',
    fetcher: chatOptions!.fetcher!,
    forwardedProps: { tutorStyle: 'socratic' },
  })
  await client.sendMessage('Explain', undefined, { body: { tutorStyle: 'qa', focus: selection } })
  await client.reload()
  await client.sendMessage('Plain')
  await client.reload()
  expect(bodies.map(({ focus, tutorStyle }) => [focus, tutorStyle])).toEqual([
    [selection, 'qa'],
    [selection, 'qa'],
    [undefined, 'socratic'],
    [undefined, 'socratic'],
  ])
})

/** Runs the installed fetcher for turn u1, answering with the given focus header. */
async function answer(header: string | null, focus: TutorFocus = selection) {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () => new Response('', { headers: header ? { [TUTOR_FOCUS_HEADER]: header } : {} }),
    ),
  )
  await chatOptions!.fetcher!(
    { messages: [say('u1', 'user', 'Why not are?')], data: { focus }, threadId: 't' } as never,
    { signal: new AbortController().signal },
  )
  chat.messages = [say('u1', 'user', 'Why not are?'), say('a1', 'assistant', '"She" takes "is".')]
}

it('shows the verified passage on its turn and jumps to it through onSource', async () => {
  render(sources)
  await answer(JSON.stringify(selection))
  const onSource = vi.fn()
  const view = render({ ...sources, onSource })
  expect(view.copy).toContain('You“She is a doctor.”')
  const used = view.button('Passage used')!
  expect(view.copy).toContain('Passage used · She is a doctor.')
  ;(used.props.onClick as () => void)()
  expect(onSource).toHaveBeenCalledExactlyOnceWith(selection, 'u1')
})

it('shows no passage for a missing or invalid header', async () => {
  for (const header of [null, '{"kind":"selection"}']) {
    render(sources)
    await answer(header)
    expect(render(sources).button('Passage used')).toBeUndefined()
  }
})

it('disables a jump the changed lesson can no longer resolve', async () => {
  render(sources)
  await answer(JSON.stringify(selection))
  const onSource = vi.fn()
  const view = render({ projection: projectLesson('Rewritten.'), onSource })
  expect(view.button('Passage used')!.props.disabled).toBe(true)
  expect(view.copy).toContain('The lesson changed. Select the passage again.')
})

it('reopens on the returned turn instead of the latest answer', async () => {
  render(sources)
  await answer(JSON.stringify(selection))
  render({ ...sources, open: false })
  const view = render({ ...sources, returnTurnId: 'u1' })
  const turn = { focus: vi.fn() }
  const element = view.all.find((node) => node.props['data-turn'] === 'u1') as Node
  ;(element.props.ref as (element: object) => void)(turn)
  const event = { preventDefault: vi.fn() }
  ;(render({ ...sources, returnTurnId: 'u1' }).content.onOpenAutoFocus as (e: object) => void)(
    event,
  )
  expect(event.preventDefault).toHaveBeenCalled()
  expect(turn.focus).toHaveBeenCalledOnce()
})

it('keeps the question for reselection on a stale or oversized passage, without a stale retry', async () => {
  for (const code of ['TUTOR_FOCUS_STALE', 'TUTOR_FOCUS_TOO_LONG']) {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ error: { code } }, { status: 409 })),
    )
    render({ ...sources, action: action('ask') })
    const sent = chatOptions!.fetcher!(
      {
        messages: [say('u1', 'user', 'Why not are?')],
        data: { focus: selection },
        threadId: code,
      } as never,
      { signal: new AbortController().signal },
    )
    await expect(sent).rejects.toThrow(code)
    chat.messages = [say('u1', 'user', 'Why not are?')]
    chat.error = new Error(code)
    const view = render(sources)
    expect(view.textarea!.value).toBe('Why not are?')
    // The rejected passage is detached; the turn still shows what it was sent with.
    expect(view.button('Remove passage')).toBeUndefined()
    expect(view.copy).toContain('Select the passage again in the lesson, or send without it.')
    expect(view.all.some((node) => typeof node.props.onRetry === 'function')).toBe(false)
    expect(view.button('Try again')).toBeUndefined()
    chat.error = undefined
    type('')
  }
})

it('does not overwrite a newer draft when a focused turn is rejected', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ error: { code: 'TUTOR_FOCUS_STALE' } }, { status: 409 })),
  )
  render(sources)
  type('A newer draft')
  const sent = chatOptions!.fetcher!(
    { messages: [say('u1', 'user', 'Old')], data: { focus: selection }, threadId: 't' } as never,
    { signal: new AbortController().signal },
  )
  await expect(sent).rejects.toThrow('TUTOR_FOCUS_STALE')
  expect(render(sources).textarea!.value).toBe('A newer draft')
})

const users = (messages: { role: string }[]) => messages.filter(({ role }) => role === 'user')

it('B1 resends a rejected question once, as typed or edited, through the installed client', async () => {
  for (const [code, resend] of [
    ['TUTOR_FOCUS_STALE', 'Why not are?'],
    ['TUTOR_FOCUS_TOO_LONG', 'Why not are, then?'],
  ]) {
    const bodies: { messages: { role: string; content: string }[] }[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(init.body as string))
        return bodies.length === 1
          ? Response.json({ error: { code } }, { status: 409 })
          : new Response('', { headers: { 'content-type': 'text/event-stream' } })
      }),
    )
    remount()
    render(sources)
    const client = new ChatClient({
      threadId: code,
      fetcher: chatOptions!.fetcher!,
      forwardedProps: { tutorStyle: 'socratic' },
    })
    // The panel drives the real client and renders its public history.
    chat.sendMessage = (content, options) =>
      client.sendMessage(content as string, undefined, options)
    chat.setMessages = (messages) => client.setMessagesManually(messages)
    const view = () => {
      chat.messages = client.getMessages()
      return render(sources)
    }
    render({ ...sources, action: action('ask') })
    type('Why not are?')
    submit(view())
    await new Promise((resolve) => setImmediate(resolve))
    chat.error = new Error(code)
    expect(view().textarea!.value).toBe('Why not are?')
    type(resend)
    chat.error = undefined
    submit(view())
    await new Promise((resolve) => setImmediate(resolve))

    expect(bodies).toHaveLength(2)
    expect(users(bodies[1]!.messages)).toEqual([{ role: 'user', content: resend }])
    expect(users(client.getMessages())).toHaveLength(1)
    expect(view().all.filter((node) => node.props['data-turn'] !== undefined)).toHaveLength(1)
  }
})

const stream = (focus: TutorFocus) =>
  new Response('', {
    headers: { 'content-type': 'text/event-stream', [TUTOR_FOCUS_HEADER]: JSON.stringify(focus) },
  })
const settle = () => new Promise((resolve) => setImmediate(resolve))

it('B3 detaches a sent passage, so a later question never carries it, while its turn keeps it', async () => {
  const bodies: { focus?: TutorFocus }[] = []
  const replies = [
    () => new Response(null, { status: 500 }),
    () => stream(selection),
    () => stream(viewport),
  ]
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string))
      return replies[bodies.length - 1]!()
    }),
  )
  render(sources)
  const client = new ChatClient({
    threadId: 't',
    fetcher: chatOptions!.fetcher!,
    forwardedProps: { tutorStyle: 'socratic' },
  })
  chat.sendMessage = (content, options) => client.sendMessage(content as string, undefined, options)
  chat.reload = () => client.reload()
  const view = () => {
    chat.messages = client.getMessages()
    return render(sources)
  }

  render({ ...sources, action: action('ask') })
  type('Why not are?')
  submit(view())
  await settle()
  const sent = view()
  expect(sent.button('Remove passage')).toBeUndefined()
  expect(sent.copy).toContain('You“She is a doctor.”Why not are?')

  // A generic failure: Try again resends the passage the turn was sent with.
  chat.error = new Error('boom')
  ;(
    view().all.find((node) => typeof node.props.onRetry === 'function')!.props.onRetry as () => void
  )()
  await settle()
  chat.error = undefined

  type('What comes next?')
  submit(view())
  await settle()
  expect(bodies.map(({ focus }) => focus)).toEqual([selection, selection, viewport])

  // Each answer under its own question: the passage used belongs to its turn.
  const [first, second] = users(client.getMessages()) as never[]
  chat.messages = [first!, say('a1', 'assistant', 'One.'), second!, say('a2', 'assistant', 'Two.')]
  const turns = render(sources)
  expect(turns.copy).toContain('You“She is a doctor.”Why not are?')
  expect(turns.copy).toContain('YouSection: The three formsWhat comes next?')
  expect(turns.copy).toMatch(/Passage used · She is a doctor\..*Passage used · The three forms/)
  expect(turns.button('Remove passage')).toBeUndefined()
})

it('B2 a rejected passage never wipes a newer attachment', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ error: { code: 'TUTOR_FOCUS_STALE' } }, { status: 409 })),
  )
  render({ ...sources, action: action('ask') })
  type('Why not are?')
  submit(render(sources))
  render({ ...sources, action: action('ask', { kind: 'section', revision, section: 1 }) })
  const sent = chatOptions!.fetcher!(
    {
      messages: [say('u1', 'user', 'Why not are?')],
      data: { focus: selection },
      threadId: 't',
    } as never,
    { signal: new AbortController().signal },
  )
  await expect(sent).rejects.toThrow('TUTOR_FOCUS_STALE')
  const view = render(sources)
  expect(view.copy).toContain('Section: The three forms')
  expect(view.button('Remove passage')).toBeDefined()
})
