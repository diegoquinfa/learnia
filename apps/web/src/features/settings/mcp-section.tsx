import { m } from '@learnia/i18n/messages'
import { useState, useSyncExternalStore } from 'react'
import { Button } from '#/shared/ui/button'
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
  return (
    <div className="flex max-w-prose flex-col gap-8">
      <p className="text-muted-foreground">{m.settings_mcp_intro()}</p>
      <ol className="flex list-decimal flex-col gap-3 pl-5 marker:text-muted-foreground">
        <li>{m.settings_mcp_step_1()}</li>
        <li>{m.settings_mcp_step_2()}</li>
        <li>{m.settings_mcp_step_3()}</li>
      </ol>
      <div className={rowsClass}>
        <CopyRow label={m.settings_mcp_url()} value={url} />
        <CopyRow
          label={m.settings_mcp_command()}
          value={`claude mcp add --transport http learnia ${url}`}
        />
      </div>
    </div>
  )
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [status, setStatus] = useState<'copied' | 'failed'>()
  return (
    <div className="flex flex-col gap-2 py-4">
      <span className="label-mono text-muted-foreground">{label}</span>
      <div className="flex items-center justify-between gap-4">
        <code className="min-w-0 font-mono text-sm break-all select-all">{value}</code>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(value).then(
              () => setStatus('copied'),
              () => setStatus('failed'),
            )
          }}
        >
          {m.settings_copy()}
          <span className="sr-only">{label}</span>
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {status === 'copied' ? m.settings_copied() : null}
        {status === 'failed' ? m.settings_copy_failed() : null}
      </p>
    </div>
  )
}
