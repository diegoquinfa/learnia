import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Markdown } from './markdown'

const render = (source: string) => renderToStaticMarkup(<Markdown>{source}</Markdown>)
const fence = (info: string, code: string) => render(`\`\`\`${info}\n${code}\n\`\`\``)
const token = (kind: string, text: string) => `<span class="th-token th-${kind}">${text}</span>`

it('highlights the registered languages with semantic classes, during server rendering', () => {
  expect(fence('js', 'const a = 1')).toContain(token('keyword', 'const'))
  expect(fence('html', '<style>a { color: red }</style>')).toContain('th-property')
  expect(fence('css', 'a { color: red }')).toContain('th-property')
  expect(fence('bash', '# note')).toContain(token('comment', '# note'))
})

it('escapes code in a language it does not register, without token markup', () => {
  const html = fence('python', 'print("<b>")')
  expect(html).toContain('print(&quot;&lt;b&gt;&quot;)')
  expect(html).not.toContain('th-token')
})

it('applies the title, line marks and line numbers from the fence metadata', () => {
  const html = fence('js title="app.js" {2} lineNumbers', 'const a = 1\nconst b = 2')
  expect(html).toContain('<figcaption>app.js</figcaption>')
  expect(html).toContain('lineNumbers')
  expect(html).toContain('<span class="th-line th-line--highlighted" data-line="2">')
})

it('leaves inline code and unlabelled blocks alone', () => {
  expect(render('Use `const` here.')).toContain('<code>const</code>')
  expect(fence('', 'const a = 1')).not.toContain('th-token')
})

it('shows raw HTML as text and never links an executable URL', () => {
  const html = render('<script>alert(1)</script>\n\n[x](javascript:alert(1))')
  expect(html).not.toContain('<script')
  expect(html).toContain('&lt;script&gt;')
  expect(html).not.toContain('javascript:')
  expect(html).not.toContain('<a ')
})

it('opens links in a new tab, keeps one h1 for the page and focusable code', () => {
  const html = render('# Title\n\nSee https://learnia.dev\n\n```\nx\n```')
  expect(html).toContain('<h2>Title</h2>')
  expect(html).toContain('href="https://learnia.dev" target="_blank" rel="noreferrer noopener"')
  expect(html).toMatch(/<pre[^>]*tabindex="0"/i)
})

it('decodes HTML entities in text, never into markup, and leaves them literal in code', () => {
  const html = render('**A &amp; B** &copy; &#60;img&#62; &nope; `&amp;`')
  expect(html).toContain('<strong>A &amp; B</strong> © &lt;img&gt; &amp;nope; ')
  expect(html).toContain('<code>&amp;amp;</code>')
})

it('keeps a leading rule and what follows it', () => {
  expect(render('---\nkept\n---')).toContain('kept')
})

it('hides a half-written marker only while streaming', () => {
  const source = 'Steps:\n\n- one\n-'
  const count = (html: string) => html.split('<li').length - 1
  expect(count(render(source))).toBe(2)
  expect(count(renderToStaticMarkup(<Markdown streaming>{source}</Markdown>))).toBe(1)
})

it('decodes &amp; in link targets, and entities in titles and image text', () => {
  const html = render('[x](https://a.com/?a=1&amp;b=2 "A &copy;") ![B &copy;](https://a.com/i.png)')
  expect(html).toContain('href="https://a.com/?a=1&amp;b=2" title="A ©"')
  expect(html).toContain('aria-label="B © - Load image from a.com"')
  expect(render('[x](javascript&colon;alert(1))')).not.toContain('javascript:')
})

it('shows code as plain text when the tokenizer cannot handle it', () => {
  const html = fence('js', '`${'.repeat(4000))
  expect(html).toContain('`${`${')
  expect(html).not.toContain('th-token')
})

it('ignores fence metadata long enough to multiply the markup', () => {
  const marks = Array(1000).fill('1-9999').join(',')
  expect(fence(`js {${marks}}`, 'a\n'.repeat(1000)).length).toBeLessThan(100_000)
})

it.each([
  'https://a.com/i.png',
  'http://a.com/i.png',
  '//a.com/i.png',
  'https:a.com/i.png',
  'http:/a.com/i.png',
  '/\\\\a.com/i.png',
])('asks before it loads %s', (src) => {
  const html = render(`![Map](${src})`)
  expect(html).not.toContain('<img')
  expect(html).toContain('aria-label="Map - Load image from a.com"')
})

it('shows the images of this site at once', () => {
  expect(render('![Map](/i.png)')).toContain('<img src="/i.png" alt="Map"')
})

it('keeps a linked image apart from its link, so each does one thing', () => {
  const html = render('[**![Map](https://a.com/i.png)**](https://b.com) end')
  expect(html).toMatch(/<a href="https:\/\/b\.com"[^>]*><strong>Map<\/strong><\/a> <button/)
  expect(render('[![](https://a.com/i.png)](https://b.com)')).toContain('>https://b.com</a>')
})

it('adds nothing to the text of a heading, which names a section for the tutor', () => {
  const html = render('## Maps ![Map](https://a.com/i.png)')
  expect(html.replace(/<[^>]+>/g, '')).toBe('Maps ')
})
