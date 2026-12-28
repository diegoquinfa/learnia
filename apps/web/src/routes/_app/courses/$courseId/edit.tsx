import { m } from '@learnia/i18n/messages'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { courseQuery, loadCourse, progressQuery } from '#/features/learning/api/courses.queries'
import { AttributionLine } from '#/features/learning/components/attribution-line'
import { CoursePlate } from '#/features/learning/components/course-plate'
import { CourseTabs } from '#/features/learning/components/course-tabs'
import { CoursePending } from '#/features/learning/components/states'
import { courseMap } from '#/features/learning/lib/course-map'
import { useRefresh } from '#/features/studio/api/courses.queries'
import { writingQuery } from '#/features/studio/api/writing.queries'
import { CourseWriter } from '#/features/studio/components/course-writer'
import { CoverEditor } from '#/features/studio/components/cover-editor'
import { ExportSection } from '#/features/studio/components/export-section'
import { PathEditor } from '#/features/studio/components/path-editor'
import { StudioError, StudioForbidden } from '#/features/studio/components/status'
import { UnsavedGuard } from '#/features/studio/components/unsaved-guard'
import { useCourseForm } from '#/features/studio/hooks/use-course-form'
import { coursePermissions } from '#/features/studio/lib/rules'
import { writingState } from '#/features/studio/lib/writing'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { Page } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/$courseId/edit')({
  loader: async ({ context: { queryClient }, params: { courseId } }) => {
    const [course] = await Promise.all([
      loadCourse(queryClient, courseId),
      // The page works without it: a failure only hides the writer.
      queryClient.prefetchQuery(writingQuery(courseId)),
    ])
    return course
  },
  head: ({ loaderData }) => pageTitle(loaderData?.[0].course.title ?? m.common_course()),
  component: EditRoute,
  pendingComponent: CoursePending,
  errorComponent: StudioError,
})

function EditRoute() {
  const { courseId } = Route.useParams()
  return <EditPage key={courseId} courseId={courseId} />
}

/** The course page with its cover and its path open for editing. */
function EditPage({ courseId }: { courseId: string }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(courseQuery(courseId))
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const { data: writing } = useQuery(writingQuery(courseId))
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [dirty, setDirty] = useState(false)
  const [pointed, setPointed] = useState<string | null>(null)
  const { title, description, coverColor } = data.course
  const course = useCourseForm({
    initial: { title, description, coverColor },
    onDirtyChange: setDirty,
    onSubmit: async (value) => {
      await api.patch(`/courses/${courseId}`, {
        title: value.title,
        description: value.description,
        coverColor: value.coverColor,
      })
      await refresh()
    },
  })
  const can = coursePermissions(me.user.instanceRole, data.myRole)

  if (!can.canEdit) return <StudioForbidden />
  const { lessons, rings } = courseMap(data.modules, progress)
  const lit = lessons.findIndex(({ id }) => id === pointed)

  return (
    <Page>
      <UnsavedGuard when={dirty} />
      <h1 className="sr-only">{m.learning_edit_named({ title })}</h1>
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-12">
        <CoverEditor course={course} submitLabel={m.common_save()}>
          {(color) => (
            <CoursePlate
              course={{ id: courseId, coverColor: color }}
              rings={rings}
              lit={lit < 0 ? null : lit}
              onPoint={(ring) => setPointed(ring === null ? null : (lessons[ring]?.id ?? null))}
              onPick={(ring) => {
                const lesson = lessons[ring]
                if (!lesson) return
                void navigate({
                  to: '/courses/$courseId/lessons/$lessonId/edit',
                  params: { courseId, lessonId: lesson.id },
                })
              }}
              className="min-h-32 flex-1 transition-colors duration-500"
              artClassName="inset-0 size-full"
            />
          )}
        </CoverEditor>
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-7">
          <CourseTabs courseId={courseId} />
          <CourseWriter
            courseId={courseId}
            brief={data.brief ?? ''}
            modules={data.modules}
            hasAi={me.capabilities.hasInAppAi}
          />
          <section className="flex flex-col gap-6">
            <h2 className="type-heading">{m.studio_section_content()}</h2>
            <PathEditor
              courseId={courseId}
              modules={data.modules}
              drafts={writing ? writingState(data.modules, writing).status : undefined}
              pointed={pointed}
              onPoint={setPointed}
            />
            <AttributionLine attribution={data.attribution} />
          </section>
          {can.canDelete ? (
            <ExportSection
              className="mt-10"
              kind="course"
              id={courseId}
              attribution={data.attribution}
              drafts={writing ? writingState(data.modules, writing).ready.length : 0}
            />
          ) : null}
          {can.canDelete ? (
            <section className="mt-10 flex flex-col items-start gap-4 border-t border-line pt-8">
              <h2 className="type-heading-sm">{m.studio_course_delete()}</h2>
              <p className="max-w-prose text-sm text-muted-foreground">
                {m.studio_course_delete_body()}
              </p>
              <ConfirmDialog
                destructive
                trigger={<Button variant="destructive">{m.studio_course_delete()}</Button>}
                copy={{
                  title: m.studio_delete_named({ name: title }),
                  description: m.studio_course_delete_body(),
                  confirm: m.studio_course_delete(),
                }}
                onConfirm={async () => {
                  await api.delete(`/courses/${courseId}`)
                  // Leave first: refreshing here would refetch a course that is gone.
                  await navigate({ to: '/courses', ignoreBlocker: true })
                  await refresh()
                }}
              />
            </section>
          ) : null}
        </div>
      </div>
    </Page>
  )
}
