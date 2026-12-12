import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { gfm } from 'micromark-extension-gfm'
import { z } from 'zod'

/** Bump when projection rules change, so revisions issued under old rules stop matching. */
export const LESSON_PROJECTION_VERSION = 1

/** Longest selection the tutor accepts, in UTF-16 code units of the projected text. */
export const MAX_FOCUS_SELECTION = 2000

/** Response header carrying the server-verified focus of a tutor turn, as JSON. */
export const TUTOR_FOCUS_HEADER = 'Learnia-Tutor-Focus'

/**
 * A top-level block under a heading. `text` is the visible text of a prose paragraph,
 * the coordinate space of a selection; null when it cannot be mapped unambiguously.
 */
export type LessonBlock = { markdown: string; text: string | null }

/** Blocks under one heading. Section 0 is the introduction (heading null). */
export type LessonSection = { heading: string | null; blocks: LessonBlock[] }

export type LessonProjection = { revision: string; sections: LessonSection[] }

type MdNode = {
  type: string
  value?: string
  url?: string
  children?: MdNode[]
  position?: { start: { offset?: number }; end: { offset?: number } }
}

// Inline nodes whose rendered text is exactly their visible text.
const MAPPABLE = new Set(['text', 'emphasis', 'strong', 'delete', 'link', 'inlineCode', 'break'])

const visible = (node: MdNode): string =>
  node.type === 'break'
    ? '\n'
    : node.type === 'text' || node.type === 'inlineCode'
      ? (node.value ?? '')
      : node.type === 'html' || node.type === 'image'
        ? ''
        : (node.children ?? []).map(visible).join('')

/**
 * Links the reader surely keeps. Its sanitizer and link hardening replace other targets
 * with "label [blocked]", so a paragraph holding one is not mappable.
 */
function keptLink(url = ''): boolean {
  if (/^(#|\/|\.\.?\/)/.test(url)) return true
  // The sanitizer matches protocols case-sensitively: "HTTPS://" is blocked.
  if (!/^(https?|mailto):/.test(url)) return false
  try {
    return Boolean(new URL(url))
  } catch {
    return false
  }
}

const mappable = (node: MdNode): boolean =>
  MAPPABLE.has(node.type) &&
  (node.type !== 'link' || keptLink(node.url)) &&
  (node.children ?? []).every(mappable)

/** cyrb53 over UTF-16 code units: synchronous on both sides; identifies, not secures. */
function fingerprint(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ code, 2654435761)
    h2 = Math.imul(h2 ^ code, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

/**
 * Shared, versioned projection of lesson Markdown, parsed like the reader (CommonMark +
 * GFM). Browser and server use it to name a passage by section, block and range.
 */
export function projectLesson(markdown: string): LessonProjection {
  const tree = fromMarkdown(markdown, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()],
  }) as MdNode
  const sections: LessonSection[] = [{ heading: null, blocks: [] }]
  for (const node of tree.children ?? []) {
    if (node.type === 'heading') sections.push({ heading: visible(node), blocks: [] })
    // Definitions render nothing.
    else if (node.type !== 'definition') {
      sections.at(-1)!.blocks.push({
        markdown: markdown.slice(node.position?.start.offset, node.position?.end.offset),
        text:
          node.type === 'paragraph' && (node.children ?? []).every(mappable) ? visible(node) : null,
      })
    }
  }
  return { revision: `v${LESSON_PROJECTION_VERSION}-${fingerprint(markdown)}`, sections }
}

const ordinal = z.number().int().min(0).max(100_000)
const revision = z.string().min(1).max(64)

/** Optional tutor focus: what the learner points at, in projection coordinates. */
export const tutorFocusSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('selection'),
      revision,
      section: ordinal,
      block: ordinal,
      start: z.number().int().min(0).max(1_000_000),
      end: z.number().int().min(0).max(1_000_000),
    }),
    z.strictObject({ kind: z.literal('section'), revision, section: ordinal }),
    // A weaker hint from the reading position: discarded, not rejected, when stale.
    z.strictObject({ kind: z.literal('viewport'), revision, section: ordinal }),
  ])
  .refine((focus) => focus.kind !== 'selection' || focus.end > focus.start, {
    message: 'Selection range must be nonempty and end-exclusive',
    path: ['end'],
  })

export type TutorFocus = z.infer<typeof tutorFocusSchema>
