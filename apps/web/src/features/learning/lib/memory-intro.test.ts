import { expect, it } from 'vitest'
import { introducesMemory } from './memory-intro'

const fakeStorage = () => {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  }
}

it('introduces the memory in one reply only, and keeps it there when the panel reopens', () => {
  const storage = fakeStorage()
  expect(introducesMemory('reply-1', storage)).toBe(true)
  expect(introducesMemory('reply-2', storage)).toBe(false)
  expect(introducesMemory('reply-1', storage)).toBe(true)
})

it('stays quiet when the browser cannot remember that it was shown', () => {
  const blocked = {
    getItem: () => null,
    setItem: () => {
      throw new Error('blocked')
    },
  }
  expect(introducesMemory('reply-1', blocked)).toBe(false)
})
