import { m } from '@learnia/i18n/messages'
import { Tabs } from 'radix-ui'
import { useState } from 'react'
import { providerLabel } from '#/shared/ai'
import { getLocale } from '#/shared/i18n/locale'
import { Button } from '#/shared/ui/button'
import type { AiUsageKeySource } from '../api/ai-usage.keys'
import type { AiUsageFeature, AiUsageReport } from '../api/ai-usage.queries'
import { formatTokens } from '../lib/format-usage'
import { UsageCost } from './usage-cost'

type Row = {
  key: string
  name: string
  detail?: string | null
  requests: number
  /** The API does not count conversations per feature. */
  conversations?: number
  totalTokens: number
  estimatedCostMicroUsd: number
}

const TOP = 10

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

function breakdownViews(
  report: AiUsageReport,
): Array<{ value: string; label: string; rows: Row[] }> {
  const views = [
    {
      value: 'courses',
      label: m.analytics_breakdown_courses(),
      rows: report.byCourse.map((row) => ({
        ...row,
        key: row.courseId,
        name: row.courseTitle ?? m.analytics_deleted_course(),
      })),
    },
    {
      value: 'lessons',
      label: m.analytics_breakdown_lessons(),
      rows: report.byLesson.map((row) => ({
        ...row,
        key: `${row.courseId}:${row.lessonId}`,
        name: row.lessonTitle ?? m.analytics_deleted_lesson(),
        detail: row.courseTitle ?? m.analytics_deleted_course(),
      })),
    },
    {
      value: 'models',
      label: m.analytics_breakdown_models(),
      rows: report.byProviderModel.map((row) => ({
        ...row,
        key: `${row.keySource}:${row.provider}:${row.model}`,
        name: row.model,
        detail: `${providerLabel(row.provider)} · ${sourceLabel(row.keySource)}`,
      })),
    },
    {
      value: 'features',
      label: m.analytics_breakdown_features(),
      rows: report.byFeature.map((row) => ({
        ...row,
        key: row.feature,
        name: featureLabel(row.feature),
      })),
    },
  ]
  if (!report.byUser) return views
  return [
    {
      value: 'users',
      label: m.analytics_breakdown_users(),
      rows: report.byUser.map((row) => ({
        ...row,
        key: row.userId,
        name: row.userName ?? m.analytics_deleted_user(),
        detail: row.userEmail,
      })),
    },
    ...views,
  ]
}

/** One ranking by tokens, read by user, course, lesson, model or feature. */
export function UsageBreakdown({ report }: { report: AiUsageReport }) {
  const views = breakdownViews(report)
  return (
    <Tabs.Root defaultValue={views[0]!.value} className="flex flex-col gap-6">
      <h3 className="type-heading-sm">{m.analytics_breakdown_title()}</h3>
      <Tabs.List
        aria-label={m.analytics_breakdown_title()}
        className="flex gap-6 overflow-x-auto border-b border-line md:gap-8"
      >
        {views.map((view) => (
          <Tabs.Trigger
            key={view.value}
            value={view.value}
            className="label-mono flex min-h-11 shrink-0 items-center gap-2 border-b border-transparent text-muted-foreground transition-colors hover:text-ink focus-visible:-outline-offset-1 data-[state=active]:border-signal data-[state=active]:text-ink"
          >
            {view.label}
            <span className="text-muted-foreground tabular-nums">{view.rows.length}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {views.map((view) => (
        <Tabs.Content key={view.value} value={view.value}>
          <Ranking rows={view.rows} total={report.summary.totalTokens} caption={view.label} />
        </Tabs.Content>
      ))}
    </Tabs.Root>
  )
}

function Ranking({ rows, total, caption }: { rows: Row[]; total: number; caption: string }) {
  const [expanded, setExpanded] = useState(false)
  const locale = getLocale()
  if (rows.length === 0) {
    return <p className="py-6 text-base text-muted-foreground">{m.analytics_breakdown_empty()}</p>
  }

  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const withConversations = rows.some((row) => row.conversations !== undefined)
  const number = 'py-4 pl-4 text-right align-top whitespace-nowrap md:pl-8'
  const wide = `${number} hidden md:table-cell`

  return (
    <div className="flex flex-col items-start gap-6">
      <table className="w-full text-sm tabular-nums">
        <caption className="sr-only">{caption}</caption>
        <thead className="label-mono text-muted-foreground">
          <tr className="border-b border-line [&>th]:pt-0 [&>th]:font-normal">
            <th scope="col" className="w-full pb-4 text-left">
              {m.analytics_col_name()}
            </th>
            <th scope="col" className={wide}>
              {m.analytics_col_share()}
            </th>
            {withConversations ? (
              <th scope="col" className={wide}>
                {m.analytics_conversations()}
              </th>
            ) : null}
            <th scope="col" className={wide}>
              {m.analytics_col_requests()}
            </th>
            <th scope="col" className={number}>
              {m.analytics_col_tokens()}
            </th>
            <th scope="col" className={number}>
              {m.analytics_cost()}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-b border-line">
          {(expanded ? rows : rows.slice(0, TOP)).map((row) => {
            const share = total > 0 ? row.totalTokens / total : 0
            return (
              <tr key={row.key}>
                <th scope="row" className="py-4 text-left font-normal">
                  <span className="text-base font-medium break-words text-ink [overflow-wrap:anywhere]">
                    {row.name}
                  </span>
                  {row.detail ? (
                    <span className="mt-1 block text-muted-foreground [overflow-wrap:anywhere]">
                      {row.detail}
                    </span>
                  ) : null}
                  <span aria-hidden className="mt-3 block h-0.5 bg-line">
                    <span
                      className="block h-full origin-left animate-fill bg-signal"
                      style={{ width: `${share * 100}%` }}
                    />
                  </span>
                  <span className="mt-2 block text-muted-foreground md:hidden">
                    {percent.format(share)} · {m.analytics_col_requests()}:{' '}
                    {row.requests.toLocaleString(locale)}
                    {row.conversations === undefined
                      ? null
                      : ` · ${m.analytics_conversations()}: ${row.conversations.toLocaleString(locale)}`}
                  </span>
                </th>
                <td className={`${wide} text-soft`}>{percent.format(share)}</td>
                {withConversations ? (
                  <td className={`${wide} text-soft`}>
                    {row.conversations?.toLocaleString(locale)}
                  </td>
                ) : null}
                <td className={`${wide} text-soft`}>{row.requests.toLocaleString(locale)}</td>
                <td className={`${number} text-ink`}>{formatTokens(row.totalTokens)}</td>
                <td className={`${number} text-soft`}>
                  <UsageCost usage={row} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {!expanded && rows.length > TOP ? (
        <Button variant="outline" size="sm" onClick={() => setExpanded(true)}>
          {m.analytics_breakdown_show_all({ count: rows.length.toLocaleString(locale) })}
        </Button>
      ) : null}
    </div>
  )
}
