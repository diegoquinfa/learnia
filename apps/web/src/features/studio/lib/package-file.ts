import { packageCourses, parsePackage, type LearniaPackage } from '@learnia/domain'
import { parseMarkdown } from '@tanstack/markdown'
import { EXTENSIONS } from '#/shared/ui/markdown'
import { externalHost } from '#/shared/ui/markdown-image'

/** The images and links of a lesson, as the reader would show them. */
function addressesOf(markdown: string) {
  const images: string[] = []
  const links: string[] = []
  const pending: unknown[] = [parseMarkdown(markdown, { extensions: EXTENSIONS })]
  while (pending.length) {
    const node = pending.pop()
    if (typeof node !== 'object' || node === null) continue
    if ('src' in node && typeof node.src === 'string') images.push(node.src)
    if ('href' in node && typeof node.href === 'string') links.push(node.href)
    for (const value of Object.values(node)) pending.push(value)
  }
  return { images, links }
}

const hostsOf = (addresses: string[]) =>
  [...new Set(addresses.map(externalHost).filter(Boolean))].toSorted()

const isLocal = (address: string) => /^[/\\]/.test(address) && !externalHost(address)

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
    localLinks: [...images, ...links].filter(isLocal).length,
  }
}

export type PackageNotes = ReturnType<typeof inspectPackage>

/** Null when the file is not valid; the API explains why. */
export function openPackage(text: string) {
  const result = parsePackage(text)
  return result.ok ? { pkg: result.package, notes: inspectPackage(result.package) } : null
}
