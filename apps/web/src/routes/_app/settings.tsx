import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { aiUsageReportQuery } from '#/features/ai-usage/api/ai-usage.queries'
import { AiUsagePanel } from '#/features/ai-usage/components/ai-usage-panel'
import { aiConfigQuery } from '#/features/settings/api/settings.queries'
import { AiSection } from '#/features/settings/components/ai-section'
import { McpSection } from '#/features/settings/components/mcp-section'
import { PasswordForm } from '#/features/settings/components/password-form'
import { ProfileForm } from '#/features/settings/components/profile-form'
import { meQuery } from '#/shared/auth/session'
import { getLocale, setLocale } from '#/shared/i18n/locale'
import { pageTitle } from '#/shared/lib/page-title'
import { Field } from '#/shared/ui/field'
import { Page, PageHeader, Section } from '#/shared/ui/page'
import { Select } from '#/shared/ui/select'

export const Route = createFileRoute('/_app/settings')({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(aiConfigQuery),
      context.queryClient.ensureQueryData(aiUsageReportQuery('me', { granularity: 'day' })),
    ]),
  head: () => pageTitle(m.common_nav_settings()),
  component: SettingsPage,
})

// Each language is named in itself, so anyone can find theirs.
const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
] as const

function SettingsPage() {
  const { data: me } = useSuspenseQuery(meQuery)
  return (
    <Page>
      <PageHeader title={m.common_nav_settings()} />
      <Section title={m.settings_profile()}>
        <ProfileForm user={me.user} />
      </Section>
      <Section title={m.settings_password()}>
        <PasswordForm email={me.user.email} />
      </Section>
      <Section title={m.settings_language()}>
        <div className="max-w-md">
          <Field label={m.settings_language_label()} hint={m.settings_language_hint()}>
            {(control) => (
              <Select
                {...control}
                options={LANGUAGES}
                value={getLocale()}
                onValueChange={(locale) => void setLocale(locale)}
              />
            )}
          </Field>
        </div>
      </Section>
      <Section title={m.settings_ai()}>
        <AiSection />
      </Section>
      <Section title={m.analytics_user_title()}>
        <AiUsagePanel scope="me" />
      </Section>
      <Section title={m.settings_mcp()}>
        <McpSection />
      </Section>
    </Page>
  )
}
