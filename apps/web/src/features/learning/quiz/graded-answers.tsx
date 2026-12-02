import { m } from '@learnia/i18n/messages'
import { rowsClass } from '#/shared/ui/page'
import type { GradedQuestion } from '../queries'

/** Each answered question with its feedback. The page puts an h2 above it. */
export function GradedAnswers({ answers }: { answers: GradedQuestion[] }) {
  return (
    <ol className={rowsClass}>
      {answers.map((answer) => (
        <li key={answer.questionId} className="flex flex-col gap-3 py-6 text-base">
          <h3 className="type-heading-sm break-words">{answer.prompt}</h3>
          <p className={answer.correct ? 'text-correct' : 'text-ink'}>
            <span aria-hidden>{answer.correct ? '✓ ' : '✕ '}</span>
            <span className="sr-only">
              {answer.correct
                ? m.learning_quiz_correct_prefix()
                : m.learning_quiz_incorrect_prefix()}
            </span>
            {answer.options[answer.selectedIndex]}
          </p>
          {answer.correct ? null : (
            <p className="text-soft">
              <span className="label-mono block pb-1 text-muted-foreground">
                {m.learning_quiz_correct_answer()}
              </span>
              {answer.options[answer.correctIndex]}
            </p>
          )}
          {answer.explanation ? (
            <p className="break-words whitespace-pre-line text-soft">
              {answer.explanation}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  )
}
