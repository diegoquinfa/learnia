import { m } from '@learnia/i18n/messages'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '#/shared/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { Input, Textarea } from '#/shared/ui/input'
import { rowsClass } from '#/shared/ui/page'
import {
  clearCourseMemories,
  createMemory,
  editMemory,
  forgetMemory,
  memoriesQuery,
  memorySettingsQuery,
  undoMemory,
  updateMemorySettings,
  type CreateMemoryInput,
  type MemoryRecordResponse,
  type MemorySettingsResponse,
  type UpdateMemorySettingsInput,
} from '../api/memory.queries'

export type MemoryScopeView = 'course' | 'learner'

export type TutorMemoryHandlers = {
  onSettings: (patch: UpdateMemorySettingsInput) => void
  onAdd: (input: CreateMemoryInput) => void
  onEdit: (record: MemoryRecordResponse, content: string) => void
  onUndo: (record: MemoryRecordResponse) => void
  onForget: (record: MemoryRecordResponse) => void
  onClearCourse: () => void
}

export function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 text-sm text-soft">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-4 shrink-0 accent-signal"
      />
      {label}
    </label>
  )
}

/** Controls only (no fetching): lists stay visible even when memory is paused. */
export function TutorMemoryControls({
  courseId,
  settings,
  courseMemories,
  learnerMemories,
  error,
  ...handlers
}: TutorMemoryHandlers & {
  courseId: string
  settings?: MemorySettingsResponse
  courseMemories: readonly MemoryRecordResponse[]
  learnerMemories: readonly MemoryRecordResponse[]
  error?: unknown
}) {
  const [view, setView] = useState<MemoryScopeView>('course')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [newContent, setNewContent] = useState('')
  const memories = view === 'course' ? courseMemories : learnerMemories
  const paused = settings !== undefined && !settings.memoryEnabled

  const saveEdit = (record: MemoryRecordResponse) => {
    const content = draft.trim()
    if (!content) return
    handlers.onEdit(record, content)
    setEditingId(null)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Toggle
          label={m.learning_memory_enabled()}
          checked={settings?.memoryEnabled ?? false}
          onChange={(memoryEnabled) => handlers.onSettings({ memoryEnabled })}
        />
        <Toggle
          label={m.learning_memory_automatic_capture()}
          checked={settings?.automaticCaptureEnabled ?? false}
          onChange={(automaticCaptureEnabled) => handlers.onSettings({ automaticCaptureEnabled })}
        />
        <Toggle
          label={m.learning_memory_recall()}
          checked={settings?.recallEnabled ?? false}
          onChange={(recallEnabled) => handlers.onSettings({ recallEnabled })}
        />
        {paused ? (
          <p className="text-sm text-muted-foreground">{m.learning_memory_paused()}</p>
        ) : null}
      </div>
      {error ? <InlineError error={error} /> : null}
      <fieldset>
        <legend className="sr-only">{m.learning_memory_scope()}</legend>
        <div
          className="flex border border-line-strong"
          role="tablist"
          aria-label={m.learning_memory_scope()}
        >
          {(
            [
              ['course', m.learning_memory_this_course()],
              ['learner', m.learning_memory_all_courses()],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => setView(id)}
              className={
                view === id
                  ? 'h-9 flex-1 bg-surface px-3 text-sm text-ink'
                  : 'h-9 flex-1 px-3 text-sm text-muted-foreground hover:text-ink'
              }
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      {memories.length === 0 ? (
        <p className="text-sm text-muted-foreground">{m.learning_memory_empty()}</p>
      ) : (
        <ul className={rowsClass}>
          {memories.map((record) => (
            <li key={record.id} className="flex flex-col gap-2 py-3">
              {editingId === record.id ? (
                <>
                  <Field label={m.learning_memory_edit_label()}>
                    {(control) => (
                      <Textarea
                        {...control}
                        value={draft}
                        maxLength={400}
                        onChange={(event) => setDraft(event.target.value)}
                      />
                    )}
                  </Field>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => saveEdit(record)} disabled={!draft.trim()}>
                      {m.common_save()}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setEditingId(null)}>
                      {m.common_cancel()}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-base break-words text-soft">{record.content}</p>
                  <p className="label-mono text-muted-foreground">{record.topicKey}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingId(record.id)
                        setDraft(record.content)
                      }}
                    >
                      {m.learning_edit()}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handlers.onUndo(record)}>
                      {m.learning_memory_undo()}
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handlers.onForget(record)}>
                      {m.learning_memory_forget()}
                    </Button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-3 border-t border-line pt-6">
        <Field label={m.learning_memory_add_label()}>
          {(control) => (
            <Input
              {...control}
              value={newContent}
              maxLength={400}
              onChange={(event) => setNewContent(event.target.value)}
            />
          )}
        </Field>
        <div>
          <Button
            size="sm"
            disabled={!newContent.trim()}
            onClick={() => {
              const content = newContent.trim()
              handlers.onAdd({
                scope: view,
                ...(view === 'course' ? { courseId } : {}),
                kind: 'preference',
                topicKey: manualTopicKey(content),
                content,
                captureMode: 'manual',
              })
              setNewContent('')
            }}
          >
            {m.learning_memory_add()}
          </Button>
        </div>
      </div>
      {view === 'course' ? (
        <div className="flex flex-col items-start gap-2 border-t border-line pt-6">
          <Button variant="destructive" size="sm" onClick={() => handlers.onClearCourse()}>
            {m.learning_memory_clear_course()}
          </Button>
          <p className="text-sm text-muted-foreground">{m.learning_memory_clear_note()}</p>
        </div>
      ) : null}
    </div>
  )
}

export function manualTopicKey(content: string): string {
  const slug = content
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '')
  return slug ? `manual-${slug}` : 'manual-note'
}

export function TutorMemorySheet({ courseId }: { courseId: string }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<unknown>(undefined)
  const settings = useQuery({ ...memorySettingsQuery(), enabled: open })
  const course = useQuery({ ...memoriesQuery({ scope: 'course', courseId }), enabled: open })
  const learner = useQuery({ ...memoriesQuery({ scope: 'learner' }), enabled: open })

  const run = async (action: () => Promise<unknown>) => {
    try {
      setError(undefined)
      await action()
    } catch (failure) {
      setError(failure)
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm">
          {m.learning_tutor_memory()}
        </Button>
      </SheetTrigger>
      <SheetContent title={m.learning_tutor_memory()} description={m.learning_memory_description()}>
        <TutorMemoryControls
          courseId={courseId}
          settings={settings.data}
          courseMemories={course.data?.memories ?? []}
          learnerMemories={learner.data?.memories ?? []}
          error={error ?? settings.error ?? course.error ?? learner.error}
          onSettings={(patch) => void run(() => updateMemorySettings(queryClient, patch))}
          onAdd={(input) => void run(() => createMemory(queryClient, input))}
          onEdit={(record, content) =>
            void run(() =>
              editMemory(queryClient, record.id, {
                content,
                expectedRevision: record.revision,
              }),
            )
          }
          onUndo={(record) =>
            void run(() =>
              undoMemory(queryClient, record.id, { expectedRevision: record.revision }),
            )
          }
          onForget={(record) => void run(() => forgetMemory(queryClient, record.id))}
          onClearCourse={() => void run(() => clearCourseMemories(queryClient, courseId))}
        />
      </SheetContent>
    </Sheet>
  )
}
