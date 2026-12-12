export type AttemptCell = 'correct' | 'incorrect' | 'missing'

type AttemptResultLike = { questionId: string; prompt: string; correct: boolean }

/**
 * Questions x attempts, oldest first. Attempts without stored results are
 * left out; question rows come from the latest attempt that has results.
 * A question an older attempt never had is `missing`, not `incorrect`.
 */
export function attemptsTable<R extends AttemptResultLike>(
  attempts: ReadonlyArray<{
    id: string
    score: number
    maxScore: number
    results: R[] | null
  }>,
) {
  const withResults = attempts.toReversed().filter((attempt) => attempt.results !== null)
  const latestResults = withResults.at(-1)?.results ?? null
  return {
    attempts: withResults.map(({ id, score, maxScore }) => ({ id, score, maxScore })),
    questions: (latestResults ?? []).map((question) => ({
      questionId: question.questionId,
      prompt: question.prompt,
      cells: withResults.map((attempt): AttemptCell => {
        const found = attempt.results?.find((r) => r.questionId === question.questionId)
        if (!found) return 'missing'
        return found.correct ? 'correct' : 'incorrect'
      }),
    })),
    latestResults,
  }
}
