import { useRef, useState } from 'react'
import { Button } from './button'
import { Field } from './field'
import { Input } from './input'

export function CopyField({
  label,
  value,
  hint,
  copy,
  autoFocus,
}: {
  label: string
  value: string
  hint?: string
  copy: { button: string; copied: string; failed: string }
  autoFocus?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'copied' | 'failed'>()

  async function copyValue() {
    try {
      const write = navigator.clipboard?.writeText?.(value)
      if (write) {
        await write
        setStatus('copied')
        return
      }
    } catch {
      // A denied write has the same manual fallback as an unavailable clipboard.
    }
    input.current?.focus()
    input.current?.select()
    setStatus('failed')
  }

  return (
    <Field label={label} hint={hint} error={status === 'failed' ? copy.failed : undefined}>
      {(control) => (
        <>
          <div className="flex gap-3">
            <Input
              {...control}
              ref={input}
              readOnly
              autoFocus={autoFocus}
              value={value}
              className="min-w-0 font-mono text-sm"
              onFocus={(event) => event.currentTarget.select()}
            />
            <Button variant="outline" className="h-12" onClick={() => void copyValue()}>
              {copy.button}
              <span className="sr-only"> {label}</span>
            </Button>
          </div>
          <p role="status" className="text-sm text-muted-foreground empty:sr-only">
            {status === 'copied' ? copy.copied : null}
          </p>
        </>
      )}
    </Field>
  )
}
