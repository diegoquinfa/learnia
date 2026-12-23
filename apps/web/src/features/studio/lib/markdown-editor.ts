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
import { codeBlockSchema } from '@milkdown/kit/preset/commonmark'
import { tags } from '@lezer/highlight'
import { defaultHandlers } from 'mdast-util-to-markdown'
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

// A bare URL or email would be written as `<…>`, and the reader shows those brackets.
const link: typeof defaultHandlers.link = Object.assign(
  (...args: Parameters<typeof defaultHandlers.link>) => {
    const { url, title, children } = args[0]
    const [child] = children
    if (!title && children.length === 1 && child?.type === 'text') {
      const { value } = child
      if ((/^https?:/.test(url) && url === value) || url === `mailto:${value}`) {
        return value
      }
    }
    return defaultHandlers.link(...args)
  },
  { peek: defaultHandlers.link.peek },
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
          handlers: {
            ...options.handlers,
            link,
            // The reader has no such autolinks, so it would show the backslash.
            text: (...args: Parameters<typeof text>) =>
              text(...args)
                .replace(/(https?)\\:(?=\/\/)/gi, '$1:')
                .replace(/(www)\\\./gi, '$1.')
                .replace(/([\w+.-])\\@/g, '$1@'),
          },
        }
      })
    })
    .use(codeBlockWithMeta)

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
