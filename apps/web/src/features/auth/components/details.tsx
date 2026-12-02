import type { ReactNode } from 'react'
import { rowsClass } from '#/shared/ui/page'

export function Details({ rows }: { rows: Array<[label: string, value: ReactNode]> }) {
  return (
    <dl className={rowsClass}>
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-col gap-1 py-4">
          <dt className="label-mono text-muted-foreground">{label}</dt>
          <dd className="break-words">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
