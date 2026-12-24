import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { api } from '#/shared/api/client'
import { meQuery } from '#/shared/auth/session'
import { Button } from '#/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTrigger } from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'
import { coursePath, forgetCourse } from '../api/courses.queries'

export function CourseLeaveDialog({
  courseId,
  title,
  userId,
}: {
  courseId: string
  title: string
  userId: string
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const mutationKey = ['course-leave', courseId]
  const leave = useMutation({
    mutationKey,
    mutationFn: () => api.delete(`${coursePath(courseId)}/members/${encodeURIComponent(userId)}`),
    onSuccess: async () => {
      // Leave the page first: its queries would refetch into a 403.
      await navigate({ to: '/courses' })
      // Leaving as an editor can also take away the last course to edit.
      await Promise.all([
        forgetCourse(queryClient, courseId),
        queryClient.invalidateQueries(meQuery),
      ])
    },
  })
  return (
    <Dialog onOpenChange={() => leave.reset()}>
      <DialogTrigger asChild>
        <Button variant="ghost">{m.learning_leave()}</Button>
      </DialogTrigger>
      <DialogContent
        title={m.learning_leave_title()}
        description={m.learning_leave_body({ title })}
      >
        {leave.error ? <InlineError error={leave.error} /> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">{m.common_cancel()}</Button>
          </DialogClose>
          <Button
            variant="destructive"
            // Not `disabled`: that would drop keyboard focus.
            aria-disabled={leave.isPending}
            aria-busy={leave.isPending}
            onClick={() => {
              // The cache knows at once; `isPending` waits for the next render.
              if (!queryClient.isMutating({ mutationKey })) leave.mutate()
            }}
          >
            {m.learning_leave()}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
