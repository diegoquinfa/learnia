import { m } from '@learnia/i18n/messages'
import { Link, linkOptions } from '@tanstack/react-router'

/** The three sides of a course for whoever can edit it. */
export function CourseTabs({ courseId }: { courseId: string }) {
  const params = { courseId }
  const tabs = [
    { link: linkOptions({ to: '/courses/$courseId', params }), label: m.common_course() },
    { link: linkOptions({ to: '/courses/$courseId/edit', params }), label: m.learning_edit() },
    { link: linkOptions({ to: '/courses/$courseId/people', params }), label: m.learning_people() },
  ]
  return (
    <nav aria-label={m.learning_course_sections()} className="flex gap-8 border-b border-line">
      {tabs.map(({ link, label }) => (
        <Link
          key={link.to}
          {...link}
          activeOptions={{ exact: true }}
          className="label-mono relative flex h-11 items-center text-muted-foreground transition-colors hover:text-ink aria-[current=page]:text-ink aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:-bottom-px aria-[current=page]:after:h-px aria-[current=page]:after:bg-signal"
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
