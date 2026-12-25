import type { LessonProjection, TutorFocus } from '@learnia/domain'
import { useEffect, useEffectEvent, useState, type RefObject } from 'react'
import {
  pickFocus,
  placeToolbar,
  type Endpoint,
  type Located,
  type Rendered,
} from '../lib/lesson-selection'

/** The reader's Markdown root, its top-level children and where each sits in the projection. */
export type PassageMap = {
  root: Element
  elements: Element[]
  rendered: Rendered[]
  located: Located[] | null
}

/** A deliberate selection in the lesson body, captured before anything takes focus. */
export type PassagePick = {
  quote: string
  focus: TutorFocus | null
  exact: boolean
  /** Exact but for its length: the toolbar asks for a shorter passage. */
  tooLong?: true
  /** Offsets from the wrapper: the selection's first line and its paragraph's bottom. */
  above: number
  below: number
  left: number
}

const length = (element: Element | undefined) => element?.textContent?.length ?? 0

/** A range boundary as a top-level child and a UTF-16 offset in its text. */
function endpoint({ root, elements }: PassageMap, node: Node, offset: number): Endpoint | null {
  if (node === root) {
    const next = root.childNodes[offset]
    if (!next) {
      const index = elements.length - 1
      return index < 0 ? null : { index, offset: length(elements[index]) }
    }
    node = next
    offset = 0
  }
  let top: Node | null = node
  while (top && top.parentNode !== root) top = top.parentNode
  const index = elements.indexOf(top as Element)
  if (index < 0) return null
  const range = document.createRange()
  range.setStart(top!, 0)
  range.setEnd(node, offset)
  // Text nodes only, like textContent: the coordinate space of the projection.
  return { index, offset: range.toString().length }
}

/** Shows passage actions only once a pointer or keyboard selection settles in the body. */
export function useLessonSelection(
  projection: LessonProjection,
  mapRef: RefObject<PassageMap | null>,
  wrapRef: RefObject<HTMLElement | null>,
) {
  const [pick, setPick] = useState<PassagePick | null>(null)

  const evaluate = useEffectEvent(() => {
    const map = mapRef.current
    const wrap = wrapRef.current
    const selection = document.getSelection()
    if (!map || !wrap || !selection || selection.isCollapsed || !selection.rangeCount) {
      return setPick(null)
    }
    const range = selection.getRangeAt(0)
    const quote = selection.toString().trim()
    if (!quote || !map.root.contains(range.commonAncestorContainer)) return setPick(null)
    const a = endpoint(map, range.startContainer, range.startOffset)
    let b = endpoint(map, range.endContainer, range.endOffset)
    // A triple-click ends at the start of the next block: keep it in the paragraph.
    if (a && b && b.offset === 0 && b.index > a.index) {
      b = { index: b.index - 1, offset: length(map.elements[b.index - 1]) }
    }
    const picked = a && b ? pickFocus(projection, map.located, map.rendered, a, b) : null
    const block = b ? map.elements[b.index] : undefined
    const rangeRect = range.getBoundingClientRect()
    const wrapRect = wrap.getBoundingClientRect()
    setPick({
      quote,
      focus: picked?.focus ?? null,
      exact: picked?.exact ?? false,
      ...(picked?.tooLong ? { tooLong: true } : {}),
      ...placeToolbar({
        rangeTop: rangeRect.top,
        blockBottom: (block ?? range).getBoundingClientRect().bottom,
        origin: wrapRect.top,
        viewport: window.innerHeight,
        rangeLeft: rangeRect.left,
        originLeft: wrapRect.left,
        width: wrapRect.width,
        viewportWidth: window.innerWidth,
      }),
    })
  })

  useEffect(() => {
    let pressed = false
    let timer = 0
    const down = () => void (pressed = true)
    const up = () => {
      pressed = false
      evaluate()
    }
    const key = (event: KeyboardEvent) => (event.key === 'Escape' ? setPick(null) : evaluate())
    // Mobile handles adjust a selection without a pointerup: wait for it to settle.
    const change = () => {
      window.clearTimeout(timer)
      if (document.getSelection()?.isCollapsed !== false) setPick(null)
      else if (!pressed) timer = window.setTimeout(evaluate, 400)
    }
    document.addEventListener('pointerdown', down)
    document.addEventListener('pointerup', up)
    document.addEventListener('keyup', key)
    document.addEventListener('selectionchange', change)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('keyup', key)
      document.removeEventListener('selectionchange', change)
    }
  }, [])

  return { pick, clear: () => setPick(null) }
}
