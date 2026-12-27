import { m } from '@learnia/i18n/messages'
import { useState } from 'react'
import { getLocale } from '#/shared/i18n/locale'
import { cn } from '#/shared/lib/utils'
import type { AiUsageReport } from '../api/ai-usage.queries'
import { fillTimeline, formatBucketLabel, formatCost, formatTokens } from '../lib/format-usage'
import { UsageCost } from './usage-cost'

/** One column per period. Pointing at one, or moving with the arrow keys, reads its numbers. */
export function UsageTimeline({ report }: { report: AiUsageReport }) {
  const [selected, setSelected] = useState<number | null>(null)
  const locale = getLocale()
  const points = fillTimeline(report)
  const max = Math.max(1, ...points.map((point) => point.totalTokens))
  const peak = Math.max(
    0,
    points.findIndex((point) => point.totalTokens === max),
  )
  const active = selected ?? peak
  const point = points[active]
  if (!point) return null

  const label = (bucket: string) => formatBucketLabel(bucket, report.granularity, locale)
  const middle = Math.floor((points.length - 1) / 2)

  return (
    <div className="relative flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex flex-col gap-2">
          <h3 className="label-mono text-muted-foreground">
            {m.analytics_chart_label()}
            <span aria-hidden className="text-faint">
              {' / '}
            </span>
            {selected === null ? m.analytics_chart_peak() : m.analytics_chart_selected()}
          </h3>
          <p className="type-heading-sm tabular-nums">{label(point.bucket)}</p>
        </div>
        <dl className="flex gap-6 text-sm tabular-nums">
          <Reading label={m.analytics_col_tokens()}>{formatTokens(point.totalTokens)}</Reading>
          <Reading label={m.analytics_col_requests()}>
            {point.requests.toLocaleString(locale)}
          </Reading>
          <Reading label={m.analytics_cost()}>
            <UsageCost usage={point} />
          </Reading>
        </dl>
      </div>

      <input
        type="range"
        className="peer sr-only"
        min={0}
        max={points.length - 1}
        value={active}
        onChange={(event) => setSelected(event.target.valueAsNumber)}
        onBlur={() => setSelected(null)}
        aria-label={m.analytics_chart_label()}
        aria-valuetext={m.analytics_chart_point({
          period: label(point.bucket),
          tokens: formatTokens(point.totalTokens),
          requests: point.requests.toLocaleString(locale),
          cost: formatCost(point) ?? m.analytics_cost_unpriced(),
        })}
      />

      <div
        aria-hidden
        className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-3 peer-focus-visible:outline peer-focus-visible:outline-offset-4 peer-focus-visible:outline-signal"
      >
        <div className="label-mono -my-2 flex flex-col justify-between text-right text-muted-foreground tabular-nums">
          <span>{formatTokens(max)}</span>
          <span>{formatTokens(Math.round(max / 2))}</span>
          <span>0</span>
        </div>
        <div
          className="relative h-56 md:h-72 lg:h-104"
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            const index = Math.floor(((event.clientX - box.left) / box.width) * points.length)
            setSelected(Math.min(points.length - 1, Math.max(0, index)))
          }}
          onPointerLeave={() => setSelected(null)}
        >
          <div className="absolute inset-0 flex flex-col justify-between">
            <span className="h-px bg-line" />
            <span className="h-px bg-line" />
            <span className="h-px bg-line-strong" />
          </div>
          <div className="absolute inset-0 flex origin-bottom animate-rise">
            {points.map((item, index) => (
              <div
                key={item.bucket}
                className={cn(
                  'flex h-full min-w-0 flex-1 items-end justify-center px-px transition-opacity sm:px-0.5',
                  selected !== null && selected !== index && 'opacity-40',
                )}
              >
                {item.totalTokens > 0 ? (
                  <div
                    className="flex min-h-0.5 w-full max-w-16 flex-col bg-faint"
                    style={{ height: `${(item.totalTokens / max) * 100}%` }}
                  >
                    <div
                      className="bg-signal"
                      style={{ height: `${(item.completionTokens / item.totalTokens) * 100}%` }}
                    />
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
        {/* Five years fit under their own column; longer axes name the start, middle and end. */}
        {report.granularity === 'year' ? (
          <div className="label-mono col-start-2 flex justify-around text-muted-foreground">
            {points.map((item) => (
              <span key={item.bucket}>{label(item.bucket)}</span>
            ))}
          </div>
        ) : (
          <div className="label-mono col-start-2 flex justify-between gap-4 text-muted-foreground">
            <span>{label(points[0]!.bucket)}</span>
            <span className="hidden sm:inline">{label(points[middle]!.bucket)}</span>
            <span>{label(points.at(-1)!.bucket)}</span>
          </div>
        )}
      </div>
    </div>
  )
}

function Reading({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="label-mono text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}
