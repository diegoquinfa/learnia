/** Stepper state for one question at a time: position plus whether the current question can be left. */
export function quizStep(
  questions: ReadonlyArray<{ id: string }>,
  selected: Readonly<Record<string, number>>,
  index: number,
) {
  const question = questions[index]
  const currentAnswered = question !== undefined && selected[question.id] !== undefined
  return {
    answered: questions.filter(({ id }) => selected[id] !== undefined).length,
    currentAnswered,
    isFirst: index <= 0,
    isLast: index >= questions.length - 1,
    canAdvance: currentAnswered,
  }
}
