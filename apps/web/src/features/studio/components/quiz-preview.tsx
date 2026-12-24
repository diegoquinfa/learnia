import type { QuizDraft } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'

/** A drafted quiz to read, with its right answers marked. */
export function QuizPreview({ draft }: { draft: QuizDraft }) {
  return (
    <ol className="flex list-decimal flex-col gap-6 pl-6 text-base text-ink">
      {draft.questions.map((question) => (
        <li key={question.prompt}>
          {question.prompt}
          <ul className="mt-2 flex flex-col gap-1 text-soft">
            {question.options.map((option, index) => (
              <li key={option}>
                {index === question.correctIndex ? (
                  <span className="text-correct">
                    <span className="sr-only">{m.studio_correct_prefix()}</span>
                    <span aria-hidden>✓ </span>
                    {option}
                  </span>
                ) : (
                  option
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}
