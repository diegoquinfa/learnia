import { m } from '@learnia/i18n/messages'
import { Button } from '#/shared/ui/button'
import { rowsClass } from '#/shared/ui/page'
import { type TutorStarter, tutorStarters } from '../lib/tutor-starters'

/** Local empty state: no model call until the learner picks a starter or sends a question. */
export function TutorWelcome({
  lessonTitle,
  onStart,
}: {
  lessonTitle: string
  onStart: (starter: TutorStarter) => void
}) {
  return (
    <section className="flex flex-col gap-4">
      <h3 className="label-mono text-muted-foreground">{m.learning_tutor_welcome()}</h3>
      <ul className={rowsClass}>
        {tutorStarters(lessonTitle).map((starter) => (
          <li key={starter.id}>
            <Button
              variant="ghost"
              className="h-auto w-full justify-between gap-4 px-0 py-4 text-left text-base font-normal whitespace-normal hover:bg-transparent"
              onClick={() => onStart(starter)}
            >
              <span>{starter.label}</span>
              <span className="label-mono text-muted-foreground">
                {starter.style === 'qa' ? m.learning_tutor_qa() : m.learning_tutor_socratic()}
              </span>
            </Button>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{m.learning_tutor_accuracy()}</p>
    </section>
  )
}
