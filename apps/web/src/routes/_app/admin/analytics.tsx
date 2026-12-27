import { m } from '@learnia/i18n/messages'
import { createFileRoute } from '@tanstack/react-router'
import { AdminLayout } from '#/features/admin/components/admin-layout'
import { aiUsageReportQuery } from '#/features/ai-usage/api/ai-usage.queries'
import { AiUsagePanel } from '#/features/ai-usage/components/ai-usage-panel'
import { pageTitle } from '#/shared/lib/page-title'
import { Section } from '#/shared/ui/page'

export const Route = createFileRoute('/_app/admin/analytics')({
  loader: ({ context: { queryClient } }) =>
    queryClient.ensureQueryData(aiUsageReportQuery('admin', { granularity: 'day' })),
  head: () => pageTitle(m.analytics_admin_title()),
  component: AdminAnalyticsPage,
})

function AdminAnalyticsPage() {
  return (
    <AdminLayout title={m.analytics_admin_title()}>
      <Section title={m.analytics_admin_title()}>
        <AiUsagePanel scope="admin" />
      </Section>
    </AdminLayout>
  )
}
