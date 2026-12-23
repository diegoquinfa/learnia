import { m } from '@learnia/i18n/messages'
import type { MemoryScope } from '@learnia/domain'
import { BrainIcon } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '#/shared/ui/button'
import { Sheet, SheetContent, SheetTrigger } from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { Input, Textarea } from '#/shared/ui/input'
import { rowsClass } from '#/shared/ui/page'
import { Select } from '#/shared/ui/select'
import {
  clearCourseMemories,
  createMemory,
  editMemory,
  effectivePreferences,
  forgetMemory,
  invalidateMemories,
  MEMORY_TOPICS,
  memoriesQuery,
  memoryRejection,
  memorySettingsQuery,
  NOTE_TOPIC,
  undoMemory,
  updateMemorySettings,
  type CreateMemoryInput,
  type MemoryRecordResponse,
  type MemorySettingsResponse,
  type UpdateMemorySettingsInput,
} from '../api/memory.queries'
import { TutorMemoryForgotten } from './tutor-memory-forgotten'

const TOPIC_LABELS = new Map<string, () => string>([
  [NOTE_TOPIC, m.learning_memory_topic_note],
  ['profile/name', m.learning_memory_topic_name],
  ['learning/language', m.learning_memory_topic_language],
  ['learning/style', m.learning_memory_topic_style],
  ['learning/pace', m.learning_memory_topic_pace],
  ['learning/method', m.learning_memory_topic_method],
  ['learning/examples', m.learning_memory_topic_examples],
  ['learning/goal', m.learning_memory_topic_goal],
])

// Legacy records keep their raw key so nothing saved earlier becomes unreadable.
export const topicLabel = (topicKey: string) => TOPIC_LABELS.get(topicKey)?.() ?? topicKey

const REJECTIONS = new Map<string, () => string>([
  ['revision_conflict', m.learning_memory_error_conflict],
  ['memory_disabled', m.learning_memory_error_paused],
  ['sensitive', m.learning_memory_error_sensitive],
  ['trivial', m.learning_memory_error_trivial],
  ['memory_not_found', m.learning_memory_error_not_found],
  ['invalid_memory', m.learning_memory_error_invalid],
  ['note_limit', m.learning_memory_error_note_limit],
])

export function MemoryError({ error }: { error: unknown }) {
  const reason = memoryRejection(error)
  const text = reason ? REJECTIONS.get(reason) : undefined
  return text ? <InlineError>{text()}</InlineError> : <InlineError error={error} />
}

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

/** Controls only (no fetching): the list stays visible even when memory is off. */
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
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [editScope, setEditScope] = useState<MemoryScope>('learner')
  const [adding, setAdding] = useState(false)
  const [addScope, setAddScope] = useState<MemoryScope>('course')
  const [topic, setTopic] = useState<string>(NOTE_TOPIC)
  const [newContent, setNewContent] = useState('')
  const memories = [...courseMemories, ...learnerMemories]
  const enabled = settings?.memoryEnabled ?? false
  const paused = settings !== undefined && !enabled
  const overridden = new Set(
    effectivePreferences(memories, courseId)
      .filter((entry) => entry.source === 'course')
      .map((entry) => entry.topicKey),
  )
  const learnerTopics = new Set(
    learnerMemories.filter((r) => r.kind === 'preference').map((r) => r.topicKey),
  )
  const scopes = [
    { value: 'course' as const, label: m.learning_memory_this_course() },
    { value: 'learner' as const, label: m.learning_memory_all_courses() },
  ]

  // An all-courses preference can be changed for this course alone, leaving the original.
  const canNarrow = (record: MemoryRecordResponse) =>
    !paused &&
    record.scope === 'learner' &&
    record.kind === 'preference' &&
    (MEMORY_TOPICS as readonly string[]).includes(record.topicKey) &&
    !overridden.has(record.topicKey)

  const add = () => {
    const content = newContent.trim()
    const note = topic === NOTE_TOPIC
    // Same scope + topic replaces the active preference; the revision guards a concurrent change.
    const current = note
      ? undefined
      : (addScope === 'course' ? courseMemories : learnerMemories).find(
          (r) => r.kind === 'preference' && r.topicKey === topic,
        )
    handlers.onAdd({
      scope: addScope,
      ...(addScope === 'course' ? { courseId } : {}),
      kind: note ? 'observation' : 'preference',
      topicKey: topic,
      content,
      captureMode: 'manual',
      ...(current ? { expectedRevision: current.revision } : {}),
    })
    setNewContent('')
    setAdding(false)
  }

  const saveEdit = (record: MemoryRecordResponse) => {
    const content = draft.trim()
    if (!content) return
    if (editScope === 'course' && canNarrow(record)) {
      handlers.onAdd({
        scope: 'course',
        courseId,
        kind: 'preference',
        topicKey: record.topicKey,
        content,
        captureMode: 'manual',
      })
    } else handlers.onEdit(record, content)
    setEditingId(null)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Toggle
          label={m.learning_memory_enabled()}
          checked={enabled}
          onChange={(memoryEnabled) => handlers.onSettings({ memoryEnabled })}
        />
        {paused ? <p className="text-sm text-muted-foreground">{m.learning_memory_off()}</p> : null}
        {enabled ? (
          <div className="flex flex-col gap-3 border-l border-line pl-3">
            <Toggle
              label={m.learning_memory_automatic_capture()}
              checked={settings?.automaticCaptureEnabled ?? false}
              onChange={(automaticCaptureEnabled) =>
                handlers.onSettings({ automaticCaptureEnabled })
              }
            />
            <p className="text-sm text-muted-foreground">{m.learning_memory_automatic_hint()}</p>
            <Toggle
              label={m.learning_memory_recall()}
              checked={settings?.recallEnabled ?? false}
              onChange={(recallEnabled) => handlers.onSettings({ recallEnabled })}
            />
          </div>
        ) : null}
      </div>
      {error ? <MemoryError error={error} /> : null}
      <section className="flex flex-col gap-2">
        <h3 className="label-mono text-muted-foreground">{m.learning_memory_list()}</h3>
        {memories.length === 0 ? (
          <p className="text-sm text-muted-foreground">{m.learning_memory_empty()}</p>
        ) : (
          <ul className={rowsClass}>
            {memories.map((record) => {
              const preference = record.kind === 'preference'
              const override =
                preference && record.scope === 'course' && learnerTopics.has(record.topicKey)
              return (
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
                      {canNarrow(record) ? (
                        <Field label={m.learning_memory_scope()}>
                          {(control) => (
                            <Select
                              {...control}
                              options={scopes}
                              value={editScope}
                              onValueChange={setEditScope}
                            />
                          )}
                        </Field>
                      ) : null}
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={() => saveEdit(record)} disabled={!draft.trim()}>
                          {m.common_save()}
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setEditingId(null)}>
                          {m.common_cancel()}
                        </Button>
                        {record.revision > 1 ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              handlers.onUndo(record)
                              setEditingId(null)
                            }}
                          >
                            {m.learning_memory_undo()}
                          </Button>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-base break-words text-soft">{record.content}</p>
                      <p className="label-mono text-muted-foreground">
                        {[
                          topicLabel(record.topicKey),
                          record.scope === 'course'
                            ? m.learning_memory_this_course()
                            : m.learning_memory_all_courses(),
                          ...(record.captureMode === 'automatic'
                            ? [m.learning_memory_source_automatic()]
                            : []),
                          ...(record.scope === 'learner' &&
                          preference &&
                          overridden.has(record.topicKey)
                            ? [m.learning_memory_overridden()]
                            : []),
                        ].join(' · ')}
                      </p>
                      <div className="-ml-3 flex flex-wrap gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setEditingId(record.id)
                            setDraft(record.content)
                            setEditScope(record.scope)
                          }}
                        >
                          {m.learning_edit()}
                        </Button>
                        {/* Forgetting a course override is what brings the general one back. */}
                        <Button variant="ghost" size="sm" onClick={() => handlers.onForget(record)}>
                          {override ? m.learning_memory_restore() : m.learning_memory_forget()}
                        </Button>
                      </div>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {adding && !paused ? (
        <div className="flex flex-col gap-3 border-t border-line pt-6">
          <Field label={m.learning_memory_kind()}>
            {(control) => (
              <Select
                {...control}
                options={[NOTE_TOPIC, ...MEMORY_TOPICS].map((value) => ({
                  value,
                  label: topicLabel(value),
                }))}
                value={topic}
                onValueChange={setTopic}
              />
            )}
          </Field>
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
          <Field label={m.learning_memory_scope()}>
            {(control) => (
              <Select {...control} options={scopes} value={addScope} onValueChange={setAddScope} />
            )}
          </Field>
          <div className="flex gap-2">
            <Button size="sm" disabled={!newContent.trim()} onClick={add}>
              {m.common_save()}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAdding(false)}>
              {m.common_cancel()}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2">
          <Button variant="outline" size="sm" disabled={paused} onClick={() => setAdding(true)}>
            {m.learning_memory_add()}
          </Button>
          {paused ? (
            <p className="text-sm text-muted-foreground">{m.learning_memory_paused_add()}</p>
          ) : null}
        </div>
      )}
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer outline-none hover:text-ink focus-visible:outline focus-visible:outline-signal">
          {m.learning_memory_disclosure_title()}
        </summary>
        <p className="pt-2">{m.learning_memory_disclosure()}</p>
      </details>
      {courseMemories.length > 0 ? (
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

export function TutorMemorySheet({
  courseId,
  onDeleteHistory,
}: {
  courseId: string
  onDeleteHistory: () => Promise<void>
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<unknown>(undefined)
  const [forgot, setForgot] = useState(false)
  const settings = useQuery({ ...memorySettingsQuery(), enabled: open })
  const course = useQuery({ ...memoriesQuery({ scope: 'course', courseId }), enabled: open })
  const learner = useQuery({ ...memoriesQuery({ scope: 'learner' }), enabled: open })

  const run = async (action: () => Promise<unknown>) => {
    try {
      setError(undefined)
      await action()
    } catch (failure) {
      setError(failure)
      // A refused write (conflict, gone) means the list is stale: show the latest version.
      void invalidateMemories(queryClient)
    }
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        setForgot(false)
      }}
    >
      <SheetTrigger asChild>
        {/* An icon in the tutor header; the name stays for assistive tech and on hover. */}
        <Button
          variant="ghost"
          size="icon"
          className="size-8 text-muted-foreground hover:bg-surface hover:text-ink"
          title={m.learning_tutor_memory()}
        >
          <BrainIcon aria-hidden />
          <span className="sr-only">{m.learning_tutor_memory()}</span>
        </Button>
      </SheetTrigger>
      <SheetContent title={m.learning_tutor_memory()} description={m.learning_memory_description()}>
        {forgot ? <TutorMemoryForgotten onDeleteHistory={onDeleteHistory} /> : null}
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
          onForget={(record) =>
            void run(async () => {
              await forgetMemory(queryClient, record.id)
              setForgot(true)
            })
          }
          onClearCourse={() =>
            void run(async () => {
              await clearCourseMemories(queryClient, courseId)
              setForgot(true)
            })
          }
        />
      </SheetContent>
    </Sheet>
  )
}
