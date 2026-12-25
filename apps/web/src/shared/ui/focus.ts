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

/** After a rejected submit: the error may be far from the button that sent it. */
export function focusInvalid(form: Element | null) {
  // The errors are on the page from the next frame.
  requestAnimationFrame(() =>
    form?.querySelector<HTMLElement>('[aria-invalid=true], [data-invalid]')?.focus(),
  )
}
