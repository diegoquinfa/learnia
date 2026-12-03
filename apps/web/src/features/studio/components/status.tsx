import { m } from '@learnia/i18n/messages'
import { Link, type ErrorComponentProps } from '@tanstack/react-router'
import { ErrorPage } from '#/shared/layout/status-pages'
import { Button } from '#/shared/ui/button'
import { EmptyState, Skeleton } from '#/shared/ui/feedback'
import { Page, PageHeader, Section } from '#/shared/ui/page'

/** Shape of the course and lesson editors: a title, then one block per section. */
export function EditorPending({ sections }: { sections: string[] }) {
  return (
    <div aria-busy>
      <Page>
        <PageHeader
          meta={<Skeleton className="h-4 w-24" />}
          title={
            <>
              <span className="sr-only">{m.common_loading()}</span>
              <Skeleton className="h-[1.05em] w-64 max-w-full" />
            </>
          }
        />
        {sections.map((title, index) => (
          <Section key={title} index={index + 1} title={title}>
            <Skeleton className="h-96" />
          </Section>
        ))}
      </Page>
    </div>
  )
}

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

export function SaveStatus({ dirty, saved }: { dirty: boolean; saved: boolean }) {
  return (
    <span role="status" className="label-mono text-muted-foreground">
      {dirty ? m.studio_status_unsaved() : saved ? m.studio_status_saved() : null}
    </span>
  )
}
