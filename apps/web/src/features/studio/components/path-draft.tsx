import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { XIcon } from 'lucide-react'
import { flushSync } from 'react-dom'
import type { KeyboardEvent, MouseEventHandler, ReactNode } from 'react'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { focusBefore } from '#/shared/ui/focus'
import { PathLine, PathStop } from '#/shared/ui/path'
import type { useCourseForm } from '../hooks/use-course-form'
import type { OutlineDraft } from '../lib/ai-draft'
import { inPlaceClass } from '../lib/title-area'
import { AddRow, rowClass } from './path-editor'

const fieldClass = 'h-12 border-0 bg-transparent px-0 focus-visible:outline-none'

/** Focuses the new row before the next key arrives, so fast typing loses nothing. */
function addAndFocus(add: () => unknown, name: string) {
  flushSync(() => void add())
  document.getElementsByName(name)[0]?.focus()
}

/** Enter goes on to the next lesson, like a list in a text editor. */
const onEnter = (next: () => void) => (event: KeyboardEvent) => {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
  event.preventDefault()
  next()
}

/** The path of a course that does not exist yet: titles typed straight onto the line. */
export function PathDraft({
  form,
  objectives,
}: {
  form: ReturnType<typeof useCourseForm>['form']
  /** Shows what each lesson is for. Typing a plain list by hand stays one field per lesson. */
  objectives: boolean
}) {
  const modules = useStore(form.store, (state) => state.values.modules)
  const addLesson = (i: number, at: number) => {
    addAndFocus(
      () => form.insertFieldValue(`modules[${i}].lessons`, at, { title: '', objective: '' }),
      `modules[${i}].lessons[${at}].title`,
    )
  }
  return (
    <div className="-mx-4">
      <form.AppField name="modules" mode="array">
        {(list) => (
          <>
            {modules.map((mod, i) => (
              <fieldset
                // oxlint-disable-next-line react/no-array-index-key -- rows have no id until saved
                key={i}
              >
                <legend className="sr-only">{m.studio_module_number({ number: i + 1 })}</legend>
                <ModuleRow
                  index={i}
                  removeLabel={m.studio_remove_named({
                    name: mod.title || m.studio_module_number({ number: i + 1 }),
                  })}
                  onRemove={(event) => {
                    focusBefore(event.currentTarget.closest('fieldset'))
                    void list.removeValue(i)
                  }}
                >
                  <form.AppField name={`modules[${i}].title`}>
                    {(field) => (
                      <field.TextField
                        label={m.studio_module_number({ number: i + 1 })}
                        hideLabel
                        placeholder={m.studio_module_number({ number: i + 1 })}
                        autoComplete="off"
                        className={cn(fieldClass, 'type-heading-sm!')}
                        onKeyDown={onEnter(() => addLesson(i, 0))}
                      />
                    )}
                  </form.AppField>
                </ModuleRow>
                {mod.lessons.map((lesson, j) => {
                  const label = m.studio_lesson_number({ number: `${i + 1}.${j + 1}` })
                  return (
                    <LessonRow
                      // oxlint-disable-next-line react/no-array-index-key -- rows have no id until saved
                      key={j}
                      number={`${i + 1}.${j + 1}`}
                      removeLabel={m.studio_remove_named({ name: lesson.title || label })}
                      onRemove={(event) => {
                        focusBefore(event.currentTarget.parentElement)
                        void form.removeFieldValue(`modules[${i}].lessons`, j)
                      }}
                    >
                      <form.AppField name={`modules[${i}].lessons[${j}].title`}>
                        {(field) => (
                          <field.TextField
                            label={label}
                            hideLabel
                            placeholder={label}
                            autoComplete="off"
                            className={fieldClass}
                            onKeyDown={onEnter(() => addLesson(i, j + 1))}
                          />
                        )}
                      </form.AppField>
                      {objectives ? (
                        <form.AppField name={`modules[${i}].lessons[${j}].objective`}>
                          {(field) => (
                            <field.TextareaField
                              label={m.writer_objective_of({ number: `${i + 1}.${j + 1}` })}
                              hideLabel
                              placeholder={m.writer_objective()}
                              rows={1}
                              className={cn(
                                inPlaceClass,
                                'border-0 pt-0 text-sm text-muted-foreground',
                              )}
                            />
                          )}
                        </form.AppField>
                      ) : null}
                    </LessonRow>
                  )
                })}
                <AddRow onClick={() => addLesson(i, mod.lessons.length)}>
                  {m.studio_lesson_add()}
                  {mod.title ? <span className="sr-only">{`: ${mod.title}`}</span> : null}
                </AddRow>
              </fieldset>
            ))}
            <AddRow
              last={modules.length > 0}
              alone={modules.length === 0}
              className={cn('text-base text-ink', modules.length > 0 && 'mt-6')}
              onClick={() =>
                addAndFocus(
                  () => list.pushValue({ title: '', lessons: [] }),
                  `modules[${modules.length}].title`,
                )
              }
            >
              {m.studio_module_add()}
            </AddRow>
          </>
        )}
      </form.AppField>
    </div>
  )
}

/** The same path while the AI is still writing it. */
export function PathStream({ modules }: { modules: OutlineDraft['modules'] }) {
  return (
    <ol aria-hidden className="-mx-4">
      {modules.map((mod, i) => (
        // oxlint-disable-next-line react/no-array-index-key -- rows only get added at the end
        <li key={i}>
          <ModuleRow index={i}>
            <span className="type-heading-sm flex min-h-12 items-center">{mod.title}</span>
          </ModuleRow>
          {mod.lessons.map((lesson, j) => (
            // oxlint-disable-next-line react/no-array-index-key -- rows only get added at the end
            <LessonRow key={j} number={`${i + 1}.${j + 1}`}>
              <span className="flex min-h-12 items-center">{lesson.title}</span>
              {lesson.objective ? (
                <span className="block pb-3 text-sm text-muted-foreground">{lesson.objective}</span>
              ) : null}
            </LessonRow>
          ))}
        </li>
      ))}
    </ol>
  )
}

type RowProps = {
  removeLabel?: string
  onRemove?: MouseEventHandler<HTMLButtonElement>
  children: ReactNode
}

function ModuleRow({ index, children, ...remove }: RowProps & { index: number }) {
  return (
    <div className={cn(rowClass, 'animate-in fade-in', index > 0 && 'pt-6')}>
      <span
        aria-hidden
        className="label-mono relative flex items-center justify-center self-stretch text-signal"
      >
        <PathLine className={index === 0 ? 'top-1/2' : '-top-6'} />
        <span className="relative bg-canvas py-2">{String(index + 1).padStart(2, '0')}</span>
      </span>
      <div className="min-w-0">{children}</div>
      <RemoveButton {...remove} />
    </div>
  )
}

function LessonRow({ number, children, ...remove }: RowProps & { number: string }) {
  return (
    <div
      className={cn(
        rowClass,
        'animate-in text-soft transition-colors fade-in focus-within:bg-surface focus-within:text-ink',
      )}
    >
      <span aria-hidden className="relative flex items-center justify-center self-stretch">
        <PathLine />
        <PathStop kind="lesson" />
      </span>
      <div className="flex min-w-0 gap-2">
        <span
          aria-hidden
          className="label-mono flex h-12 w-8 shrink-0 items-center text-faint tabular-nums"
        >
          {number}
        </span>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      <RemoveButton {...remove} />
    </div>
  )
}

function RemoveButton({ removeLabel, onRemove }: Omit<RowProps, 'children'>) {
  if (!onRemove) return null
  return (
    <Button variant="ghost" size="icon" className="-mr-3" onClick={onRemove}>
      <XIcon aria-hidden />
      <span className="sr-only">{removeLabel}</span>
    </Button>
  )
}
