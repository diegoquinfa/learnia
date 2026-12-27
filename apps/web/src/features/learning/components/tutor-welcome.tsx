import { m } from '@learnia/i18n/messages'
import {
  ArrowRightIcon,
  BookOpenIcon,
  CompassIcon,
  LightbulbIcon,
  SlidersHorizontalIcon,
} from 'lucide-react'
import { Button } from '#/shared/ui/button'
import { rowsClass } from '#/shared/ui/page'
import { type TutorStarter, tutorStarters } from '../lib/tutor-starters'

const ICONS = {
  explain: BookOpenIcon,
  example: LightbulbIcon,
  guide: CompassIcon,
  personalize: SlidersHorizontalIcon,
}

/** Local empty state: no model call until the learner picks a starter or sends a question. */
export function TutorWelcome({
  lessonTitle,
  showPersonalize = false,
  onStart,
}: {
  lessonTitle: string
  showPersonalize?: boolean
  onStart: (starter: TutorStarter) => void
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="label-mono text-muted-foreground">{m.learning_tutor_welcome()}</h3>
      <ul className={rowsClass}>
        {tutorStarters(lessonTitle, { showPersonalize }).map((starter) => {
          const Icon = ICONS[starter.id]
          return (
            <li key={starter.id}>
              <Button
                variant="ghost"
                className="group h-auto w-full justify-start gap-3 px-1 py-2.5 text-left text-base font-normal whitespace-normal hover:bg-surface"
                onClick={() => onStart(starter)}
              >
                <Icon
                  aria-hidden
                  className="text-muted-foreground transition-colors group-hover:text-signal"
                />
                <span className="flex-1">{starter.label}</span>
                <span className="label-mono text-muted-foreground">
                  {starter.style === 'qa' ? m.learning_tutor_qa() : m.learning_tutor_socratic()}
                </span>
                <ArrowRightIcon
                  aria-hidden
                  className="text-faint transition-transform duration-300 ease-out-expo group-hover:translate-x-0.5 group-hover:text-ink"
                />
              </Button>
            </li>
          )
        })}
      </ul>
      <p className="text-sm text-muted-foreground">{m.learning_tutor_accuracy()}</p>
    </section>
  )
}
