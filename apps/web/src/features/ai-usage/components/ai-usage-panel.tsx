import { m } from '@learnia/i18n/messages'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { RadioGroup } from 'radix-ui'
import { useState } from 'react'
import { cn } from '#/shared/lib/utils'
import { EmptyState, InlineError, Skeleton } from '#/shared/ui/feedback'
import { Section } from '#/shared/ui/page'
import { Select } from '#/shared/ui/select'
import type { AiUsageGranularity, AiUsageKeySource, AiUsageScope } from '../api/ai-usage.keys'
import { aiUsageReportQuery } from '../api/ai-usage.queries'
import { UsageBreakdown } from './usage-breakdown'
import { UsageTimeline } from './usage-timeline'
import { UsageTotals } from './usage-totals'

type KeySourceFilter = 'all' | AiUsageKeySource

const RANGES = [
  { value: 'hour', label: m.analytics_range_hour, title: m.analytics_title_hour },
  { value: 'day', label: m.analytics_range_day, title: m.analytics_title_day },
  { value: 'month', label: m.analytics_range_month, title: m.analytics_title_month },
  { value: 'year', label: m.analytics_range_year, title: m.analytics_title_year },
] as const

/** The usage section of a page. Without a `title` it is named after its period. */
export function AiUsagePanel({ scope, title }: { scope: AiUsageScope; title?: string }) {
  const [granularity, setGranularity] = useState<AiUsageGranularity>('day')
  const [source, setSource] = useState<KeySourceFilter>('all')

  const { data, isPending, isPlaceholderData, error, refetch } = useQuery({
    ...aiUsageReportQuery(scope, {
      granularity,
      keySource: source === 'all' ? undefined : source,
    }),
    placeholderData: keepPreviousData,
  })

  return (
    <Section
      title={title ?? RANGES.find((range) => range.value === granularity)?.title()}
      action={
        <div className="flex flex-wrap items-center gap-3">
          <RadioGroup.Root
            aria-label={m.analytics_range_label()}
            value={granularity}
            onValueChange={(next) => setGranularity(next as AiUsageGranularity)}
            className="flex border border-line-strong"
          >
            {RANGES.map((range) => (
              <RadioGroup.Item
                key={range.value}
                value={range.value}
                className="label-mono h-11 px-3 text-muted-foreground transition-colors hover:text-ink data-[state=checked]:bg-surface data-[state=checked]:text-ink sm:px-4"
              >
                {range.label()}
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>
          <Select
            aria-label={m.analytics_source_label()}
            className="h-[46px] w-auto text-sm"
            value={source}
            onValueChange={setSource}
            options={[
              { value: 'all', label: m.analytics_source_all() },
              { value: 'instance', label: m.analytics_source_instance() },
              { value: 'byok', label: m.analytics_source_byok() },
            ]}
          />
        </div>
      }
    >
      {error ? <InlineError error={error} onRetry={() => void refetch()} /> : null}
      {isPending ? (
        <div aria-busy className="grid gap-12 lg:grid-cols-12">
          <span className="sr-only">{m.common_loading()}</span>
          <Skeleton className="h-96 lg:col-span-4" />
          <Skeleton className="h-96 lg:col-span-8" />
        </div>
      ) : data ? (
        <div
          aria-busy={isPlaceholderData}
          className={cn('transition-opacity', isPlaceholderData && 'opacity-50')}
        >
          {data.summary.requests === 0 ? (
            <EmptyState title={m.analytics_empty()}>{m.analytics_empty_hint()}</EmptyState>
          ) : (
            <div className="flex flex-col gap-16 pt-4">
              <div className="grid gap-12 lg:grid-cols-12">
                <div className="min-w-0 lg:col-span-4">
                  <UsageTotals summary={data.summary} />
                </div>
                <div className="min-w-0 lg:col-span-8">
                  <UsageTimeline key={data.granularity} report={data} />
                </div>
              </div>
              <UsageBreakdown report={data} />
            </div>
          )}
        </div>
      ) : null}
    </Section>
  )
}
