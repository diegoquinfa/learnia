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
            <Link to="/studio">{m.studio_back()}</Link>
          </Button>
        }
      />
    </Page>
  )
}

export function StudioForbidden() {
  return <Blocked title={m.studio_forbidden_title()} body={m.studio_forbidden_body()} />
}

/** Permission and missing-content failures are final; anything else offers a retry. */
export function StudioError(props: ErrorComponentProps) {
  // SSR keeps only `message`, which carries the code.
  switch (props.error instanceof Error ? props.error.message : undefined) {
    case 'COURSE_FORBIDDEN':
    case 'AUTH_FORBIDDEN':
      return <StudioForbidden />
    case 'COURSE_NOT_FOUND':
    case 'LESSON_NOT_FOUND':
      return (
        <Blocked title={m.studio_missing_title()} body={m.studio_missing_body()} />
      )
    default:
      return <ErrorPage {...props} />
  }
}

/** In-app AI needs a key; without one, the same work is possible from an MCP client. */
export function AiUnavailable() {
  return (
    <div className="flex flex-col items-start gap-4">
      <Button disabled>{m.studio_ai_generate()}</Button>
      <p className="max-w-prose text-sm text-muted-foreground">
        {m.studio_ai_unavailable()}{' '}
        <Button asChild variant="link" size="inline">
          <Link to="/settings">{m.studio_ai_unavailable_link()}</Link>
        </Button>
      </p>
    </div>
  )
}
