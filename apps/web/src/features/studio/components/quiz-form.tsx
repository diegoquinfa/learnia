import { m } from '@learnia/i18n/messages'
import { useStore } from '@tanstack/react-form'
import { PlusIcon, Trash2Icon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import { InlineError } from '#/shared/ui/feedback'
import { focusBefore } from '#/shared/ui/focus'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { useRefresh } from '../api/courses.queries'
import type { Quiz } from '../api/lessons.queries'
import { useAiDraft } from '../hooks/use-ai-draft'
import { parseQuizDraft, quizPrompt, type QuizDraft } from '../lib/ai-draft'
import { correctIndexAfterRemoval } from '../lib/quiz-rules'
import { quizFormSchema } from '../lib/quiz-schema'
import { AiDraftBox } from './ai-draft-box'
import type { LessonSectionProps } from './lesson-form'
import { MoveButtons, moveButtonId } from './move-buttons'
import { AiUnavailable, SaveStatus } from './status'

const EMPTY_QUESTION = {
  prompt: '',
  options: ['', ''],
  correctIndex: -1,
  explanation: '',
}

function toValues(quiz: Quiz | null, lessonTitle: string): QuizDraft {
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
}: LessonSectionProps) {
  const refresh = useRefresh()
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState(false)
  const ai = useAiDraft({ courseId, lessonId })
  const draft = ai.isLoading ? null : parseQuizDraft(ai.text)
  const form = useAppForm({
    defaultValues: toValues(lesson.quiz, lesson.title),
    validationLogic: submitThenChange,
    validators: { onDynamic: quizFormSchema },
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

  return (
    <div className="flex flex-col gap-10">
      <form
        method="post"
        noValidate
        className="flex flex-col gap-8"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.AppField name="title">
          {(field) => (
            <field.TextField label={m.studio_quiz_title()} autoComplete="off" />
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
                    aria-label={number}
                    className="flex flex-col gap-6 border-t border-line pt-4"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="label-mono text-muted-foreground">{number}</span>
                      <span className="flex">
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
                          className="min-h-20"
                        />
                      )}
                    </form.AppField>
                    <form.AppField name={`questions[${i}].correctIndex`}>
                      {(correct) => (
                        <div className="flex flex-col gap-4">
                          <p className="text-sm text-muted-foreground">
                            {m.studio_question_correct_hint()}
                          </p>
                          {question.options.map((_, j) => (
                            <div
                              // oxlint-disable-next-line react/no-array-index-key -- options are plain strings
                              key={j}
                              className="flex items-start gap-2"
                            >
                              <label className="mt-6 flex size-12 shrink-0 cursor-pointer items-center justify-center">
                                <input
                                  type="radio"
                                  className="size-4 accent-correct"
                                  name={correct.name}
                                  checked={correct.state.value === j}
                                  onChange={() => correct.handleChange(j)}
                                />
                                <span className="sr-only">
                                  {m.studio_option_correct({ number: j + 1 })}
                                </span>
                              </label>
                              <div className="min-w-0 flex-1">
                                <form.AppField name={`questions[${i}].options[${j}]`}>
                                  {(field) => (
                                    <field.TextField
                                      label={m.studio_option_number({ number: j + 1 })}
                                      autoComplete="off"
                                    />
                                  )}
                                </form.AppField>
                              </div>
                              {question.options.length > 2 ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="mt-6"
                                  onClick={(event) => {
                                    focusBefore(event.currentTarget.parentElement)
                                    correct.handleChange(
                                      correctIndexAfterRemoval(correct.state.value, j),
                                    )
                                    void form.removeFieldValue(
                                      `questions[${i}].options`,
                                      j,
                                    )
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
                              className="self-start"
                              onClick={() =>
                                form.pushFieldValue(`questions[${i}].options`, '')
                              }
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
                          label={m.studio_question_explanation()}
                          hint={m.common_optional()}
                          className="min-h-20"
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
        {error ? <InlineError error={error} /> : null}
        <div className="flex flex-wrap items-center gap-4">
          <form.AppForm>
            <form.SubmitButton>{m.studio_quiz_save()}</form.SubmitButton>
          </form.AppForm>
          {lesson.quiz ? (
            <ConfirmDialog
              destructive
              trigger={<Button variant="destructive">{m.studio_quiz_delete()}</Button>}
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
          ) : null}
          <SaveStatus dirty={formDirty} saved={saved} />
        </div>
      </form>
      {hasAi ? (
        <AiDraftBox
          ai={ai}
          generateLabel={m.studio_ai_quiz()}
          blockedReason={
            lesson.contentMarkdown.trim() ? undefined : m.studio_ai_quiz_needs_content()
          }
          preview={draft ? <QuizPreview draft={draft} /> : null}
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
      )}
    </div>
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
