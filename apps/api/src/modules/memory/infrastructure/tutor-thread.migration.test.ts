import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'

const dir = path.resolve(import.meta.dirname, '../../../../../../packages/db/migrations')
const TARGET = '0011_thread_integrity.sql'

const apply = (db: DatabaseSync, file: string) => {
  for (const statement of fs
    .readFileSync(path.join(dir, file), 'utf8')
    .split('--> statement-breakpoint')) {
    if (statement.trim()) db.exec(statement)
  }
}

it('0011 keeps every pre-existing row while enforcing one active thread and unique positions', () => {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .toSorted()
  for (const file of files.filter((f) => f < TARGET)) apply(db, file)
  // Earlier migrations re-enable foreign keys; only the tables under test are seeded.
  db.exec(`
    PRAGMA foreign_keys = OFF;
    INSERT INTO tutor_threads (id, user_id, course_id, lesson_id, title, status, created_at, updated_at) VALUES
      ('old', 'u', 'c', 'l', 'T', 'active', 1, 1),
      ('new', 'u', 'c', 'l', 'T', 'active', 2, 2);
    INSERT INTO tutor_thread_messages (id, thread_id, user_id, role, content, position, created_at) VALUES
      ('a', 'new', 'u', 'user', 'A', 0, 1),
      ('b', 'new', 'u', 'assistant', 'B', 0, 2),
      ('c', 'new', 'u', 'user', 'C', 1, 3);
  `)
  apply(db, TARGET)
  expect(db.prepare('SELECT id, status FROM tutor_threads ORDER BY id').all()).toEqual([
    { id: 'new', status: 'active' },
    { id: 'old', status: 'archived' },
  ])
  expect(
    db.prepare('SELECT id, position FROM tutor_thread_messages ORDER BY position').all(),
  ).toEqual([
    { id: 'a', position: 0 },
    { id: 'b', position: 1 },
    { id: 'c', position: 2 },
  ])
  expect(() =>
    db.exec(
      "INSERT INTO tutor_threads (id, user_id, course_id, lesson_id, title, status, created_at, updated_at) VALUES ('x', 'u', 'c', 'l', 'T', 'active', 3, 3)",
    ),
  ).toThrow(/UNIQUE/)
  expect(() =>
    db.exec(
      "INSERT INTO tutor_thread_messages (id, thread_id, user_id, role, content, position, created_at) VALUES ('d', 'new', 'u', 'user', 'D', 2, 4)",
    ),
  ).toThrow(/UNIQUE/)
})
