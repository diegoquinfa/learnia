import { m } from '@learnia/i18n/messages'
import { useSyncExternalStore } from 'react'
import { CopyField } from '#/shared/ui/copy-field'
import { rowsClass } from '#/shared/ui/page'

const noSubscription = () => () => {}

export function McpSection() {
  // The origin is only known in the browser; the server renders the path.
  const origin = useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => '',
  )
  const url = `${origin}/api/mcp`
  const copy = {
    button: m.settings_copy(),
    copied: m.settings_copied(),
    failed: m.settings_copy_failed(),
  }
  return (
    <div className="flex max-w-prose flex-col gap-8">
      <p className="text-muted-foreground">{m.settings_mcp_intro()}</p>
      <ol className="flex list-decimal flex-col gap-3 pl-5 marker:text-muted-foreground">
        <li>{m.settings_mcp_step_1()}</li>
        <li>{m.settings_mcp_step_2()}</li>
        <li>{m.settings_mcp_step_3()}</li>
      </ol>
      <div className={rowsClass}>
        <div className="py-4">
          <CopyField label={m.settings_mcp_url()} value={url} copy={copy} />
        </div>
        <div className="py-4">
          <CopyField
            label={m.settings_mcp_command()}
            value={`claude mcp add --transport http learnia ${url}`}
            copy={copy}
          />
        </div>
      </div>
    </div>
  )
}
