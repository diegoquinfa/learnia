/** Where a page of the former `/studio` lives now. */
export function fromStudioUrl(pathname: string): string {
  const path = pathname.replace(/^\/studio/, '').replace(/\/$/, '')
  if (path === '/new') return '/courses/new'
  return /^\/(courses|programs)\/./.test(path) ? `${path}/edit` : '/courses'
}
