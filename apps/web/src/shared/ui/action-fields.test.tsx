import { MutationObserver, onlineManager, QueryClient, useMutation } from '@tanstack/react-query'
import {
  Children,
  isValidElement,
  useRef,
  useState,
  type ComponentProps,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Button } from './button'
import { ConfirmDialog } from './confirm-dialog'
import { CopyField } from './copy-field'
import { Dialog, DialogContent, DialogTrigger } from './dialog'
import { InlineError } from './feedback'
import { Field } from './field'
import { Input } from './input'

// The workspace runs Vitest in Node. Drive the rendered event bindings without a DOM dependency.
vi.mock('react', async (load) => ({
  ...(await load<typeof import('react')>()),
  useRef: vi.fn(),
  useState: vi.fn(),
}))
vi.mock('@tanstack/react-query', async (load) => ({
  ...(await load<typeof import('@tanstack/react-query')>()),
  useMutation: vi.fn(),
}))
vi.mock('./feedback', () => ({ InlineError: () => null }))

let hook = 0
let stopObserving: (() => void) | undefined

beforeEach(() => {
  const slots: { current: unknown }[] = []
  const slot = (initial: unknown) => (slots[hook++] ??= { current: initial })
  vi.mocked(useRef).mockImplementation(slot)
  vi.mocked(useState).mockImplementation((initial?: unknown) => {
    const state = slot(initial)
    return [
      state.current,
      (next: unknown) => {
        state.current = next
      },
    ]
  })

  const client = new QueryClient()
  let observer: MutationObserver<unknown, unknown, unknown, unknown> | undefined
  vi.mocked(useMutation).mockImplementation((options) => {
    if (!observer) {
      observer = new MutationObserver(client, options)
      stopObserving = observer.subscribe(() => {})
    }
    observer.setOptions(options)
    const result = observer.getCurrentResult()
    return {
      ...result,
      mutateAsync: result.mutate,
      mutate: (...args) => {
        void result.mutate(...args).catch(() => {})
      },
    }
  })
})

afterEach(() => {
  stopObserving?.()
  stopObserving = undefined
  onlineManager.setOnline(true)
  vi.unstubAllGlobals()
})

function render<T>(component: () => T): T {
  hook = 0
  return component()
}

function nodes(children: ReactNode): ReactElement<{ children?: ReactNode }>[] {
  return Children.toArray(children).flatMap((node) =>
    isValidElement<{ children?: ReactNode }>(node) ? [node, ...nodes(node.props.children)] : [],
  )
}

function child<P>(tree: ReactNode, type: (props: P) => unknown) {
  return nodes(tree).find((node) => node.type === type)?.props as P
}

function click(button: ComponentProps<typeof Button>) {
  button.onClick?.({} as MouseEvent<HTMLButtonElement>)
}

function deferred() {
  let resolve!: () => void
  let reject!: (error: Error) => void
  const promise = new Promise<void>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

const original = { title: 'Remove course', description: 'It will be removed.', confirm: 'Remove' }
const updated = { title: 'Restore course', description: 'It will be restored.', confirm: 'Restore' }

function confirmation(copy = original, onConfirm = vi.fn(async () => {})) {
  const tree = render(() => ConfirmDialog({ copy, onConfirm, trigger: <Button>Open</Button> }))
  const content = child(tree, DialogContent)
  const confirm = nodes(content.children).at(-1)?.props as ComponentProps<typeof Button>
  return { root: child(tree, Dialog), content, confirm, tree }
}

it('freezes confirmation copy and action until the next open', async () => {
  const action = vi.fn(async () => {})
  const replacement = vi.fn(async () => {})
  confirmation(original, action).root.onOpenChange!(true)
  const showing = confirmation(updated, replacement)
  expect([showing.content.title, showing.content.description, showing.confirm.children]).toEqual([
    original.title,
    original.description,
    original.confirm,
  ])

  click(showing.confirm)
  await vi.waitFor(() => expect(confirmation(updated, replacement).root.open).toBe(false))
  expect(action).toHaveBeenCalledOnce()
  expect(replacement).not.toHaveBeenCalled()

  const closing = confirmation(updated, replacement)
  expect(closing.confirm.disabled).toBe(true)
  click(closing.confirm)
  expect(action).toHaveBeenCalledOnce()
  expect(replacement).not.toHaveBeenCalled()

  closing.root.onOpenChange!(true)
  expect(confirmation(updated, replacement).content.title).toBe(updated.title)
})

it('runs offline, exposes busy state, and displays the failure without closing', async () => {
  onlineManager.setOnline(false)
  const request = deferred()
  const action = vi.fn(() => request.promise)
  confirmation(original, action).root.onOpenChange!(true)
  click(confirmation(original, action).confirm)

  await vi.waitFor(() => expect(action).toHaveBeenCalledOnce())
  expect(confirmation(original, action).confirm).toMatchObject({
    disabled: true,
    'aria-busy': true,
  })

  const error = new Error('Offline')
  request.reject(error)
  await vi.waitFor(() =>
    expect(child(confirmation(original, action).tree, InlineError).error).toBe(error),
  )
  const failed = confirmation(original, action)
  expect(failed.root.open).toBe(true)
  expect(failed.confirm).toMatchObject({ disabled: false, 'aria-busy': false })
})

it.each(['section', 'page'])(
  'restores focus to the %s heading when the opener disappears',
  (target) => {
    class Heading {
      isConnected = true
      focus = vi.fn()
    }
    const section = new Heading()
    const page = new Heading()
    const opener = {
      isConnected: true,
      closest: () => ({ querySelector: () => section }),
    }
    vi.stubGlobal('HTMLElement', Heading)
    vi.stubGlobal('document', { querySelector: () => page })

    const initial = confirmation()
    const trigger = child(initial.tree, DialogTrigger)
    if (trigger.ref && typeof trigger.ref === 'object') {
      trigger.ref.current = opener as unknown as HTMLButtonElement
    }
    initial.root.onOpenChange!(true)
    const { content } = confirmation()
    content.onOpenAutoFocus!(new Event('open'))
    const connected = new Event('close', { cancelable: true })
    content.onCloseAutoFocus!(connected)
    expect(connected.defaultPrevented).toBe(false)

    opener.isConnected = false
    section.isConnected = target === 'section'
    const event = new Event('close', { cancelable: true })
    content.onCloseAutoFocus!(event)
    expect(event.defaultPrevented).toBe(true)
    expect((target === 'section' ? section : page).focus).toHaveBeenCalledWith({
      preventScroll: true,
    })
    expect((target === 'section' ? page : section).focus).not.toHaveBeenCalled()
  },
)

const copy = { button: 'Copy', copied: 'Copied', failed: 'Copy manually' }
const value = 'https://example.test/invite'

function copyField() {
  const tree = render(() => CopyField({ label: 'Invite', value, copy }))
  const field = child(tree, Field)
  return {
    field,
    controls: field.children({
      id: 'invite',
      'aria-invalid': undefined,
      'aria-describedby': undefined,
    }),
  }
}

it('reports success only after the clipboard write resolves', async () => {
  const request = deferred()
  const clipboard = { writeText: vi.fn(() => request.promise) }
  vi.stubGlobal('navigator', { clipboard })
  const { controls } = copyField()
  click(child(controls, Button))
  expect(clipboard.writeText).toHaveBeenCalledWith(value)
  expect(
    nodes(copyField().controls).find((node) => node.props.children === copy.copied),
  ).toBeUndefined()
  request.resolve()
  await vi.waitFor(() =>
    expect(
      nodes(copyField().controls).find((node) => node.props.children === copy.copied),
    ).toBeDefined(),
  )
})

it.each([
  ['unavailable', undefined],
  [
    'rejected',
    {
      writeText: vi.fn(async () => {
        throw new Error('Denied')
      }),
    },
  ],
])(
  'selects the read-only value for manual copy when the clipboard is %s',
  async (_case, clipboard) => {
    vi.stubGlobal('navigator', { clipboard })
    const { controls } = copyField()
    const input = child(controls, Input)
    expect(input).toMatchObject({ readOnly: true, value })
    const manual = { focus: vi.fn(), select: vi.fn() }
    if (input.ref && typeof input.ref === 'object') {
      input.ref.current = manual as unknown as HTMLInputElement
    }
    click(child(controls, Button))
    await vi.waitFor(() => expect(copyField().field.error).toBe(copy.failed))
    expect(manual.focus).toHaveBeenCalledOnce()
    expect(manual.select).toHaveBeenCalledOnce()
  },
)
