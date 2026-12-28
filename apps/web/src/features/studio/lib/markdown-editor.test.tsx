// @vitest-environment jsdom
import { editorViewCtx } from '@milkdown/kit/core'
import { splitBlock } from '@milkdown/kit/prose/commands'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { Markdown } from '#/shared/ui/markdown'
import { createLessonEditor } from './markdown-editor'

const render = (source: string) => renderToStaticMarkup(<Markdown>{source}</Markdown>)

const SOURCE = `## Title

A **bold** word, 5 * 3 = 15, [brackets] and [a link](https://learnia.dev "Docs").

See https://learnia.dev/a_b?x=1&y=2 or write to hi@learnia.dev today.

| a | b |
| :--- | ---: |
| 1 | 2 |

---

\`\`\`js title="app.js" {2} lineNumbers
const a = 1
const b = 2
\`\`\`
`

// jsdom has no layout; the code blocks only use this to start lazily.
vi.stubGlobal(
  'IntersectionObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
)

/** `SOURCE` with an `x` typed at the start of every text block. */
const EDITED = SOURCE.replace('## Title', '## xTitle')
  .replace('A **bold**', 'xA **bold**')
  .replace('See https', 'xSee https')
  .replace('| a | b |', '| xa | xb |')
  .replace('| 1 | 2 |', '| x1 | x2 |')
  .replace('const a', 'xconst a')

async function open(markdown: string) {
  const onChange = vi.fn()
  const root = document.createElement('div')
  const editor = createLessonEditor({ root, markdown, onChange })
  await editor.create()
  /** Types at the start of every text block, so each one is written again. */
  const editAll = () =>
    editor.editor.action((ctx) => {
      const view = ctx.get(editorViewCtx)
      const starts: number[] = []
      view.state.doc.descendants((node, position) => {
        // Not the empty line the editor keeps after a last code block.
        if (node.isTextblock && node.content.size) starts.push(position + 1)
      })
      const tr = view.state.tr
      for (const start of starts.toReversed()) tr.insertText('x', start)
      view.dispatch(tr)
    })
  return { editor, onChange, editAll }
}

it('leaves an untouched lesson byte for byte', async () => {
  const { editor, onChange } = await open(SOURCE)
  expect(editor.getMarkdown()).toBe(SOURCE)
  expect(onChange.mock.calls.every(([next]) => next === SOURCE)).toBe(true)
  await editor.destroy()
})

it('keeps fence metadata and bare links in the blocks it writes again', async () => {
  const { editor, onChange, editAll } = await open(SOURCE)
  editAll()
  const next = editor.getMarkdown()

  expect(onChange).toHaveBeenLastCalledWith(next)
  expect(next).toContain('```js title="app.js" {2} lineNumbers')
  expect(next).not.toMatch(/<https?:|<hi@/)
  expect(render(next).replace('<p></p>', '')).toBe(render(EDITED))
  await editor.destroy()
})

it('writes a typed URL or email without escapes the reader would show', async () => {
  const { editor } = await open('')
  const typed = 'See https://learnia.dev/a_b or www.learnia.dev, mail hi@learnia.dev.'
  editor.editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    view.dispatch(view.state.tr.insertText(typed))
  })
  expect(editor.getMarkdown().trim()).toBe(typed)
  await editor.destroy()
})

it('does not report a value set from outside as something the author typed', async () => {
  const { editor, onChange } = await open('Old text\n')
  editor.replace('New text\n')
  expect(editor.getMarkdown()).toBe('New text\n')
  expect(onChange).not.toHaveBeenCalled()
  await editor.destroy()
})

it.each([
  'https://www.youtube.com/watch?v=abc&t=10',
  'https://x.dev/_next/a',
  'https://es.wikipedia.org/wiki/A_(b)',
  'https://x.dev/~me',
])('keeps the typed URL %s whole', async (url) => {
  const { editor } = await open('')
  editor.editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    view.dispatch(view.state.tr.insertText(`See ${url} now`))
  })
  expect(render(editor.getMarkdown())).toBe(render(`See ${url} now`))
  await editor.destroy()
})

it('never shows a placeholder for an empty line', async () => {
  const { editor } = await open('')
  editor.editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    view.dispatch(view.state.tr.insertText('one'))
    splitBlock(view.state, view.dispatch)
    splitBlock(view.state, view.dispatch)
    view.dispatch(view.state.tr.insertText('two'))
  })
  expect(render(editor.getMarkdown())).not.toContain('&lt;br')
  await editor.destroy()
})

it.each([
  '[hi@x.dev](mailto:hi@x.dev) ok',
  'pre[https://x.dev](https://x.dev)post',
  'write to hi@x.dev or https://x.dev/a?b=1&c=2',
  '**Nota:**texto',
])('renders %s the same after an edit', async (source) => {
  const { editor } = await open(`${source}\n`)
  editor.editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    view.dispatch(view.state.tr.insertText(' z', view.state.doc.content.size - 1))
  })
  expect(render(editor.getMarkdown())).toBe(render(`${source} z\n`))
  await editor.destroy()
})

it.each([
  '2\\*\\*3 y 4\\*\\*5',
  'Escribe \\*\\*hola\\*\\* para negrita',
  '**Nota:**texto, mail hi@x.dev',
])('keeps the asterisks and bold of %s after an edit', async (source) => {
  const { editor } = await open(`${source}\n`)
  editor.editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    view.dispatch(view.state.tr.insertText(' z', view.state.doc.content.size - 1))
  })
  expect(render(editor.getMarkdown())).toBe(render(`${source} z\n`))
  await editor.destroy()
})

it.each([
  '\\*\\*Note:\\*\\*text and **Note:**text',
  '**Note:**text and \\*\\*Note:\\*\\*text',
  '\\*\\*a\\*\\* then\n**a**b',
])('bolds the written occurrence, not an escaped twin, in %s', async (source) => {
  const { editor } = await open(`${source}\n`)
  editor.editor.action((ctx) => {
    const view = ctx.get(editorViewCtx)
    view.dispatch(view.state.tr.insertText(' z', view.state.doc.content.size - 1))
  })
  expect(render(editor.getMarkdown())).toBe(render(`${source} z\n`))
  await editor.destroy()
})

it('asks before it loads an external image, and writes it as it was', async () => {
  const source = '![Map](https://a.com/i.png "Title")\n'
  const { editor, editAll } = await open(source)
  const root = editor.editor.action((ctx) => ctx.get(editorViewCtx)).dom
  await vi.waitFor(() => expect(root.querySelector('button')).not.toBeNull())
  expect(root.querySelector('img[src*="a.com"]')).toBeNull()

  root.querySelector('button')!.click()
  await vi.waitFor(() => expect(root.querySelector('img[src*="a.com"]')).not.toBeNull())
  editAll()
  expect(editor.getMarkdown()).toBe(`x${source}`)
  await editor.destroy()
})
