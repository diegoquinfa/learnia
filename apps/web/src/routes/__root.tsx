import { m } from '@learnia/i18n/messages'
import type { QueryClient } from '@tanstack/react-query'
import {
  HeadContent,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { getLocale } from '#/shared/i18n/locale'
import { RootNotFoundPage } from '#/shared/layout/status-pages'
import { pageTitle } from '#/shared/lib/page-title'
import appCss from '../styles.css?url'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ match }) => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#0a0a0a' },
      // The router's only mark for an unknown URL.
      // oxlint-disable-next-line no-underscore-dangle
      ...(match._notFound
        ? pageTitle(m.common_not_found_title()).meta
        : [{ title: m.common_app_name() }]),
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  shellComponent: RootDocument,
  notFoundComponent: RootNotFoundPage,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang={getLocale()}>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
