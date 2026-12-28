import { packageCourses, parsePackage, type LearniaPackage } from '@learnia/domain'
import { parseMarkdown } from '@tanstack/markdown'
import { READER_OPTIONS } from '#/shared/ui/markdown'
import { externalHost } from '#/shared/ui/markdown-image'

/** The addresses under a node, in no particular order. */
function collect(root: unknown) {
  const images: string[] = []
  const links: string[] = []
  const pending = [root]
  while (pending.length) {
    const node = pending.pop()
    if (typeof node !== 'object' || node === null) continue
    if ('src' in node && typeof node.src === 'string') images.push(node.src)
    if ('href' in node && typeof node.href === 'string') links.push(node.href)
    for (const value of Object.values(node)) pending.push(value)
  }
  return { images, links }
}

/** `[label]: address`, too long for a real one. */
const LONG_REFERENCE = /^( {0,3}\[[^\]\n]+\]:[ \t]*)(\S.{2000,})$/gm

/** The images and links of a lesson, as the reader would show them. */
function addressesOf(markdown: string) {
  // The parser cleans a referenced address again for every use, which can take many seconds with a very
  // long one: a short name stands for it meanwhile.
  const addresses = new Map<string, string>()
  const short = markdown.replace(LONG_REFERENCE, (line: string, label: string, rest: string) => {
    const alone = parseMarkdown(`[x][r]\n\n[r]: ${rest}`, READER_OPTIONS)
    // Not an address after all: the line stayed as a paragraph of its own.
    if (alone.children.length > 1) return line
    const name = `https://${addresses.size}.reference.invalid/`
    addresses.set(name, collect(alone).links[0] ?? '')
    return label + name
  })
  const { images, links } = collect(parseMarkdown(short, READER_OPTIONS))
  const restore = (address: string) => addresses.get(address) ?? address
  return { images: images.map(restore), links: links.map(restore) }
}

const hostsOf = (addresses: string[]) =>
  [...new Set([...new Set(addresses)].map(externalHost).filter(Boolean))].toSorted()

/** Each address is parsed once: a file can repeat a very long one thousands of times. */
function countLocal(addresses: string[]) {
  const local = new Set(
    [...new Set(addresses)].filter((item) => /^[/\\]/.test(item) && !externalHost(item)),
  )
  return addresses.filter((item) => local.has(item)).length
}

/** What the author should know about a file. It loads nothing. */
export function inspectPackage(pkg: LearniaPackage) {
  const texts = packageCourses(pkg)
    .flatMap((course) => course.modules)
    .flatMap((mod) => mod.lessons)
    .map((lesson) => lesson.contentMarkdown)
  const lessons = texts.map(addressesOf)
  const images = lessons.flatMap((lesson) => lesson.images)
  const links = lessons.flatMap((lesson) => lesson.links)
  return {
    emptyLessons: texts.filter((text) => !text.trim()).length,
    imageHosts: hostsOf(images),
    linkHosts: hostsOf(links),
    /** Addresses of the instance the file comes from. */
    localLinks: countLocal([...images, ...links]),
  }
}

export type PackageNotes = ReturnType<typeof inspectPackage>

/** Null when the file is not valid; the API explains why. */
export function openPackage(text: string) {
  const result = parsePackage(text)
  return result.ok ? { pkg: result.package, notes: inspectPackage(result.package) } : null
}
