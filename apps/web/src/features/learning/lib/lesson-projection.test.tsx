import { projectLesson } from '@learnia/domain'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Markdown } from '#/shared/ui/markdown'

// The lesson reader's own renderer; the projection must see the same visible text.
const LESSON = [
  'Usa *ser* y **estar** con _cuidado_: está, é, ñandú 👩🏽‍🏫.',
  '',
  '## Formas',
  '',
  'She is a [doctor](https://example.com/doctor "Doctor"). See `is`, ~~are~~ & www.learnia.dev.',
  '',
  'She is a doctor.',
  '',
  '## Formas',
  '',
  'She is a doctor.  ',
  'They are friends 🎉 &amp; more.',
  '',
  '```ts',
  'const be = "is"',
  '```',
  '',
  '### Ejemplo con *énfasis* y [enlace](/x)',
  '',
  'Última línea con **negrita _anidada_**.',
].join('\n')

// DOM textContent: a <br> adds nothing; the renderer emits a "\n" text node after it.
const decode = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, '&')

/** Headings and paragraphs, in document order, as the browser would show their text. */
function rendered(markdown: string) {
  const html = renderToStaticMarkup(<Markdown>{markdown}</Markdown>)
  return [...html.matchAll(/<(h[1-6]|p)\b[^>]*>([\s\S]*?)<\/\1>/g)].map(([, tag, inner]) => ({
    tag: tag === 'p' ? 'p' : 'h',
    text: decode(inner ?? ''),
  }))
}

it('matches the visible text of headings and paragraphs rendered by the lesson reader', () => {
  const { sections } = projectLesson(LESSON)
  const projected = sections.flatMap(({ heading, blocks }) => [
    ...(heading === null ? [] : [{ tag: 'h', text: heading }]),
    ...blocks.flatMap(({ text }) => (text === null ? [] : [{ tag: 'p', text }])),
  ])
  const shown = rendered(LESSON)

  expect(shown).toEqual(projected)
  // Repeated headings and repeated sentences stay distinct by ordinal.
  expect(sections.map(({ heading }) => heading)).toEqual([
    null,
    'Formas',
    'Formas',
    'Ejemplo con énfasis y enlace',
  ])
  expect(sections[1]?.blocks[1]?.text).toBe('She is a doctor.')
  expect(sections[2]?.blocks[0]?.text).toBe('She is a doctor.\nThey are friends 🎉 & more.')
  // Fenced code is a block with no selectable text and no paragraph in the page.
  expect(sections[2]?.blocks[1]?.text).toBeNull()
})

it('never maps a paragraph whose link the reader may block', () => {
  const urls = [
    'page.html',
    'HTTPS://X.ORG',
    'ftp://x.org/f',
    'javascript:alert(1)',
    'data:text/plain,hi',
    'file:///etc',
    'vbscript:x',
    'tel:+123',
    '',
    '#anchor',
    './rel',
    '../up',
    '//cdn.example.com/x',
    'mailto:a@b.c',
  ]
  for (const url of urls) {
    for (const markdown of [`A [lbl](${url}) z.`, `A **[lbl](${url})** z.`]) {
      const text = projectLesson(markdown).sections[0]?.blocks[0]?.text
      expect(text === null || text === rendered(markdown)[0]?.text, markdown).toBe(true)
    }
  }
  expect(projectLesson('A [lbl](page.html) z.').sections[0]?.blocks[0]?.text).toBeNull()
  // Supported links and autolinks stay selectable.
  for (const markdown of [
    'A [lbl](https://example.com/a) z.',
    'A [lbl](/guide) z.',
    'Visit <https://learnia.dev>, https://example.com/a, www.learnia.dev and me@example.com.',
  ]) {
    const text = projectLesson(markdown).sections[0]?.blocks[0]?.text
    expect(text).not.toBeNull()
    expect(text).toBe(rendered(markdown)[0]?.text)
  }
})
