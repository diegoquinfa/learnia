import { useEffect, useState } from 'react'

const KEY = 'learnia:tutor-width'
// The lesson keeps at least this much room beside the panel.
const LESSON_ROOM = 480

export const TUTOR_WIDTH = { min: 340, max: 760, initial: 400, step: 24 }

/** Keeps the panel between its minimum and what still leaves the lesson readable. */
export function clampTutorWidth(width: number, viewport = Number.POSITIVE_INFINITY) {
  const ceiling = Math.max(TUTOR_WIDTH.min, Math.min(TUTOR_WIDTH.max, viewport - LESSON_ROOM))
  return Math.round(Math.min(Math.max(width, TUTOR_WIDTH.min), ceiling))
}

// Through `window`, so server rendering and tests without storage simply skip it.
const storage = () => (typeof window === 'undefined' ? undefined : window.localStorage)

function savedWidth() {
  try {
    const saved = Number(storage()?.getItem(KEY))
    return saved ? clampTutorWidth(saved) : TUTOR_WIDTH.initial
  } catch {
    return TUTOR_WIDTH.initial
  }
}

/** The desktop panel width, remembered across lessons. */
export function useTutorWidth() {
  const [width, setWidth] = useState(savedWidth)
  useEffect(() => {
    try {
      storage()?.setItem(KEY, String(width))
    } catch {
      // Storage disabled: the width just isn't remembered.
    }
  }, [width])
  return {
    width,
    resize: (next: number) => setWidth(clampTutorWidth(next, window.innerWidth)),
  }
}
