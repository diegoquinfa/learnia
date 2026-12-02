/** Moves focus to something that stays on the page when the focused control is about to go. */
export function focusStatic(element: Element | null | undefined) {
  if (!(element instanceof HTMLElement)) return
  element.tabIndex = -1
  element.focus({ preventScroll: true })
}

/** For a list row about to be removed: Tab continues from the same place. */
export function focusBefore(row: Element | null | undefined) {
  focusStatic(row?.previousElementSibling ?? row?.parentElement)
}
