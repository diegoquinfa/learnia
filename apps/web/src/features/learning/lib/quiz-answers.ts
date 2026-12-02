/** The answers in question order, or the index of the first question without one. */
export function collectAnswers(
  questions: ReadonlyArray<{ id: string }>,
  selected: Readonly<Record<string, number>>,
): { answers: number[] } | { missing: number } {
  const missing = questions.findIndex(({ id }) => selected[id] === undefined)
  if (missing !== -1) return { missing }
  return { answers: questions.map(({ id }) => selected[id]!) }
}
