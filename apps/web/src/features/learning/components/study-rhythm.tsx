import { m } from '@learnia/i18n/messages'
import { ClientOnly } from '@tanstack/react-router'
import { useState } from 'react'
import { getLocale } from '#/shared/i18n/locale'
import { cn } from '#/shared/lib/utils'
import { Skeleton } from '#/shared/ui/feedback'
import { Section } from '#/shared/ui/page'
import { studyRhythm, type StudyEvent } from '../lib/study-rhythm'

/** Twelve weeks of real study, one line per day. */
export function StudyRhythm({ activity }: { activity: StudyEvent[] }) {
  if (activity.length === 0) return null
  return (
    <Section
      title={m.learning_rhythm_title()}
      action={<span className="label-mono text-muted-foreground">{m.learning_rhythm_range()}</span>}
    >
      {/* Days are the learner's own, and only the browser knows the time zone. */}
      <ClientOnly fallback={<Skeleton className="h-44 w-full md:h-56" />}>
        <Rhythm activity={activity} />
      </ClientOnly>
    </Section>
  )
}

function Rhythm({ activity }: { activity: StudyEvent[] }) {
  const [now] = useState(() => new Date())
  const rhythm = studyRhythm(activity, now)
  const day = new Intl.DateTimeFormat(getLocale(), { day: 'numeric', month: 'short' })
  const stats = [
    { label: m.learning_rhythm_lessons(), value: rhythm.lessons },
    { label: m.learning_rhythm_quizzes(), value: rhythm.quizzes },
    { label: m.learning_rhythm_days(), value: rhythm.activeDays },
  ]
  return (
    <div className="flex flex-col gap-6 md:gap-10">
      <dl className="grid grid-cols-[auto_auto_auto] justify-between gap-4 md:grid-cols-3 md:gap-6">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse justify-end gap-2">
            <dt className="label-mono text-muted-foreground">{stat.label}</dt>
            <dd className="type-title tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>
      <div aria-hidden className="flex flex-col gap-3">
        <div className="flex h-14 items-end md:h-24">
          {rhythm.days.map(({ date, lessons, quizzes }, index) => {
            const count = lessons + quizzes
            const today = index === rhythm.days.length - 1
            return (
              <div
                key={date.getTime()}
                title={m.learning_rhythm_day({ date: day.format(date), lessons, quizzes })}
                className="group flex h-full flex-1 items-end justify-center"
              >
                <span
                  className={cn(
                    'w-px origin-bottom animate-rise transition-colors group-hover:bg-signal',
                    today ? 'bg-signal' : count > 0 ? 'bg-ink' : 'bg-line-strong',
                  )}
                  style={{
                    height: count > 0 ? `${Math.max((count / rhythm.busiest) * 100, 16)}%` : '6%',
                    animationDelay: `${index * 5}ms`,
                  }}
                />
              </div>
            )
          })}
        </div>
        <div className="label-mono flex justify-between text-muted-foreground">
          <span>{day.format(rhythm.days[0]?.date)}</span>
          <span>{m.learning_rhythm_today()}</span>
        </div>
      </div>
    </div>
  )
}
