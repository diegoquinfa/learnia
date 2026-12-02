import { m } from '@learnia/i18n/messages'
import { useSuspenseQuery } from '@tanstack/react-query'
import { meQuery } from '#/shared/auth/session'
import { getLocale, setLocale } from '#/shared/i18n/locale'
import { Field } from '#/shared/ui/field'
import { Page, PageHeader, Section } from '#/shared/ui/page'
import { Select } from '#/shared/ui/select'
import { AiSection } from './ai-section'
import { McpSection } from './mcp-section'
import { PasswordForm } from './password-form'
import { ProfileForm } from './profile-form'

// Each language is named in itself, so anyone can find theirs.
const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Español' },
] as const

export function SettingsPage() {
  const { data: me } = useSuspenseQuery(meQuery)
  return (
    <Page>
      <PageHeader title={m.common_nav_settings()} />
      <Section index={1} title={m.settings_profile()}>
        <ProfileForm user={me.user} />
      </Section>
      <Section index={2} title={m.settings_password()}>
        <PasswordForm email={me.user.email} />
      </Section>
      <Section index={3} title={m.settings_language()}>
        <div className="max-w-md">
          <Field
            label={m.settings_language_label()}
            hint={m.settings_language_hint()}
          >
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
      <Section index={4} title={m.settings_ai()}>
        <AiSection />
      </Section>
      <Section index={5} title={m.settings_mcp()}>
        <McpSection />
      </Section>
    </Page>
  )
}
