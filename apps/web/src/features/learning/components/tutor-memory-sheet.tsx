import { m } from '@learnia/i18n/messages'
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

export type MemoryScopeView = 'course' | 'learner'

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
  const [topic, setTopic] = useState<string>(NOTE_TOPIC)
  const memories = view === 'course' ? courseMemories : learnerMemories
  const paused = settings !== undefined && !settings.memoryEnabled
  const effective = effectivePreferences([...courseMemories, ...learnerMemories], courseId)
  const overridden = new Set(effective.filter((e) => e.source === 'course').map((e) => e.topicKey))
  const learnerTopics = new Set(
    learnerMemories.filter((r) => r.kind === 'preference').map((r) => r.topicKey),
  )

  const add = () => {
    const content = newContent.trim()
    const note = topic === NOTE_TOPIC
    // Same scope + topic replaces the active preference; the revision guards a concurrent change.
    const current = note
      ? undefined
      : memories.find((r) => r.kind === 'preference' && r.topicKey === topic)
    handlers.onAdd({
      scope: view,
      ...(view === 'course' ? { courseId } : {}),
      kind: note ? 'observation' : 'preference',
      topicKey: topic,
      content,
      captureMode: 'manual',
      ...(current ? { expectedRevision: current.revision } : {}),
    })
    setNewContent('')
  }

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
        <p className="text-sm text-muted-foreground">{m.learning_memory_automatic_hint()}</p>
        <Toggle
          label={m.learning_memory_recall()}
          checked={settings?.recallEnabled ?? false}
          onChange={(recallEnabled) => handlers.onSettings({ recallEnabled })}
        />
        {paused ? (
          <p className="text-sm text-muted-foreground">{m.learning_memory_paused()}</p>
        ) : null}
        <p className="text-sm text-muted-foreground">{m.learning_memory_disclosure()}</p>
      </div>
      {error ? <MemoryError error={error} /> : null}
      {view === 'course' && effective.length > 0 ? (
        <section className="flex flex-col gap-2">
          <h3 className="label-mono text-muted-foreground">{m.learning_memory_effective()}</h3>
          <ul className={rowsClass}>
            {effective.map((entry) => (
              <li key={entry.topicKey} className="flex flex-col items-start gap-2 py-3">
                <p className="text-sm break-words text-soft">
                  {`${topicLabel(entry.topicKey)}: ${entry.content} — ${
                    entry.source === 'course'
                      ? m.learning_memory_from_course()
                      : m.learning_memory_from_learner()
                  }`}
                </p>
                {entry.source === 'course' && learnerTopics.has(entry.topicKey) ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlers.onForget(entry.record)}
                  >
                    {m.learning_memory_restore()}
                  </Button>
                ) : entry.source === 'learner' &&
                  (MEMORY_TOPICS as readonly string[]).includes(entry.topicKey) ? (
                  <Button variant="outline" size="sm" onClick={() => setTopic(entry.topicKey)}>
                    {m.learning_memory_override()}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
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
                  <p className="label-mono text-muted-foreground">
                    {[
                      topicLabel(record.topicKey),
                      record.captureMode === 'automatic'
                        ? m.learning_memory_source_automatic()
                        : m.learning_memory_source_manual(),
                      ...(view === 'learner' &&
                      record.kind === 'preference' &&
                      overridden.has(record.topicKey)
                        ? [m.learning_memory_overridden()]
                        : []),
                    ].join(' · ')}
                  </p>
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
        {paused ? (
          <p className="text-sm text-muted-foreground">{m.learning_memory_paused_add()}</p>
        ) : null}
        <div>
          <Button size="sm" disabled={paused || !newContent.trim()} onClick={add}>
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
