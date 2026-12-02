type Search = Record<string, unknown>

// Plain strings, repeated keys kept: the router's JSON default would rewrite Better Auth's signed OAuth query.
export function parseSearch(search: string): Search {
  const params = new URLSearchParams(search)
  return Object.fromEntries(
    [...new Set(params.keys())].map((key) => {
      const values = params.getAll(key)
      return [key, values.length > 1 ? values : values[0]]
    }),
  )
}

export function stringifySearch(search: Search): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(search)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null) params.append(key, String(item))
    }
  }
  const query = params.toString()
  return query ? `?${query}` : ''
}
