import { m } from '@learnia/i18n/messages'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { api } from '#/shared/api/client'
import { meQuery, type Me } from '#/shared/auth/session'
import { Button } from '#/shared/ui/button'
import { CourseCover } from '#/shared/ui/course-cover'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from '#/shared/ui/dialog'
import { EmptyState, InlineError, Progress } from '#/shared/ui/feedback'
import { Page, Section } from '#/shared/ui/page'
import {
  courseQuery,
  invalidateLearning,
  progressQuery,
  type CourseOutline as Course,
} from '../queries'
import { CourseInviteDialog } from './course-invite-dialog'
import { CourseOutline } from './course-outline'
import { roleLabel } from './course-row'
import { StepLink } from './step-link'

/** Mirrors the API rule, which is the one that counts. */
export function canEdit(me: Me, myRole: Course['myRole']): boolean {
  return me.capabilities.canManageInstance || myRole === 'owner' || myRole === 'editor'
}

export function CoursePage({ courseId }: { courseId: string }) {
  const { data: me } = useSuspenseQuery(meQuery)
  const { data } = useSuspenseQuery(courseQuery(courseId))
  const { data: progress } = useSuspenseQuery(progressQuery(courseId))
  const { course, modules, myRole, canInvite } = data
  const editable = canEdit(me, myRole)
  return (
    <Page>
      <header className="flex flex-col gap-8 pb-8 md:pb-12">
        <div className="flex items-center gap-4">
          <CourseCover color={course.coverColor} title={course.title} />
          <span className="label-mono text-muted-foreground">{roleLabel(myRole)}</span>
        </div>
        <h1 className="type-display max-w-5xl break-words">{course.title}</h1>
        {course.description ? (
          <p className="max-w-prose text-base break-words whitespace-pre-line text-soft">
            {course.description}
          </p>
        ) : null}
        {progress.totalLessons > 0 ? (
          <Progress
            value={progress.completedCount}
            max={progress.totalLessons}
            label={course.title}
            className="max-w-sm"
          />
        ) : null}
        <div className="flex flex-wrap gap-3">
          {progress.next ? (
            <Button asChild className="max-w-full">
              <StepLink courseId={courseId} step={progress.next}>
                <span className="truncate">
                  {m.learning_continue()}: {progress.next.title}
                </span>
                <span aria-hidden>→</span>
              </StepLink>
            </Button>
          ) : null}
          {editable ? (
            <Button asChild variant="outline">
              <Link to="/studio/courses/$courseId" params={{ courseId }}>
                {m.learning_edit()}
              </Link>
            </Button>
          ) : null}
          {canInvite ? (
            <CourseInviteDialog courseId={courseId} canManage={editable} />
          ) : null}
          {myRole === 'editor' || myRole === 'student' ? (
            <LeaveDialog courseId={courseId} title={course.title} userId={me.user.id} />
          ) : null}
        </div>
      </header>
      <Section index={1} title={m.learning_outline()}>
        {modules.length === 0 ? (
          <EmptyState title={m.learning_no_content_title()}>
            {editable
              ? m.learning_no_content_body_editor()
              : m.learning_no_content_body()}
          </EmptyState>
        ) : (
          <CourseOutline courseId={courseId} modules={modules} progress={progress} />
        )}
      </Section>
    </Page>
  )
}

function LeaveDialog({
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
    mutationFn: () =>
      api.delete(
        `/courses/${encodeURIComponent(courseId)}/members/${encodeURIComponent(userId)}`,
      ),
    onSuccess: async () => {
      // Leave the page first: its queries would refetch into a 403.
      await navigate({ to: '/courses' })
      queryClient.removeQueries(courseQuery(courseId))
      queryClient.removeQueries(progressQuery(courseId))
      // Leaving as an editor can also close Studio.
      await Promise.all([
        invalidateLearning(queryClient),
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
