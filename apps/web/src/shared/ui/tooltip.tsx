import { Tooltip as Primitive } from 'radix-ui'
import type { ReactNode } from 'react'

export const TooltipProvider = Primitive.Provider

/** Visual hint only: the trigger still needs its own accessible name. */
export function Tooltip({
  content,
  side = 'top',
  disabled,
  children,
}: {
  content: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left'
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <Primitive.Root>
      <Primitive.Trigger asChild>{children}</Primitive.Trigger>
      {/* Root stays uncontrolled, so toggling `disabled` never remounts the trigger. */}
      {disabled ? null : (
        <Primitive.Portal>
          <Primitive.Content
            side={side}
            sideOffset={8}
            className="label-mono z-50 border border-line-strong bg-popover px-3 py-2 text-ink animate-in fade-in"
          >
            {content}
          </Primitive.Content>
        </Primitive.Portal>
      )}
    </Primitive.Root>
  )
}
