import { packageCourses, type LearniaPackage } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { AttributionLine } from '#/features/learning/components/attribution-line'
import { CoursePlate } from '#/features/learning/components/course-plate'
import { Button } from '#/shared/ui/button'
import { COVER_PALETTE } from '#/shared/ui/course-cover'
import { focusStatic } from '#/shared/ui/focus'
import type { PackagePreview as Preview } from '../api/packages.queries'
import type { PackageNotes as Notes } from '../lib/package-file'
import { posterClass } from './cover-editor'
import { PackageNotes } from './package-notes'
import { PackagePath } from './package-path'
import { CoursePile } from './program-cover'

const ignore = () => {}

/** A file as the course or program it would become: its poster beside its path. */
export function PackagePreview({
  pkg,
  notes,
  preview,
  actions,
}: {
  pkg: LearniaPackage
  notes: Notes
  preview: Preview
  actions: ReactNode
}) {
  const courses = packageCourses(pkg)
  const course = pkg.format === 'learnia.course' ? pkg.course : null
  const { title, description } = pkg.format === 'learnia.course' ? pkg.course : pkg.program
  const { counts, contentDigest, duplicate } = preview
  const sizes = [
    ...(course ? [] : [[m.packages_count_courses(), counts.courses] as const]),
    [m.packages_count_modules(), counts.modules],
    [m.packages_count_lessons(), counts.lessons],
    [m.packages_count_quizzes(), counts.quizzes],
    [m.packages_count_questions(), counts.questions],
  ] as const
  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-12">
      <header
        className={`${posterClass} bg-surface`}
        style={course ? { backgroundColor: COVER_PALETTE[course.coverColor] } : undefined}
      >
        <div className="flex flex-col gap-2">
          <p className="label-mono text-soft">
            {course ? m.packages_preview_course() : m.packages_preview_program()}
          </p>
          {/* The button that chose the file is gone: reading goes on from here. */}
          <h1 ref={focusStatic} className="type-heading break-words text-balance outline-none">
            {title}
          </h1>
        </div>
        {course ? (
          <CoursePlate
            course={{ id: contentDigest, coverColor: course.coverColor }}
            rings={course.modules.flatMap((mod) => mod.lessons.map(() => 'todo' as const))}
            className="min-h-32 flex-1"
            artClassName="inset-0 size-full"
          />
        ) : (
          <CoursePile
            courses={courses.map(({ coverColor }, index) => ({
              id: `${contentDigest}-${index}`,
              coverColor,
            }))}
            pointed={null}
            onPoint={ignore}
          />
        )}
        <dl className="flex flex-wrap gap-x-6 gap-y-3">
          {sizes.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1">
              <dt className="label-mono text-soft">{label}</dt>
              <dd className="type-heading-sm tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {duplicate ? (
          <p className="text-sm text-soft">
            {m.packages_duplicate()}{' '}
            <Button asChild variant="link" size="inline">
              {duplicate.kind === 'course' ? (
                <Link to="/courses/$courseId" params={{ courseId: duplicate.id }}>
                  {m.packages_duplicate_open()}
                </Link>
              ) : (
                <Link to="/programs/$programId/edit" params={{ programId: duplicate.id }}>
                  {m.packages_duplicate_open()}
                </Link>
              )}
            </Button>
          </p>
        ) : null}
        <div className="flex flex-col gap-4">{actions}</div>
      </header>
      <div className="flex min-w-0 flex-col gap-10 lg:col-span-7">
        {description ? (
          <p className="max-w-prose text-base break-words whitespace-pre-line text-soft">
            {description}
          </p>
        ) : null}
        <PackageNotes notes={notes} hasAiNotes={preview.hasAiNotes} />
        <section className="flex flex-col gap-6">
          <h2 className="type-heading">
            {course ? m.learning_outline() : m.packages_count_courses()}
          </h2>
          {course ? (
            <PackagePath modules={course.modules} heading="h3" />
          ) : (
            <ol className="divide-y divide-line border-y border-line">
              {courses.map((item, index) => (
                // oxlint-disable-next-line react/no-array-index-key -- a file never changes
                <li key={index}>
                  <details className="group">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-4 py-3">
                      <span aria-hidden className="label-mono text-signal tabular-nums">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <h3 className="type-heading-sm min-w-0 flex-1 break-words">{item.title}</h3>
                      <span
                        aria-hidden
                        className="label-mono text-muted-foreground group-open:rotate-90"
                      >
                        →
                      </span>
                    </summary>
                    <div className="flex flex-col gap-4 pb-8">
                      {item.description ? (
                        <p className="max-w-prose text-sm break-words whitespace-pre-line text-soft">
                          {item.description}
                        </p>
                      ) : null}
                      <PackagePath modules={item.modules} heading="h4" />
                    </div>
                  </details>
                </li>
              ))}
            </ol>
          )}
        </section>
        <AttributionLine attribution={preview.metadata} />
      </div>
    </div>
  )
}
