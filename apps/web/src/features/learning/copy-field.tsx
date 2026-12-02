import { m } from '@learnia/i18n/messages'
import { useState } from 'react'
import { Button } from '#/shared/ui/button'
import { Field } from '#/shared/ui/field'
import { Input } from '#/shared/ui/input'

export function CopyField({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  const [status, setStatus] = useState<'copied' | 'failed'>()
  return (
    <Field
      label={label}
      hint={hint}
      error={status === 'failed' ? m.learning_copy_failed() : undefined}
    >
      {(control) => (
        <div className="flex gap-3">
          <Input
            {...control}
            readOnly
            value={value}
            className="min-w-0 font-mono text-sm"
            onFocus={(event) => event.target.select()}
          />
          <Button
            variant="outline"
            className="h-12"
            onClick={() => {
              // `clipboard` is missing on plain http hosts.
              Promise.resolve()
                .then(() => navigator.clipboard.writeText(value))
                .then(
                  () => setStatus('copied'),
                  () => setStatus('failed'),
                )
            }}
          >
            <span aria-live="polite">
              {status === 'copied' ? m.learning_copied() : m.learning_copy()}
            </span>
          </Button>
        </div>
      )}
    </Field>
  )
}
