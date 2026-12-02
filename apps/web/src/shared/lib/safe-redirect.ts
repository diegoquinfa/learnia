/** Returns a same-origin path, or `/` for anything that could leave the site. */
export function safeRedirect(target: unknown): string {
  if (typeof target !== 'string' || !target.startsWith('/')) return '/'
  const base = 'http://self.invalid'
  if (!URL.canParse(target, base)) return '/'
  const url = new URL(target, base)
  if (url.origin !== base || url.pathname.startsWith('//')) return '/'
  return url.pathname + url.search + url.hash
}
