import { m } from '@learnia/i18n/messages'
import { cn } from '../lib/utils'

export function Lockup({ className }: { className?: string }) {
  return (
    <span className={cn('label-mono font-medium text-ink', className)}>
      {m.common_app_name()}
    </span>
  )
}
