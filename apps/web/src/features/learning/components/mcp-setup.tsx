import { m } from '@learnia/i18n/messages'
import { useRouter } from '@tanstack/react-router'
import { CopyField } from '#/shared/ui/copy-field'

export function McpSetup() {
  const { origin } = useRouter()
  return (
    <div className="flex max-w-prose flex-col gap-6">
      <p className="text-base text-soft">{m.learning_mcp_intro()}</p>
      <CopyField
        label={m.learning_mcp_url()}
        value={`${origin}/api/mcp`}
        copy={{
          button: m.learning_copy(),
          copied: m.learning_copied(),
          failed: m.learning_copy_failed(),
        }}
      />
      <ol className="flex flex-col gap-3 text-base text-soft">
        {[m.learning_mcp_step_1(), m.learning_mcp_step_2(), m.learning_mcp_step_3()].map(
          (step, index) => (
            <li key={step} className="flex items-baseline gap-4">
              <span aria-hidden className="label-mono text-faint">
                {String(index + 1).padStart(2, '0')}
              </span>
              {step}
            </li>
          ),
        )}
      </ol>
    </div>
  )
}
