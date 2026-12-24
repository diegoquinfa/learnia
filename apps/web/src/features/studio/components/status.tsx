import { m } from '@learnia/i18n/messages'
import { Link, type ErrorComponentProps } from '@tanstack/react-router'
import { ErrorPage } from '#/shared/layout/status-pages'
import { Button } from '#/shared/ui/button'
import { EmptyState } from '#/shared/ui/feedback'
import { Page, PageHeader } from '#/shared/ui/page'

function Blocked({ title, body }: { title: string; body: string }) {
  return (
    <Page>
      <PageHeader title={title} />
      <EmptyState
        title={body}
        action={
          <Button asChild variant="outline">
            <Link to="/courses">{m.learning_back_to_courses()}</Link>
          </Button>
        }
      />
    </Page>
  )
}

export function StudioForbidden() {
  return <Blocked title={m.studio_forbidden_title()} body={m.studio_forbidden_body()} />
}

export function ProgramForbidden() {
  return <Blocked title={m.programs_program()} body={m.programs_not_manager()} />
}

/** Permission and missing-content failures are final; anything else offers a retry. */
export function StudioError(props: ErrorComponentProps) {
  // SSR keeps only `message`, which carries the code.
  switch (props.error instanceof Error ? props.error.message : undefined) {
    case 'COURSE_FORBIDDEN':
    case 'AUTH_FORBIDDEN':
      return <StudioForbidden />
    case 'PROGRAM_FORBIDDEN':
      return <ProgramForbidden />
    case 'PROGRAM_NOT_FOUND':
    case 'COURSE_NOT_FOUND':
    case 'LESSON_NOT_FOUND':
      return <Blocked title={m.studio_missing_title()} body={m.studio_missing_body()} />
    default:
      return <ErrorPage {...props} />
  }
}

/** In-app AI needs a key; without one, the same work is possible from an MCP client. */
export function AiUnavailable() {
  return (
    <p className="max-w-prose text-sm text-muted-foreground">
      {m.studio_ai_unavailable()}{' '}
      <Button asChild variant="link" size="inline">
        <Link to="/settings">{m.studio_ai_unavailable_link()}</Link>
      </Button>
    </p>
  )
}

export function SaveStatus({ dirty, saved }: { dirty: boolean; saved: boolean }) {
  return (
    <span role="status" className="label-mono text-muted-foreground">
      {dirty ? m.studio_status_unsaved() : saved ? m.studio_status_saved() : null}
    </span>
  )
}
