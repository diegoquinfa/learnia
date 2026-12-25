import { m } from '@learnia/i18n/messages'
import { XIcon } from 'lucide-react'
import { Dialog as Primitive } from 'radix-ui'
import type { ComponentProps, ReactNode } from 'react'
import { cn } from '#/shared/lib/utils'

export const Dialog = Primitive.Root
export const DialogTrigger = Primitive.Trigger
export const DialogClose = Primitive.Close

export const Sheet = Primitive.Root
export const SheetTrigger = Primitive.Trigger
export const SheetClose = Primitive.Close

type PanelProps = Omit<ComponentProps<typeof Primitive.Content>, 'title'> & {
  title: ReactNode
  description?: ReactNode
  /** Controls beside the close button, in the title row. */
  actions?: ReactNode
}

function Panel({
  title,
  description,
  actions,
  className,
  children,
  ...props
}: PanelProps) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="fixed inset-0 z-50 bg-canvas/80 data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:fade-in" />
      <Primitive.Content
        className={cn(
          'fixed z-50 flex flex-col gap-6 overflow-y-auto overscroll-contain border-line-strong bg-raised p-6 duration-300 ease-out-expo focus:outline-none data-[state=closed]:animate-out data-[state=closed]:fade-out data-[state=open]:animate-in data-[state=open]:fade-in',
          className,
        )}
        {...(description ? {} : { 'aria-describedby': undefined })}
        {...props}
      >
        <div className="flex items-start justify-between gap-6">
          <div className="flex min-w-0 flex-col gap-2">
            <Primitive.Title className="type-heading-sm">{title}</Primitive.Title>
            {description ? (
              <Primitive.Description className="text-sm text-muted-foreground">
                {description}
              </Primitive.Description>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {actions}
            <Primitive.Close className="-m-3 p-3 text-muted-foreground transition-colors hover:text-ink">
              <XIcon aria-hidden className="size-5" />
              <span className="sr-only">{m.common_close()}</span>
            </Primitive.Close>
          </div>
        </div>
        {children}
      </Primitive.Content>
    </Primitive.Portal>
  )
}

/** Centered dialog from `sm`, bottom sheet below it. */
export function DialogContent({ className, ...props }: PanelProps) {
  return (
    <Panel
      className={cn(
        'inset-x-0 bottom-0 max-h-[90dvh] border-t pb-[max(1.5rem,env(safe-area-inset-bottom))] data-[state=open]:slide-in-from-bottom-8 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-full sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border sm:p-8',
        className,
      )}
      {...props}
    />
  )
}

/** Full-height side panel. */
export function SheetContent({
  side = 'right',
  className,
  ...props
}: PanelProps & { side?: 'left' | 'right' }) {
  return (
    <Panel
      className={cn(
        'inset-y-0 w-full max-w-sm',
        side === 'right'
          ? 'right-0 border-l data-[state=open]:slide-in-from-right-8'
          : 'left-0 border-r data-[state=open]:slide-in-from-left-8',
        className,
      )}
      {...props}
    />
  )
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex flex-col-reverse gap-3 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  )
}
