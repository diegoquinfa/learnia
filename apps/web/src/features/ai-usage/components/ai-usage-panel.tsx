import { m } from '@learnia/i18n/messages'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { providerLabel } from '#/shared/ai'
import { InlineError, Skeleton } from '#/shared/ui/feedback'
import { Field } from '#/shared/ui/field'
import { rowsClass } from '#/shared/ui/page'
import { Select } from '#/shared/ui/select'
import type { AiUsageGranularity, AiUsageKeySource, AiUsageScope } from '../api/ai-usage.keys'
import {
  aiUsageReportQuery,
  type AiUsageFeature,
  type AiUsageReport,
} from '../api/ai-usage.queries'
import { formatBucketLabel, formatMicroUsd, formatTokens } from '../lib/format-usage'

type KeySourceFilter = 'all' | AiUsageKeySource

function featureLabel(feature: AiUsageFeature): string {
  switch (feature) {
    case 'tutor':
      return m.analytics_feature_tutor()
    case 'author':
      return m.analytics_feature_author()
    case 'summary':
      return m.analytics_feature_summary()
    case 'course_writing':
      return m.analytics_feature_course_writing()
  }
}

function sourceLabel(source: AiUsageKeySource): string {
  return source === 'instance' ? m.analytics_source_instance() : m.analytics_source_byok()
}

export function AiUsagePanel({ scope }: { scope: AiUsageScope }) {
  const [granularity, setGranularity] = useState<AiUsageGranularity>('day')
  const [sourceFilter, setSourceFilter] = useState<KeySourceFilter>('all')

  const { data, isPending, error } = useQuery(
    aiUsageReportQuery(scope, {
      granularity,
      keySource: sourceFilter === 'all' ? undefined : sourceFilter,
    }),
  )

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <p className="max-w-prose text-base text-soft">
          {scope === 'admin' ? m.analytics_admin_intro() : m.analytics_user_intro()}
        </p>
        <div className="grid grid-cols-2 gap-4 sm:w-auto sm:min-w-80">
          <Field label={m.analytics_granularity_label()}>
            {(control) => (
              <Select
                {...control}
                value={granularity}
                onValueChange={(next) => setGranularity(next as AiUsageGranularity)}
                options={[
                  { value: 'hour', label: m.analytics_granularity_hour() },
                  { value: 'day', label: m.analytics_granularity_day() },
                  { value: 'month', label: m.analytics_granularity_month() },
                  { value: 'year', label: m.analytics_granularity_year() },
                ]}
              />
            )}
          </Field>
          <Field label={m.analytics_source_label()}>
            {(control) => (
              <Select
                {...control}
                value={sourceFilter}
                onValueChange={(next) => setSourceFilter(next as KeySourceFilter)}
                options={[
                  { value: 'all', label: m.analytics_source_all() },
                  { value: 'instance', label: m.analytics_source_instance() },
                  { value: 'byok', label: m.analytics_source_byok() },
                ]}
              />
            )}
          </Field>
        </div>
      </div>

      {error ? <InlineError error={error} /> : null}

      {isPending ? (
        <div aria-busy className="flex flex-col gap-8">
          <span className="sr-only">{m.common_loading()}</span>
          <div className="grid grid-cols-2 gap-6 border-y border-line py-6 md:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
          <Skeleton className="h-44 w-full" />
        </div>
      ) : data ? (
        <UsageReportBody report={data} scope={scope} />
      ) : null}
    </div>
  )
}

function UsageReportBody({ report, scope }: { report: AiUsageReport; scope: AiUsageScope }) {
  const { summary } = report
  const maxTimelineTokens = Math.max(1, ...report.timeline.map((p) => p.totalTokens))

  const costDetail =
    summary.requests > 0 && summary.pricedRequests === 0
      ? m.analytics_kpi_cost_unpriced()
      : summary.unpricedRequests > 0
        ? m.analytics_kpi_cost_partial({ unpriced: String(summary.unpricedRequests) })
        : null

  return (
    <div className="flex flex-col gap-10">
      <dl className="grid grid-cols-2 gap-6 border-y border-line py-6 md:grid-cols-4">
        <Kpi
          label={m.analytics_kpi_tokens()}
          value={formatTokens(summary.totalTokens)}
          detail={m.analytics_kpi_tokens_detail({
            prompt: formatTokens(summary.promptTokens),
            completion: formatTokens(summary.completionTokens),
          })}
        />
        <Kpi
          label={m.analytics_kpi_conversations()}
          value={summary.conversations.toLocaleString()}
        />
        <Kpi label={m.analytics_kpi_requests()} value={summary.requests.toLocaleString()} />
        <Kpi
          label={m.analytics_kpi_cost()}
          value={
            summary.requests > 0 && summary.pricedRequests === 0
              ? '—'
              : formatMicroUsd(summary.estimatedCostMicroUsd)
          }
          detail={costDetail}
        />
      </dl>

      {summary.requests === 0 ? (
        <p className="border-b border-line pb-8 text-base text-muted-foreground">
          {m.analytics_empty()}
        </p>
      ) : (
        <>
          <Block title={m.analytics_timeline_title()}>
            <div className={rowsClass}>
              {report.timeline.map((point) => {
                const widthPct = Math.max(
                  2,
                  Math.round((point.totalTokens / maxTimelineTokens) * 100),
                )
                return (
                  <div
                    key={point.bucket}
                    className="grid grid-cols-[8rem_1fr_auto] items-center gap-4 py-3 text-sm"
                  >
                    <span className="font-mono text-xs text-soft tabular-nums">
                      {formatBucketLabel(point.bucket, report.granularity)}
                    </span>
                    <div className="h-1 w-full bg-surface">
                      <div className="h-1 bg-signal" style={{ width: `${widthPct}%` }} />
                    </div>
                    <div className="flex items-center gap-4 text-right font-mono text-xs tabular-nums">
                      <span className="text-ink">{formatTokens(point.totalTokens)}</span>
                      <span className="hidden text-muted-foreground sm:inline">
                        {point.requests} {m.analytics_col_requests().toLowerCase()}
                      </span>
                      <span className="w-16 text-soft">
                        {formatMicroUsd(point.estimatedCostMicroUsd)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </Block>

          <Block title={m.analytics_models_title()}>
            <div className={rowsClass}>
              {report.byProviderModel.map((row) => (
                <div
                  key={`${row.keySource}:${row.provider}:${row.model}`}
                  className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-sm"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="font-medium text-ink break-all">
                      {providerLabel(row.provider)} · {row.model}
                    </span>
                    <span className="label-mono text-muted-foreground">
                      {sourceLabel(row.keySource)}
                    </span>
                  </div>
                  <Metrics
                    conversations={row.conversations}
                    requests={row.requests}
                    tokens={row.totalTokens}
                    costMicroUsd={row.estimatedCostMicroUsd}
                  />
                </div>
              ))}
            </div>
          </Block>

          {scope === 'admin' && report.byUser && report.byUser.length > 0 ? (
            <Block title={m.analytics_users_title()}>
              <div className={rowsClass}>
                {report.byUser.map((row) => (
                  <div
                    key={row.userId}
                    className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-sm"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium text-ink">
                        {row.userName ?? m.analytics_deleted_user()}
                      </span>
                      {row.userEmail ? (
                        <span className="text-xs text-muted-foreground">{row.userEmail}</span>
                      ) : null}
                    </div>
                    <Metrics
                      conversations={row.conversations}
                      requests={row.requests}
                      tokens={row.totalTokens}
                      costMicroUsd={row.estimatedCostMicroUsd}
                    />
                  </div>
                ))}
              </div>
            </Block>
          ) : null}

          {report.byCourse.length > 0 ? (
            <Block title={m.analytics_courses_title()}>
              <div className={rowsClass}>
                {report.byCourse.map((row) => (
                  <div
                    key={row.courseId}
                    className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-sm"
                  >
                    <span className="font-medium text-ink">
                      {row.courseTitle ?? m.analytics_deleted_course()}
                    </span>
                    <Metrics
                      conversations={row.conversations}
                      requests={row.requests}
                      tokens={row.totalTokens}
                      costMicroUsd={row.estimatedCostMicroUsd}
                    />
                  </div>
                ))}
              </div>
            </Block>
          ) : null}

          {report.byLesson.length > 0 ? (
            <Block title={m.analytics_lessons_title()}>
              <div className={rowsClass}>
                {report.byLesson.map((row) => (
                  <div
                    key={`${row.courseId}:${row.lessonId}`}
                    className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-sm"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium text-ink">
                        {row.lessonTitle ?? m.analytics_deleted_lesson()}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {row.courseTitle ?? m.analytics_deleted_course()}
                      </span>
                    </div>
                    <Metrics
                      conversations={row.conversations}
                      requests={row.requests}
                      tokens={row.totalTokens}
                      costMicroUsd={row.estimatedCostMicroUsd}
                    />
                  </div>
                ))}
              </div>
            </Block>
          ) : null}

          <Block title={m.analytics_features_title()}>
            <div className={rowsClass}>
              {report.byFeature.map((row) => (
                <div
                  key={row.feature}
                  className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-sm"
                >
                  <span className="text-ink">{featureLabel(row.feature)}</span>
                  <Metrics
                    requests={row.requests}
                    tokens={row.totalTokens}
                    costMicroUsd={row.estimatedCostMicroUsd}
                  />
                </div>
              ))}
            </div>
          </Block>
        </>
      )}
    </div>
  )
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="label-mono text-muted-foreground">{title}</h3>
      {children}
    </div>
  )
}

function Kpi({ label, value, detail }: { label: string; value: string; detail?: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="label-mono text-muted-foreground">{label}</dt>
      <dd className="type-heading tabular-nums text-ink">{value}</dd>
      {detail ? <p className="text-xs text-muted-foreground tabular-nums">{detail}</p> : null}
    </div>
  )
}

function Metrics({
  conversations,
  requests,
  tokens,
  costMicroUsd,
}: {
  conversations?: number
  requests: number
  tokens: number
  costMicroUsd: number
}) {
  return (
    <div className="flex flex-wrap items-center gap-5 font-mono text-xs tabular-nums">
      {conversations !== undefined ? (
        <span className="text-muted-foreground">
          {conversations} {m.analytics_col_conversations().toLowerCase()}
        </span>
      ) : null}
      <span className="text-muted-foreground">
        {requests} {m.analytics_col_requests().toLowerCase()}
      </span>
      <span className="text-ink">
        {formatTokens(tokens)} {m.analytics_col_tokens().toLowerCase()}
      </span>
      <span className="w-16 text-right text-soft">{formatMicroUsd(costMicroUsd)}</span>
    </div>
  )
}
