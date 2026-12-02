import { m } from '@learnia/i18n/messages'
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { Button } from '../ui/button'
import { EmptyState, InlineError, Skeleton } from '../ui/feedback'
import { Page, PageHeader } from '../ui/page'
import { Lockup } from './lockup'

export function PendingPage() {
  return (
    <Page>
      <div aria-busy className="flex flex-col gap-8">
        <span className="sr-only">{m.common_loading()}</span>
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="h-40 w-full" />
      </div>
    </Page>
  )
}

export function ErrorPage({ error }: ErrorComponentProps) {
  const router = useRouter()
  return (
    <Page>
      <PageHeader title={m.common_error_title()} />
      <InlineError error={error} onRetry={() => void router.invalidate()} />
    </Page>
  )
}

export function NotFoundPage() {
  return (
    <Page>
      <PageHeader title={m.common_not_found_title()} />
      <EmptyState
        title={m.common_not_found_body()}
        action={
          <Button asChild variant="outline">
            <Link to="/">{m.common_back_home()}</Link>
          </Button>
        }
      />
    </Page>
  )
}

/** Unknown URLs render outside the shell, which owns the landmark and the lockup elsewhere. */
export function RootNotFoundPage() {
  return (
    <>
      <header className="container-page pt-8">
        <Lockup />
      </header>
      <main>
        <NotFoundPage />
      </main>
    </>
  )
}

/** Stands in for a page whose feature is not built yet. */
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <Page>
      <PageHeader title={title} />
      <EmptyState title={m.common_placeholder_body()} />
    </Page>
  )
}
