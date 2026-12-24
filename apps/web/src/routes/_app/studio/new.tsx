import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import type { CourseValues } from '#/features/studio/hooks/use-course-form'
import { useRefresh } from '#/features/studio/api/courses.queries'
import { CourseForm } from '#/features/studio/components/course-form'
import { OutlineGenerator } from '#/features/studio/components/outline-draft'
import { AiUnavailable, StudioForbidden } from '#/features/studio/components/status'
import { UnsavedGuard } from '#/features/studio/components/unsaved-guard'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Page, PageHeader, Section } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/studio/new')({
  head: () => pageTitle(m.common_new_course()),
  component: NewCoursePage,
})

const EMPTY: CourseValues = { title: '', description: '', coverColor: 'ink' }

function NewCoursePage() {
  const { data: me } = useSuspenseQuery(meQuery)
  const navigate = useNavigate()
  const refresh = useRefresh()
  const [formDirty, setFormDirty] = useState(false)
  const [draftDirty, setDraftDirty] = useState(false)

  if (!me.capabilities.canCreateCourses) return <StudioForbidden />

  return (
    <Page>
      <UnsavedGuard when={formDirty || draftDirty} />
      <PageHeader title={m.common_new_course()} />
      <Section title={m.studio_new_manual()}>
        <CourseForm
          initial={EMPTY}
          submitLabel={m.studio_create()}
          onDirtyChange={setFormDirty}
          onSubmit={async (value) => {
            const course = await api.post<{ id: string }>('/courses', value)
            await refresh()
            await navigate({
              to: '/courses/$courseId/edit',
              params: { courseId: course.id },
              ignoreBlocker: true,
            })
          }}
        />
      </Section>
      <Section title={m.studio_new_ai()}>
        {me.capabilities.hasInAppAi ? (
          <OutlineGenerator onDirtyChange={setDraftDirty} />
        ) : (
          <AiUnavailable />
        )}
      </Section>
    </Page>
  )
}
