import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { Page, PageHeader, Section } from '#/shared/ui/page'
import { OutlineGenerator } from '../ai-draft/outline-draft'
import { useRefresh } from '../queries'
import { AiUnavailable, StudioForbidden } from '../status'
import { UnsavedGuard } from '../unsaved-guard'
import { CourseForm, type CourseValues } from './course-form'

const EMPTY: CourseValues = { title: '', description: '', coverColor: 'ink' }

export function NewCoursePage() {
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
      <Section index={1} title={m.studio_new_manual()}>
        <CourseForm
          initial={EMPTY}
          submitLabel={m.studio_create()}
          onDirtyChange={setFormDirty}
          onSubmit={async (value) => {
            const course = await api.post<{ id: string }>('/courses', value)
            await refresh()
            await navigate({
              to: '/studio/courses/$courseId',
              params: { courseId: course.id },
              ignoreBlocker: true,
            })
          }}
        />
      </Section>
      <Section index={2} title={m.studio_new_ai()}>
        {me.capabilities.hasInAppAi ? (
          <OutlineGenerator onDirtyChange={setDraftDirty} />
        ) : (
          <AiUnavailable />
        )}
      </Section>
    </Page>
  )
}
