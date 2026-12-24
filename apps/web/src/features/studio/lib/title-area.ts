import type { KeyboardEvent } from 'react'

/** A title typed at its real size: it wraps like a textarea, and Enter saves like an input. */
export const titleArea = {
  rows: 1,
  autoComplete: 'off',
  onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    event.currentTarget.form?.requestSubmit()
  },
}

/** Fields that sit in the text they become, over a single line. */
export const inPlaceClass =
  'min-h-0 resize-none field-sizing-content border-0 border-b bg-transparent px-0'
