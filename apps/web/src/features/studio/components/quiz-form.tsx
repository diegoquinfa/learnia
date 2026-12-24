import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { Link } from '@tanstack/react-router'
import { PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { api } from '#/shared/api/client'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError } from '#/shared/ui/feedback'
import { focusBefore, focusInvalid } from '#/shared/ui/focus'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import type { Lesson } from '#/features/learning/api/lessons.queries'
import { useRefresh } from '../api/courses.queries'
import { useAiDraft } from '../hooks/use-ai-draft'
import { parseQuizDraft, quizPrompt, type QuizDraft } from '../lib/ai-draft'
import { correctIndexAfterRemoval } from '../lib/quiz-rules'
import { quizFormSchema } from '../lib/quiz-schema'
import { inPlaceClass, titleArea } from '../lib/title-area'
import { AiDraftBox } from './ai-draft-box'
import { DraftInPlace, EditorDesk, EditorPage } from './editor-desk'
import type { LessonSectionProps } from './lesson-form'
import { MoveButtons, moveButtonId } from './move-buttons'
import { AiUnavailable } from './status'

const EMPTY_QUESTION = {
  prompt: '',
  options: ['', ''],
  correctIndex: -1,
  explanation: '',
}

function toValues(quiz: Lesson['quiz'], lessonTitle: string): QuizDraft {
  return {
    title: quiz?.title ?? lessonTitle,
    questions: (quiz?.questions ?? []).map((question) => ({
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctIndex ?? -1,
      explanation: question.explanation ?? '',
    })),
  }
}

export function QuizForm({
  courseId,
  lessonId,
  lesson,
  hasAi,
  context,
  onDirtyChange,
  header,
}: LessonSectionProps) {
  const formId = useId()
  const refresh = useRefresh()
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const ai = useAiDraft({ courseId, lessonId })
  const draft = ai.isLoading ? null : parseQuizDraft(ai.text)
  const form = useAppForm({
    defaultValues: toValues(lesson.quiz, lesson.title),
    validationLogic: submitThenChange,
    validators: { onDynamic: quizFormSchema },
    onSubmitInvalid: () => focusInvalid(document.getElementById(formId)),
    onSubmit: async ({ value }) => {
      setError(undefined)
      setSaved(false)
      try {
        const clean = quizFormSchema.parse(value)
        await api.put(`/courses/${courseId}/lessons/${lessonId}/quiz`, clean)
        await refresh()
        form.reset(clean)
        setSaved(true)
      } catch (caught) {
        setError(caught)
      }
    },
  })
  const formDirty = useStore(form.store, (state) => !state.isDefaultValue)
  const questions = useStore(form.store, (state) => state.values.questions)
  const dirty = formDirty || ai.isLoading || ai.text !== ''
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  // Which questions the last save rejected, for the map in the desk.
  const wrong = useStore(form.store, (state) =>
    Object.entries(state.fieldMeta)
      .flatMap(([name, meta]) =>
        meta?.errors.length ? (/^questions\[(\d+)\]/.exec(name)?.[1] ?? []) : [],
      )
      .join(),
  ).split(',')

  return (
    <EditorPage
      desk={
        <EditorDesk
          submit={
            <form.AppForm>
              <form.SubmitButton form={formId}>{m.common_save()}</form.SubmitButton>
            </form.AppForm>
          }
          dirty={formDirty}
          saved={saved}
          error={error ? <InlineError error={error} /> : null}
          ai={
            hasAi ? (
              <AiDraftBox
                ai={ai}
                generateLabel={m.studio_ai_quiz()}
                blockedReason={
                  lesson.contentMarkdown.trim() ? undefined : m.studio_ai_quiz_needs_content()
                }
                readable={draft !== null}
                useLabel={questions.length > 0 ? m.studio_ai_replace_quiz() : m.studio_ai_use()}
                onGenerate={(instructions) =>
                  ai.generate(quizPrompt({ ...context, instructions }, lesson.contentMarkdown))
                }
                onUse={() => {
                  if (!draft) return
                  form.setFieldValue('title', draft.title)
                  form.setFieldValue('questions', draft.questions)
                }}
              />
            ) : (
              <AiUnavailable />
            )
          }
        >
          {questions.length > 1 && !draft ? (
            <nav aria-label={m.studio_quiz_map()} className="max-xl:hidden">
              <ol className="flex flex-wrap gap-2">
                {questions.map((_, i) => (
                  // oxlint-disable-next-line react/no-array-index-key -- questions have no stable id
                  <li key={i}>
                    <button
                      type="button"
                      className={cn(
                        'label-mono size-9 border transition-colors hover:border-ink hover:text-ink',
                        wrong.includes(String(i))
                          ? 'border-destructive text-destructive'
                          : 'border-line-strong text-muted-foreground',
                      )}
                      onClick={() => {
                        const question = document.getElementById(`question-${i}`)
                        question?.scrollIntoView({ block: 'start' })
                        question?.querySelector('textarea')?.focus({ preventScroll: true })
                      }}
                    >
                      <span className="sr-only">{m.studio_question_number({ number: i + 1 })}</span>
                      <span aria-hidden>{i + 1}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          ) : null}
          {lesson.quiz ? (
            <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
              <Button asChild variant="link" size="inline">
                <Link
                  to="/courses/$courseId/lessons/$lessonId/quiz"
                  params={{ courseId, lessonId }}
                >
                  {m.studio_view_quiz()} <span aria-hidden>→</span>
                </Link>
              </Button>
              <ConfirmDialog
                destructive
                trigger={
                  <Button variant="link" size="inline" className="text-destructive">
                    {m.studio_section_delete()}
                    <span className="sr-only">{`: ${lesson.quiz.title}`}</span>
                  </Button>
                }
                copy={{
                  title: m.studio_delete_named({ name: lesson.quiz.title }),
                  description: m.studio_quiz_delete_body(),
                  confirm: m.studio_quiz_delete(),
                }}
                onConfirm={async () => {
                  await api.delete(`/courses/${courseId}/lessons/${lessonId}/quiz`)
                  await refresh()
                  form.reset(toValues(null, lesson.title))
                  setSaved(false)
                }}
              />
            </footer>
          ) : null}
        </EditorDesk>
      }
    >
      <div className="flex min-w-0 flex-col gap-6">
        {header}
        {draft ? (
          <DraftInPlace>
            <QuizPreview draft={draft} />
          </DraftInPlace>
        ) : null}
        <form
          id={formId}
          method="post"
          noValidate
          hidden={draft !== null}
          className="flex flex-col gap-12 [&[hidden]]:hidden"
          onSubmit={(event) => {
            event.preventDefault()
            void form.handleSubmit()
          }}
        >
          <form.AppField name="title">
            {(field) => (
              <field.TextareaField
                {...titleArea}
                label={m.studio_quiz_title()}
                hideLabel
                className={cn('type-title!', inPlaceClass, 'border-line')}
              />
            )}
          </form.AppField>
          <form.AppField name="questions" mode="array">
            {(list) => (
              <>
                {questions.length === 0 ? (
                  <p className="text-base text-muted-foreground">{m.studio_quiz_empty()}</p>
                ) : null}
                {questions.map((question, i) => {
                  const number = m.studio_question_number({ number: i + 1 })
                  return (
                    <fieldset
                      // oxlint-disable-next-line react/no-array-index-key -- questions have no stable id
                      key={i}
                      id={`question-${i}`}
                      aria-label={number}
                      className="flex min-w-0 scroll-mt-24 flex-col gap-5"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span className="label-mono text-signal">{number}</span>
                        <span className="-mr-3 flex">
                          <MoveButtons
                            id={`question-${i}`}
                            name={number}
                            isFirst={i === 0}
                            isLast={i === questions.length - 1}
                            onMove={(step) => {
                              void list.moveValue(i, i + step)
                              // Rows are keyed by index, so the focus has to follow the question.
                              document
                                .getElementById(moveButtonId(`question-${i + step}`, step))
                                ?.focus()
                            }}
                          />
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(event) => {
                              focusBefore(event.currentTarget.closest('fieldset'))
                              void list.removeValue(i)
                            }}
                          >
                            <Trash2Icon aria-hidden />
                            <span className="sr-only">
                              {m.studio_remove_named({ name: number })}
                            </span>
                          </Button>
                        </span>
                      </div>
                      <form.AppField name={`questions[${i}].prompt`}>
                        {(field) => (
                          <field.TextareaField
                            label={m.studio_question_prompt()}
                            hideLabel
                            placeholder={m.studio_question_prompt()}
                            rows={1}
                            className={cn('type-heading!', inPlaceClass, 'border-line')}
                          />
                        )}
                      </form.AppField>
                      <form.AppField name={`questions[${i}].correctIndex`}>
                        {(correct) => (
                          <div className="flex flex-col gap-3">
                            <p className="text-sm text-muted-foreground">
                              {m.studio_question_correct_hint()}
                            </p>
                            {question.options.map((_, j) => (
                              <div
                                // oxlint-disable-next-line react/no-array-index-key -- options are plain strings
                                key={j}
                                className="flex min-h-14 items-center border border-line pr-1 transition-colors focus-within:border-line-strong has-checked:border-correct has-aria-invalid:border-destructive"
                              >
                                <label className="flex size-14 shrink-0 cursor-pointer items-center justify-center self-start">
                                  <input
                                    type="radio"
                                    className="peer sr-only"
                                    name={correct.name}
                                    checked={correct.state.value === j}
                                    data-invalid={
                                      (j === 0 && correct.state.meta.errors.length > 0) || undefined
                                    }
                                    onChange={() => correct.handleChange(j)}
                                  />
                                  <span className="sr-only">
                                    {m.studio_option_correct({ number: j + 1 })}
                                  </span>
                                  <span
                                    aria-hidden
                                    className="label-mono grid size-7 place-items-center border border-line-strong text-muted-foreground outline-offset-2 outline-signal transition-colors peer-checked:border-correct peer-checked:bg-correct peer-checked:text-canvas peer-focus-visible:outline hover:border-correct"
                                  >
                                    {correct.state.value === j ? '✓' : String.fromCharCode(65 + j)}
                                  </span>
                                </label>
                                <div className="min-w-0 flex-1 [&_p]:pb-3">
                                  <form.AppField name={`questions[${i}].options[${j}]`}>
                                    {(field) => (
                                      <field.TextField
                                        label={m.studio_option_number({ number: j + 1 })}
                                        hideLabel
                                        placeholder={m.studio_option_number({ number: j + 1 })}
                                        autoComplete="off"
                                        className="border-0 bg-transparent px-0"
                                      />
                                    )}
                                  </form.AppField>
                                </div>
                                {question.options.length > 2 ? (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={(event) => {
                                      focusBefore(event.currentTarget.parentElement)
                                      correct.handleChange(
                                        correctIndexAfterRemoval(correct.state.value, j),
                                      )
                                      void form.removeFieldValue(`questions[${i}].options`, j)
                                    }}
                                  >
                                    <XIcon aria-hidden />
                                    <span className="sr-only">
                                      {m.studio_remove_named({
                                        name: m.studio_option_number({ number: j + 1 }),
                                      })}
                                    </span>
                                  </Button>
                                ) : null}
                              </div>
                            ))}
                            {correct.state.meta.errors.length > 0 ? (
                              <InlineError>{m.studio_error_correct_required()}</InlineError>
                            ) : null}
                            {question.options.length < 6 ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="-ml-3 self-start"
                                onClick={() => form.pushFieldValue(`questions[${i}].options`, '')}
                              >
                                <PlusIcon aria-hidden />
                                {m.studio_option_add()}
                              </Button>
                            ) : null}
                          </div>
                        )}
                      </form.AppField>
                      <form.AppField name={`questions[${i}].explanation`}>
                        {(field) => (
                          <field.TextareaField
                            label={`${m.studio_question_explanation()} (${m.common_optional()})`}
                            rows={1}
                            className={cn(inPlaceClass, 'border-line text-base')}
                          />
                        )}
                      </form.AppField>
                    </fieldset>
                  )
                })}
                {questions.length === 0 && list.state.meta.errors.length > 0 ? (
                  <InlineError>{m.studio_error_questions_required()}</InlineError>
                ) : null}
                {questions.length < 50 ? (
                  <Button
                    variant="outline"
                    className="self-start"
                    onClick={() => list.pushValue(EMPTY_QUESTION)}
                  >
                    <PlusIcon aria-hidden />
                    {m.studio_question_add()}
                  </Button>
                ) : null}
              </>
            )}
          </form.AppField>
        </form>
      </div>
    </EditorPage>
  )
}

function QuizPreview({ draft }: { draft: QuizDraft }) {
  return (
    <ol className="flex list-decimal flex-col gap-6 pl-6 text-base text-ink">
      {draft.questions.map((question) => (
        <li key={question.prompt}>
          {question.prompt}
          <ul className="mt-2 flex flex-col gap-1 text-soft">
            {question.options.map((option, index) => (
              <li key={option}>
                {index === question.correctIndex ? (
                  <span className="text-correct">
                    <span className="sr-only">{m.studio_correct_prefix()}</span>
                    <span aria-hidden>✓ </span>
                    {option}
                  </span>
                ) : (
                  option
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}
