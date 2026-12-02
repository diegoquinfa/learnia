import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { InlineError } from '#/shared/ui/feedback'
import { invalidateProgress, progressQuery } from '../api/courses.queries'
import { lessonPath } from '../api/lessons.queries'

type LessonIds = { courseId: string; lessonId: string }

export function LessonCompleteButton({ courseId, lessonId }: LessonIds) {
  const queryClient = useQueryClient()
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const completed = progress.completedLessonIds.includes(lessonId)
  const mutationKey = ['lesson-progress', lessonId]
  const toggle = useMutation({
    mutationKey,
    mutationFn: () =>
      api.put(`${lessonPath(courseId, lessonId)}/progress`, { completed: !completed }),
    onSuccess: () => invalidateProgress(queryClient, courseId),
  })
  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {completed ? (
          <span role="status" className="text-base text-correct">
            <span aria-hidden>✓ </span>
            {m.learning_completed()}
          </span>
        ) : null}
        <Button
          variant={completed ? 'ghost' : 'primary'}
          // Not `disabled`: that would drop keyboard focus to the page.
          aria-disabled={toggle.isPending}
          aria-busy={toggle.isPending}
          onClick={() => {
            // The cache knows at once; `isPending` waits for the next render.
            if (!queryClient.isMutating({ mutationKey })) toggle.mutate()
          }}
        >
          {completed ? m.learning_mark_incomplete() : m.learning_mark_completed()}
        </Button>
      </div>
      {toggle.error ? <InlineError error={toggle.error} /> : null}
    </div>
  )
}
