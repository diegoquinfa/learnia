import { createHighlighter, escapeHtml } from '@tanstack/highlight/core'
import { css } from '@tanstack/highlight/languages/css'
import { html } from '@tanstack/highlight/languages/html'
import { js } from '@tanstack/highlight/languages/js'
import { shell } from '@tanstack/highlight/languages/shell'
import { renderCodeFence } from '@tanstack/highlight/markdown'
import type { CodeHighlighter } from '@tanstack/markdown'

// One registry for server and browser, so hydration gets the same markup.
// Only the languages lessons use; any other one renders as escaped plain text.
const highlighter = createHighlighter({ languages: [css, html, js, shell] })

// Each marked line range is repeated on every line it covers, so long metadata explodes.
const MAX_META = 80

/** Token markup for the inside of `<code>`; the Markdown renderer owns `<pre><code>`. */
export const highlightCode: CodeHighlighter = (code, lang, options) => {
  const meta = options?.meta
  try {
    return renderCodeFence(
      { code, lang, meta: meta && meta.length <= MAX_META ? meta : undefined },
      highlighter,
    ).htmlMarkup.replace(/^<pre[^>]*><code>|<\/code><\/pre>$/g, '')
  } catch {
    // Deeply nested code can overflow the tokenizer: show it, unhighlighted.
    return escapeHtml(code)
  }
}
