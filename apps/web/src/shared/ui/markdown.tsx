import hljs from 'highlight.js/lib/common'
import type { ComponentProps, JSX } from 'react'
import { Streamdown, type Components } from 'streamdown'
import { cn } from '#/shared/lib/utils'

type Tag = keyof JSX.IntrinsicElements

// Plain elements so `prose-learnia` styles them; Streamdown's own ones bring their theme.
function plain(tag: Tag) {
  const Element = tag as 'div'
  return ({ node: _node, ...props }: ComponentProps<'div'> & { node?: unknown }) => (
    <Element {...props} className={undefined} />
  )
}

const PLAIN_TAGS = [
  'p', 'ul', 'ol', 'li', 'strong', 'em', 'blockquote', 'hr',
  'thead', 'tbody', 'tr', 'th', 'td',
] as const

const components = {
  ...Object.fromEntries(PLAIN_TAGS.map((tag) => [tag, plain(tag)])),
  // The page owns the only h1.
  h1: plain('h2'),
  h2: plain('h2'),
  h3: plain('h3'),
  h4: plain('h4'),
  h5: plain('h5'),
  h6: plain('h6'),
  a: ({ href, children }: ComponentProps<'a'>) => (
    <a href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  ),
  img: ({ src, alt }: ComponentProps<'img'>) => (
    <img src={src} alt={alt ?? ''} loading="lazy" />
  ),
  table: ({ children }: ComponentProps<'table'>) => (
    // Wide tables scroll on their own, by keyboard too, instead of widening the page.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div tabIndex={0} className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
  pre: ({ children }: ComponentProps<'pre'>) => (
    // Focusable so keyboard users can scroll wide code.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <pre tabIndex={0}>{children}</pre>
  ),
  code: ({ className, children }: ComponentProps<'code'>) => {
    const language = /language-(\S+)/.exec(className ?? '')?.[1]
    if (!language || !hljs.getLanguage(language)) return <code>{children}</code>
    // highlight.js escapes the source before adding its spans.
    const html = hljs.highlight(String(children), { language }).value
    // oxlint-disable-next-line react/no-danger
    return <code dangerouslySetInnerHTML={{ __html: html }} />
  },
} as Components

/** Lesson and AI text. Raw HTML is sanitized by Streamdown. */
export function Markdown({
  children,
  streaming = false,
  className,
}: {
  children: string
  /** True while the text is still arriving. */
  streaming?: boolean
  className?: string
}) {
  return (
    <Streamdown
      mode={streaming ? 'streaming' : 'static'}
      components={components}
      className={cn('prose prose-learnia md:prose-lg max-w-prose', className)}
    >
      {children}
    </Streamdown>
  )
}
