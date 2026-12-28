import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { D1Binding } from '@learnia/db'

export function createMemoryD1(): D1Binding {
  const sqlite = new DatabaseSync(':memory:')
  const migrationsDir = path.resolve(
    import.meta.dirname,
    '../../../../packages/db/migrations',
  )
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .toSorted()

  for (const file of sqlFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8')
    for (const statement of sql.split('--> statement-breakpoint')) {
      const trimmed = statement.trim()
      if (trimmed) sqlite.exec(trimmed)
    }
  }

  sqlite.exec('PRAGMA foreign_keys = ON;')

  const MAX_D1_BOUND_PARAMS = 100
  let lastBatch: Promise<void> = Promise.resolve()

  const makeStatement = (query: string, params: unknown[] = []) => {
    const normalized = params.map((value) =>
      value === undefined ? null : value,
    ) as SQLInputValue[]

    const assertParamLimit = () => {
      if (normalized.length > MAX_D1_BOUND_PARAMS) {
        throw new Error(
          `D1_ERROR: too many SQL variables (max ${MAX_D1_BOUND_PARAMS}, got ${normalized.length})`,
        )
      }
    }

    return {
      bind(...nextParams: unknown[]) {
        return makeStatement(query, nextParams)
      },
      async all() {
        assertParamLimit()
        const stmt = sqlite.prepare(query)
        return { results: stmt.all(...normalized), success: true, meta: {} }
      },
      async first<T = Record<string, unknown>>(colName?: string) {
        assertParamLimit()
        const stmt = sqlite.prepare(query)
        const row = stmt.get(...normalized) as Record<string, unknown> | undefined
        if (!row) return null
        return (colName ? row[colName] : row) as T
      },
      async run() {
        assertParamLimit()
        const stmt = sqlite.prepare(query)
        const info = stmt.run(...normalized)
        return { results: [], success: true, meta: info }
      },
      async raw() {
        assertParamLimit()
        const stmt = sqlite.prepare(query)
        const rows = stmt.all(...normalized) as Record<string, unknown>[]
        return rows.map((row) => Object.values(row))
      },
    }
  }

  return {
    prepare: (query: string) => makeStatement(query),
    batch: async (statements: Array<{ all: () => Promise<unknown> }>) => {
      // D1 runs one batch at a time.
      const previous = lastBatch
      let release = () => {}
      lastBatch = new Promise<void>((resolve) => (release = resolve))
      await previous
      sqlite.exec('BEGIN')
      try {
        const results: unknown[] = []
        for (const s of statements) {
          results.push(await s.all())
        }
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      } finally {
        release()
      }
    },
    exec: async (query: string) => {
      sqlite.exec(query)
      return { count: 1, duration: 0 }
    },
  } as unknown as D1Binding
}

export function createTestEnv() {
  return {
    DB: createMemoryD1(),
    BETTER_AUTH_SECRET: 'test-secret-at-least-32-characters-long',
    BETTER_AUTH_URL: 'http://localhost:3000',
    ENCRYPTION_SECRET: 'test-encryption-secret-at-least-32-chars',
  }
}
