import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState } from 'react'
import { CoursePlate } from '#/features/learning/components/course-plate'
import type { Ring } from '#/features/learning/lib/course-rings'
import { useRefresh } from '#/features/studio/api/courses.queries'
import { CoverEditor } from '#/features/studio/components/cover-editor'
import { OutlineBrief, OutlineRefine } from '#/features/studio/components/outline-brief'
import { PathDraft, PathStream } from '#/features/studio/components/path-draft'
import { AiUnavailable, StudioForbidden } from '#/features/studio/components/status'
import { UnsavedGuard } from '#/features/studio/components/unsaved-guard'
import { useAiDraft } from '#/features/studio/hooks/use-ai-draft'
import { useCourseForm } from '#/features/studio/hooks/use-course-form'
import { useOutlineDraft } from '#/features/studio/hooks/use-outline-draft'
import {
  outlinePrompt,
  refinePrompt,
  streamedModules,
  type OutlineDraft,
} from '#/features/studio/lib/ai-draft'
import { briefText, EMPTY_BRIEF } from '#/features/studio/lib/brief'
import { saveOutline } from '#/features/studio/lib/save-outline'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { pageTitle } from '#/shared/lib/page-title'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { focusStatic } from '#/shared/ui/focus'
import { Page } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/courses/new')({
  head: () => pageTitle(m.common_new_course()),
  component: RouteComponent,
})

const EMPTY = { title: '', description: '', coverColor: 'ink' } as const
/** The relief before there are lessons to count. */
const BLANK: Ring[] = Array.from({ length: 5 }, () => 'todo')

function RouteComponent() {
  const { data: me } = useSuspenseQuery(meQuery)
  if (!me.capabilities.canCreateCourses) return <StudioForbidden />
  return <NewCoursePage hasAi={me.capabilities.hasInAppAi} />
}

/** The course page from its first minute: one form, filled by hand or by the AI. */
function NewCoursePage({ hasAi }: { hasAi: boolean }) {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const formId = useId()
  const [dirty, setDirty] = useState(false)
  const [brief, setBrief] = useState(EMPTY_BRIEF)
  const [drafted, setDrafted] = useState(false)
  /** The outline before the last AI change, while nobody has edited the new one. */
  const [undo, setUndo] = useState<{ from: OutlineDraft; to: OutlineDraft['modules'] }>()
  const ai = useAiDraft()
  const course = useCourseForm({
    initial: EMPTY,
    onDirtyChange: setDirty,
    onSubmit: async (value) => {
      const courseId = await saveOutline(api, value, briefText(brief))
      await refresh()
      await navigate({
        to: '/courses/$courseId/edit',
        params: { courseId },
        ignoreBlocker: true,
      })
    },
  })
  const { form } = course
  const modules = useStore(form.store, (state) => state.values.modules)
  const streamed = ai.isLoading ? streamedModules(ai.text) : null
  const lessons = (streamed ?? modules).flatMap((mod) => mod.lessons).length
  const rings = Array.from({ length: lessons }, (_, index): Ring =>
    streamed && index === lessons - 1 ? 'next' : 'todo',
  )
  const fromAi = useRef({ title: '', description: '' })

  const current = (): OutlineDraft => ({
    title: form.getFieldValue('title'),
    description: form.getFieldValue('description'),
    modules: form.getFieldValue('modules'),
  })
  const outline = useOutlineDraft(ai, (draft) => {
    const from = current()
    fill(draft)
    setUndo(from.modules.length > 0 ? { from, to: draft.modules } : undefined)
  })

  function fill(draft: OutlineDraft) {
    // What the author wrote wins; what an earlier draft wrote does not.
    for (const key of ['title', 'description'] as const) {
      const value = form.getFieldValue(key)
      if (!value.trim() || value === fromAi.current[key]) form.setFieldValue(key, draft[key])
    }
    fromAi.current = { title: draft.title, description: draft.description }
    form.setFieldValue('modules', draft.modules)
    setDrafted(true)
  }

  return (
    <Page>
      <UnsavedGuard when={dirty || briefText(brief) !== '' || ai.isLoading} />
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-12">
        <CoverEditor id={formId} course={course} submitLabel={m.studio_create()}>
          {(color) => (
            <CoursePlate
              course={{ id: 'new', coverColor: color }}
              rings={lessons > 0 ? rings : BLANK}
              className="min-h-32 flex-1 transition-colors duration-500"
              artClassName="inset-0 size-full"
            />
          )}
        </CoverEditor>
        <div className="flex min-w-0 flex-col gap-10 lg:col-span-7">
          <header className="flex flex-col gap-3">
            <h1 className="type-heading">{m.common_new_course()}</h1>
            <p className="max-w-prose text-base text-soft">{m.studio_new_hint()}</p>
          </header>
          {hasAi && modules.length === 0 ? (
            <OutlineBrief
              ai={ai}
              unreadable={outline.unreadable}
              brief={brief}
              onBriefChange={setBrief}
              onGenerate={() => outline.generate(outlinePrompt(briefText(brief), brief.size))}
            />
          ) : null}
          <section className="flex flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <h2 className="type-heading-sm">{m.studio_section_content()}</h2>
              {modules.length > 0 ? (
                <ConfirmDialog
                  destructive
                  trigger={
                    <Button variant="outline" size="sm">
                      {m.studio_outline_clear()}
                    </Button>
                  }
                  copy={{
                    title: m.studio_outline_clear_title(),
                    description: m.studio_outline_clear_body(),
                    confirm: m.studio_outline_clear(),
                  }}
                  onConfirm={async () => {
                    form.setFieldValue('modules', [])
                    setDrafted(false)
                  }}
                />
              ) : null}
            </div>
            {drafted && modules.length > 0 ? <DraftReady /> : null}
            {hasAi && modules.length > 0 ? (
              <OutlineRefine
                ai={ai}
                unreadable={outline.unreadable}
                onGenerate={(change) =>
                  outline.generate(refinePrompt(briefText(brief), current(), change))
                }
              />
            ) : null}
            {undo && undo.to === modules && !ai.isLoading ? (
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={(event) => {
                  focusStatic(event.currentTarget.closest('section'))
                  fill(undo.from)
                  setUndo(undefined)
                }}
              >
                {m.writer_refine_undo()}
              </Button>
            ) : null}
            {streamed ? (
              <PathStream modules={streamed} />
            ) : (
              <PathDraft form={form} objectives={drafted} />
            )}
          </section>
          {hasAi ? null : <AiUnavailable />}
          {/* The poster, with its button, is far above by now on phones. */}
          {modules.length > 0 ? (
            <div className="lg:hidden">
              <form.AppForm>
                <form.SubmitButton form={formId}>{m.studio_create()}</form.SubmitButton>
              </form.AppForm>
            </div>
          ) : null}
        </div>
      </div>
    </Page>
  )
}

function DraftReady() {
  const root = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    // The brief is gone with its focus. Someone typing elsewhere keeps their place.
    if (document.activeElement === document.body) focusStatic(root.current)
  }, [])
  return (
    <p ref={root} role="status" className="max-w-prose text-sm text-muted-foreground">
      {m.studio_ai_outline_ready()}
    </p>
  )
}
