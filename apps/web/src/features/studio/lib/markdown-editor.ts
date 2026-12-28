import { HighlightStyle, LanguageDescription, syntaxHighlighting } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { EditorView } from '@codemirror/view'
import { CrepeBuilder, type CrepeBuilderConfig } from '@milkdown/crepe/builder'
import { blockEdit } from '@milkdown/crepe/feature/block-edit'
import { codeMirror } from '@milkdown/crepe/feature/code-mirror'
import { cursor } from '@milkdown/crepe/feature/cursor'
import { linkTooltip } from '@milkdown/crepe/feature/link-tooltip'
import { listItem } from '@milkdown/crepe/feature/list-item'
import { placeholder } from '@milkdown/crepe/feature/placeholder'
import { table } from '@milkdown/crepe/feature/table'
import { toolbar } from '@milkdown/crepe/feature/toolbar'
import { editorViewOptionsCtx, remarkStringifyOptionsCtx } from '@milkdown/kit/core'
import { listenerConfigCtx } from '@milkdown/kit/plugin/listener'
import {
  codeBlockSchema,
  imageSchema,
  remarkLineBreak,
  remarkPreserveEmptyLinePlugin,
} from '@milkdown/kit/preset/commonmark'
import { $remark, $view } from '@milkdown/kit/utils'
import { tags } from '@lezer/highlight'
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { MarkdownImage } from '#/shared/ui/markdown-image'
import '@milkdown/crepe/theme/common/prosemirror.css'
import '@milkdown/crepe/theme/common/block-edit.css'
import '@milkdown/crepe/theme/common/code-mirror.css'
import '@milkdown/crepe/theme/common/cursor.css'
import '@milkdown/crepe/theme/common/link-tooltip.css'
import '@milkdown/crepe/theme/common/list-item.css'
import '@milkdown/crepe/theme/common/placeholder.css'
import '@milkdown/crepe/theme/common/table.css'
import '@milkdown/crepe/theme/common/toolbar.css'

// The names the reader highlights, so the picker writes a fence it understands.
const LANGUAGES = [
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['js', 'JavaScript'],
  ['bash', 'Shell'],
].map(([name, source]) =>
  LanguageDescription.of({
    name: name!,
    alias: [source!.toLowerCase()],
    load: () => languages.find((language) => language.name === source)!.load(),
  }),
)

// Code blocks in the reader's colors (the `th-*` rules in styles.css).
const CODE_THEME = [
  EditorView.theme(
    {
      '&': { backgroundColor: 'var(--color-surface)', color: 'var(--color-soft)' },
      '.cm-content': { caretColor: 'var(--color-ink)' },
      '.cm-cursor': { borderLeftColor: 'var(--color-ink)' },
      '.cm-gutters': { display: 'none' },
      '.cm-activeLine': { backgroundColor: 'transparent' },
      '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
        backgroundColor: 'var(--color-line-strong) !important',
      },
    },
    { dark: true },
  ),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: tags.comment, color: 'var(--color-muted-foreground)' },
      { tag: [tags.keyword, tags.tagName], color: 'var(--color-signal)' },
      { tag: [tags.string, tags.number, tags.bool], color: 'var(--color-correct)' },
      { tag: [tags.propertyName, tags.attributeName], color: 'var(--color-ink)' },
      { tag: tags.invalid, color: 'var(--color-destructive)' },
    ]),
  ),
]

// Milkdown keeps only the fence language: `title="…"`, `{2}` and the rest would be lost.
const codeBlockWithMeta = codeBlockSchema.extendSchema((previous) => (ctx) => {
  const base = previous(ctx)
  return {
    ...base,
    attrs: { ...base.attrs, meta: { default: '' } },
    parseMarkdown: {
      match: base.parseMarkdown.match,
      runner: (state, node, type) => {
        state.openNode(type, { language: node.lang ?? '', meta: node.meta ?? '' })
        if (node.value) state.addText(node.value as string)
        state.closeNode()
      },
    },
    toMarkdown: {
      match: base.toMarkdown.match,
      runner: (state, node) => {
        state.addNode('code', undefined, node.content.firstChild?.text ?? '', {
          lang: node.attrs.language,
          meta: node.attrs.meta || undefined,
        })
      },
    },
  }
})

// The reader's image, so opening a course written by others contacts no other site either.
const imageView = $view(imageSchema.node, () => (node) => {
  const dom = document.createElement('span')
  const root = createRoot(dom)
  const type = node.type
  const show = ({ attrs: { src, alt, title } }: typeof node) =>
    root.render(createElement(MarkdownImage, { src, alt, title }))
  show(node)
  return {
    dom,
    update(next) {
      if (next.type !== type) return false
      show(next)
      return true
    },
    // The button is ours; the editor still selects and drags a loaded image.
    stopEvent: (event) => event.target instanceof HTMLButtonElement,
    ignoreMutation: () => true,
    destroy: () => root.unmount(),
  }
})

type MdNode = {
  type: string
  value?: string
  children?: MdNode[]
  position?: { start: { offset?: number }; end: { offset?: number } }
}

// Unescaped `**…**`; an escaped or literal one must stay as the author wrote it.
const LENIENT_BOLD = /(?<!\\)\*\*(?=\S)([^\\&]+?)(?<=[^\s\\])\*\*/g

const unescaped = (markdown: string) => markdown.replace(/\\([!-/:-@[-`{-~])/g, '$1')

/**
 * `**Note:**text` is bold to the reader, though not to CommonMark, which leaves it as text.
 * `source` is where the text was written: an escaped twin of a bold literal reads the same
 * once parsed, so each one is found by counting the copies written before it.
 */
function embolden(text: MdNode, source: string, exact: boolean): MdNode[] {
  const value = text.value!
  // Without the text's own source, an escape nearby makes the copies impossible to count.
  if (!exact && source.includes('\\*')) return [text]
  const nodes: MdNode[] = []
  let done = 0
  for (const { 0: literal, index } of source.matchAll(LENIENT_BOLD)) {
    let at = value.indexOf(literal, done)
    if (exact) {
      const before = unescaped(source.slice(0, index)).split(literal).length - 1
      at = -1
      for (let n = 0; n <= before; n++) {
        at = value.indexOf(literal, at < 0 ? 0 : at + literal.length)
        if (at < 0) break
      }
    }
    if (at < done) continue
    nodes.push(
      { type: 'text', value: value.slice(done, at) },
      { type: 'strong', children: [{ type: 'text', value: literal.slice(2, -2) }] },
    )
    done = at + literal.length
  }
  if (!nodes.length) return [text]
  nodes.push({ type: 'text', value: value.slice(done) })
  return nodes.filter((node) => node.value !== '')
}

/** Makes the parsed tree say what the reader shows, where the two parsers differ. */
function matchReader(node: MdNode, source: string) {
  const written = ({ position }: MdNode) =>
    position && source.slice(position.start.offset, position.end.offset)
  const around = written(node) ?? ''
  node.children = node.children?.flatMap((child) => {
    matchReader(child, source)
    const own = written(child)
    if (child.type === 'text') {
      return embolden(child, own ?? around, own !== undefined)
    }
    // The reader has no GFM autolink literals, so a bare URL or email stays text here too:
    // as a link it would be written in a form the reader shows differently.
    if (child.type !== 'link') return [child]
    // Email literals carry no position; written links start with `[` or `<`.
    if (own && '[<'.includes(own[0]!)) return [child]
    const literal = { type: 'text', value: child.children?.[0]?.value ?? '' }
    return embolden(literal, around, false)
  })
}

const readerSyntax = $remark('readerSyntax', () => () => (tree, file) => {
  matchReader(tree as MdNode, String(file.value))
})

/** Drops escapes the reader would print: it reads these URLs and emails as they are. */
const readerText = (markdown: string) =>
  markdown.replace(/(?:https?\\?:\/\/|www\\?\.)\S+|[\w.+\\-]+\\?@[\w\\.-]+/gi, (literal) =>
    literal.replace(/\\([!-/:-@[-`{-~])/g, '$1'),
  )

export type LessonEditorConfig = Pick<CrepeBuilderConfig, 'root' | 'locale' | 'ariaLabelledBy'> & {
  markdown: string
  /** Extra attributes of the editable area: its look and its description. */
  attributes?: Record<string, string>
  onChange: (markdown: string) => void
}

/** A Notion-like editor over lesson Markdown. Call `create()`, and `destroy()` when done. */
export function createLessonEditor({
  markdown,
  attributes,
  onChange,
  ...config
}: LessonEditorConfig) {
  const builder = new CrepeBuilder({
    ...config,
    defaultValue: markdown,
    // Untouched blocks keep their exact text, so opening a lesson changes nothing.
    preserveSource: true,
    // Tab leaves the editor, like any other field of the form.
    tabIndent: false,
  })
    .addFeature(cursor)
    .addFeature(listItem)
    .addFeature(linkTooltip)
    .addFeature(placeholder)
    .addFeature(toolbar)
    .addFeature(table)
    .addFeature(codeMirror, { languages: LANGUAGES, theme: CODE_THEME })
    .addFeature(blockEdit, {
      // The page owns the only h1; images have no upload yet, and there is no math.
      textGroup: { h1: null, h5: null, h6: null },
      advancedGroup: { image: null, math: null },
    })

  builder.editor
    .config((ctx) => {
      // Reported at once: a submit right after typing must not miss the last keys.
      ctx.set(listenerConfigCtx, { debounce: 0 })
      ctx.update(editorViewOptionsCtx, (options) => ({
        ...options,
        attributes: { ...(options.attributes as object), ...attributes },
      }))
      ctx.update(remarkStringifyOptionsCtx, (options) => {
        const text = options.handlers!.text!
        return {
          ...options,
          rule: '-' as const,
          // Never `<url>`: the reader would show the brackets.
          resourceLink: true,
          handlers: {
            ...options.handlers,
            text: (...args: Parameters<typeof text>) => readerText(text(...args)),
          },
        }
      })
    })
    .use(codeBlockWithMeta)
    .use(imageView)
  // Line breaks split text into pieces with no position: compare with the source first.
  // `remove` drops the plugin at once, so it can be queued again behind ours.
  void builder.editor.remove(remarkLineBreak)
  builder.editor.use(readerSyntax).use(remarkLineBreak)
  // It writes empty lines as `<br />`, which the reader prints.
  void builder.editor.remove(remarkPreserveEmptyLinePlugin)

  // What the editor already holds is not news: echoed back as typed text, a value the form
  // pushed for one render (as it does around a save) would stick.
  let held = markdown
  builder.on((listener) =>
    listener.markdownUpdated((_, next) => {
      if (next === held) return
      held = next
      onChange(next)
    }),
  )
  return Object.assign(builder, {
    /** Shows a value set from outside (AI draft, restored draft, the saved lesson). */
    replace(next: string) {
      if (next === held) return
      held = next
      builder.setMarkdown(next)
    },
  })
}
