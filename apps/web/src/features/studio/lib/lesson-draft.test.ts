import { expect, it } from 'vitest'
import { clearDraft, draftKey, readDraft, writeDraft } from './lesson-draft'

const memory = () => {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  }
}
const saved = { title: 'Lesson', contentMarkdown: 'Saved' }
const draft = { value: { title: 'Lesson', contentMarkdown: 'Typed' }, base: saved }

it('keeps one draft per user and lesson until it is cleared', () => {
  const storage = memory()
  writeDraft(draftKey('ana', 'l1'), draft, storage)
  expect(readDraft(draftKey('ana', 'l1'), saved, storage)).toEqual({ ...draft, stale: false })
  expect(readDraft(draftKey('bob', 'l1'), saved, storage)).toBeNull()
  expect(readDraft(draftKey('ana', 'l2'), saved, storage)).toBeNull()
  clearDraft(draftKey('ana', 'l1'), storage)
  expect(readDraft(draftKey('ana', 'l1'), saved, storage)).toBeNull()
})

it('flags a draft written over a lesson that has changed since', () => {
  const storage = memory()
  writeDraft('k', draft, storage)
  const newer = { ...saved, contentMarkdown: 'Saved elsewhere' }
  expect(readDraft('k', newer, storage)?.stale).toBe(true)
})

it('offers nothing when the draft matches the lesson or cannot be read', () => {
  const storage = memory()
  writeDraft('k', draft, storage)
  expect(readDraft('k', draft.value, storage)).toBeNull()
  storage.setItem('k', '{"value":')
  expect(readDraft('k', saved, storage)).toBeNull()
  storage.setItem('k', '{"value":{}}')
  expect(readDraft('k', saved, storage)).toBeNull()
})

const broken = () => {
  throw new Error('denied')
}

it('never fails when the browser refuses storage', () => {
  const storage = { getItem: broken, setItem: broken, removeItem: broken }
  expect(() => writeDraft('k', draft, storage)).not.toThrow()
  expect(() => clearDraft('k', storage)).not.toThrow()
  expect(readDraft('k', saved, storage)).toBeNull()
})
