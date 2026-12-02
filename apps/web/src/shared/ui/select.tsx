import { m } from '@learnia/i18n/messages'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { Select as Primitive } from 'radix-ui'
import { cn } from '#/shared/lib/utils'
import { controlClass } from './input'

export function Select<T extends string>({
  options,
  value,
  onValueChange,
  placeholder,
  className,
  disabled,
  ...trigger
}: {
  options: ReadonlyArray<{ value: T; label: string }>
  value: T | undefined
  onValueChange: (value: T) => void
  placeholder?: string
  className?: string
  disabled?: boolean
  id?: string
  'aria-label'?: string
  'aria-invalid'?: true
  'aria-describedby'?: string
}) {
  return (
    <Primitive.Root
      value={value ?? ''}
      onValueChange={(next) => onValueChange(next as T)}
      disabled={disabled}
    >
      <Primitive.Trigger
        className={cn(
          controlClass,
          'flex h-12 items-center justify-between gap-3 text-left data-[placeholder]:text-muted-foreground',
          className,
        )}
        {...trigger}
      >
        <span className="truncate">
          {/* Explicit label: Radix alone renders nothing until hydration. */}
          <Primitive.Value
            placeholder={placeholder ?? m.common_select_placeholder()}
          >
            {options.find((option) => option.value === value)?.label}
          </Primitive.Value>
        </span>
        <ChevronDownIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
      </Primitive.Trigger>
      <Primitive.Portal>
        <Primitive.Content
          position="popper"
          sideOffset={4}
          className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) border border-line-strong bg-popover data-[state=open]:animate-in data-[state=open]:fade-in"
        >
          <Primitive.Viewport>
            {options.map((option) => (
              <Primitive.Item
                key={option.value}
                value={option.value}
                className="flex min-h-11 cursor-pointer items-center justify-between gap-4 px-4 text-base text-soft outline-none data-[highlighted]:bg-surface data-[highlighted]:text-ink data-[state=checked]:text-ink"
              >
                <Primitive.ItemText>{option.label}</Primitive.ItemText>
                <Primitive.ItemIndicator>
                  <CheckIcon aria-hidden className="size-4 text-signal" />
                </Primitive.ItemIndicator>
              </Primitive.Item>
            ))}
          </Primitive.Viewport>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  )
}
