/** `[^<>]` keeps the search linear: an unclosed tag ends where the next one starts. */
const HTML = /<(?:script|iframe)|<[a-z][^<>]*[\s"']on[a-z]+\s*=/i

/** Browsers ignore line breaks and tabs inside a scheme, and Markdown drops backslashes. */
const spelled = (word: string) => [...word].join('[\\s\\\\]*')
const SCHEMES = ['javascript', 'vbscript', 'data'].map(spelled).join('|')
/** Where a link, a definition or an autolink starts its URL. The colon can be an entity. */
const URL = new RegExp(`(?:\\][(:]\\s*<?|<)(?:${SCHEMES})[\\s\\\\]*[:&]`, 'i')

/** `[^]*` accepts any rest, so a long mark is never tried again at a shorter length. */
const FENCE = /^[\s>]*(?:(?:[-*+]|\d{1,9}[.)])\s+)?(`{3,}|~{3,})([^]*)/

/** Fenced blocks and code spans, where a lesson about the web shows this syntax. */
function withoutCode(markdown: string): string {
  let open = ''
  const prose = markdown.split(/\r\n|\r|\n/).filter((line) => {
    const [, mark = '', rest = ''] = FENCE.exec(line) ?? []
    if (open) {
      if (mark.startsWith(open) && !rest.trim()) open = ''
      return false
    }
    // Backticks after the mark make it a code span.
    if (mark && !(mark[0] === '`' && rest.includes('`'))) open = mark
    return !open
  })
  return prose.join('\n').replace(/``[^`]*(?:`[^`]+)*``|`[^`]+`/g, '')
}

const find = (text: string) =>
  HTML.test(text) ? 'unsafe_html' : URL.test(text) ? 'unsafe_url' : null

/**
 * Executable HTML or URLs in a lesson. A second barrier, so it can be approximate: the reader already
 * shows HTML as text and drops these URLs. A Markdown parser would be exact, but takes about 1 ms per
 * KB and overflows the stack on deeply nested quotes.
 */
export const unsafeMarkdown = (markdown: string) => find(markdown) && find(withoutCode(markdown))
