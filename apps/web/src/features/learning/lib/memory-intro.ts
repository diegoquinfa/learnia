// shortcut: per browser, not per account; move it to the memory settings if that ever matters.
const KEY = 'learnia:memory-intro'

/** Whether this reply may introduce the memory: only the first one ever does, so it never nags. */
export function introducesMemory(turn: string, storage?: Pick<Storage, 'getItem' | 'setItem'>) {
  try {
    const browser = storage ?? window.localStorage
    const first = browser.getItem(KEY) ?? turn
    browser.setItem(KEY, first)
    return first === turn
  } catch {
    return false
  }
}
