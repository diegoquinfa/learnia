import { autolinksExtension } from '@tanstack/markdown/extensions/autolinks'
import { streamingMarkdownExtension } from '@tanstack/markdown/extensions/streaming'
import { Markdown as Document, type MarkdownComponents } from '@tanstack/markdown/react'
import type { InlineNode, MarkdownExtension } from '@tanstack/markdown'
import { decodeNamedCharacterReference } from 'decode-named-character-reference'
import type { ComponentProps } from 'react'
import { highlightCode } from '#/shared/lib/highlighter'
import { cn } from '#/shared/lib/utils'
import { externalHost, MarkdownImage } from './markdown-image'

const ENTITY = /&(#[xX][\da-fA-F]{1,6}|#\d{1,7}|[\da-zA-Z]+);/g
const decodeEntity = (match: string, name: string) => {
  if (name[0] !== '#') return decodeNamedCharacterReference(name) || match
  const code = Number(name[1] === 'x' || name[1] === 'X' ? `0${name.slice(1)}` : name.slice(1))
  return code <= 0x10ffff ? String.fromCodePoint(code) : match
}

// URLs were already checked for unsafe schemes, so only `&amp;` is safe to decode there.
const decodeUrl = (url: string) => url.replace(/&amp;/g, '&')
const decode = (value: string) => value.replace(ENTITY, decodeEntity)

/** Swaps the external images of a link for their text, and collects them in `images`. */
const takeImages = (nodes: InlineNode[], images: InlineNode[], untitled: string): InlineNode[] =>
  nodes.map((node) => {
    if (node.type === 'image' && externalHost(node.src)) {
      images.push(node)
      return { type: 'text', value: node.alt || untitled }
    }
    return 'children' in node
      ? ({
          ...node,
          children: takeImages(node.children as InlineNode[], images, untitled),
        } as InlineNode)
      : node
  })

const decodeText = (nodes: InlineNode[]): InlineNode[] =>
  nodes.flatMap((node) => {
    if (node.type === 'text') return { ...node, value: decode(node.value) }
    if (node.type === 'image')
      return {
        ...node,
        src: decodeUrl(node.src),
        alt: decode(node.alt),
        ...(node.title && { title: decode(node.title) }),
      }
    if (node.type === 'link') {
      const href = decodeUrl(node.href)
      // The button that loads an image cannot sit inside a link, so it follows it.
      const images: InlineNode[] = []
      // A link that is only an image without a description is named by its address.
      const untitled = node.children.length === 1 ? href : ''
      const children = takeImages(decodeText(node.children), images, untitled)
      return [
        { ...node, href, ...(node.title && { title: decode(node.title) }), children },
        ...images.flatMap((image): InlineNode[] => [{ type: 'text', value: ' ' }, image]),
      ]
    }
    return 'children' in node
      ? ({ ...node, children: decodeText(node.children as InlineNode[]) } as InlineNode)
      : node
  })

// The parser keeps `&amp;` literal; the lesson projection, and authors, expect the character.
const entities: MarkdownExtension = { name: 'entities', transformInline: decodeText }

// Only the syntax the product needs: the core profile, entities and bare http(s) links.
const EXTENSIONS = [entities, autolinksExtension()]
/** How a lesson is read, for whoever needs its structure and not its page. */
export const READER_OPTIONS = { extensions: EXTENSIONS, headingIds: false, frontmatter: false }
const STREAMING = [...EXTENSIONS, streamingMarkdownExtension()]

const components: MarkdownComponents = {
  // The page owns the only h1.
  h1: 'h2',
  a: ({ href, children, title }: ComponentProps<'a'>) =>
    // A blocked URL arrives empty: keep the label, drop the link.
    href ? (
      <a href={href} title={title} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    ) : (
      <>{children}</>
    ),
  img: ({ src, alt, title }: ComponentProps<'img'>) =>
    src ? <MarkdownImage src={src} alt={alt} title={title} /> : <>{alt}</>,
  table: ({ children }: ComponentProps<'table'>) => (
    // Wide tables scroll on their own, by keyboard too, instead of widening the page.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div tabIndex={0} className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
  // Focusable so keyboard users can scroll wide code.
  // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
  pre: (props: ComponentProps<'pre'>) => <pre {...props} tabIndex={0} />,
}

/** Lesson and AI text. Raw HTML is shown as text, executable URLs are dropped and external images wait. */
export function Markdown({
  children,
  streaming = false,
  className,
}: {
  children: string
  /** True while the text is still arriving: a half-written marker stays hidden. */
  streaming?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        'prose prose-learnia md:prose-lg max-w-prose [&>*:first-child]:mt-0 [&>*:last-child]:mb-0',
        className,
      )}
    >
      <Document
        components={components}
        {...READER_OPTIONS}
        extensions={streaming ? STREAMING : EXTENSIONS}
        highlighter={highlightCode}
      >
        {children}
      </Document>
    </div>
  )
}
