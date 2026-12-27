import {
  and,
  createDb,
  desc,
  eq,
  gte,
  lte,
  ne,
  schema,
  sql,
  type D1Binding,
  type Database,
  type SQL,
} from '@learnia/db'
import type { AiUsageFeature, AiUsageKeySource } from '@learnia/db/schema'

const { aiUsageHourly, courses, lessons, user } = schema
import {
  bucketPrefixLength,
  estimateCostMicroUsd,
  toUtcHourBucket,
  type AiUsageGranularity,
  type TokenUsageCounts,
} from '../domain/ai-usage.policy'

export interface RecordAiUsageInput {
  userId: string
  keySource: 'user' | 'instance' | AiUsageKeySource
  provider: string
  model: string
  feature: AiUsageFeature
  courseId?: string | null
  lessonId?: string | null
  conversationCount?: number
  usage: TokenUsageCounts
  at?: Date
}

export interface AiUsageFilter {
  granularity: AiUsageGranularity
  from: string
  to: string
  userId?: string
  keySource?: AiUsageKeySource
  provider?: string
  courseId?: string
  includeUsers: boolean
}

export interface AiUsageSummary {
  requests: number
  conversations: number
  promptTokens: number
  completionTokens: number
  totalTokens: number
  estimatedCostMicroUsd: number
  pricedRequests: number
  unpricedRequests: number
}

export interface AiUsageTimelinePoint {
  bucket: string
  requests: number
  conversations: number
  promptTokens: number
  completionTokens: number
  totalTokens: number
  estimatedCostMicroUsd: number
}

export interface AiUsageProviderModelRow {
  keySource: AiUsageKeySource
  provider: string
  model: string
  requests: number
  conversations: number
  promptTokens: number
  completionTokens: number
  totalTokens: number
  estimatedCostMicroUsd: number
}

export interface AiUsageFeatureRow {
  feature: AiUsageFeature
  requests: number
  totalTokens: number
  estimatedCostMicroUsd: number
}

export interface AiUsageCourseRow {
  courseId: string
  courseTitle: string | null
  requests: number
  conversations: number
  totalTokens: number
  estimatedCostMicroUsd: number
}

export interface AiUsageLessonRow {
  courseId: string
  courseTitle: string | null
  lessonId: string
  lessonTitle: string | null
  requests: number
  conversations: number
  totalTokens: number
  estimatedCostMicroUsd: number
}

export interface AiUsageUserRow {
  userId: string
  userName: string | null
  userEmail: string | null
  requests: number
  conversations: number
  totalTokens: number
  estimatedCostMicroUsd: number
}

export interface AiUsageReport {
  granularity: AiUsageGranularity
  from: string
  to: string
  summary: AiUsageSummary
  timeline: AiUsageTimelinePoint[]
  byProviderModel: AiUsageProviderModelRow[]
  byFeature: AiUsageFeatureRow[]
  byCourse: AiUsageCourseRow[]
  byLesson: AiUsageLessonRow[]
  byUser?: AiUsageUserRow[]
}

export class AiUsageRepository {
  private readonly db: Database

  constructor(binding: D1Binding) {
    this.db = createDb(binding)
  }

  async recordUsage(input: RecordAiUsageInput): Promise<void> {
    const keySource: AiUsageKeySource = input.keySource === 'instance' ? 'instance' : 'byok'
    const bucketHour = toUtcHourBucket(input.at ?? new Date())
    const courseId = input.courseId ?? ''
    const lessonId = input.lessonId ?? ''
    const conversationCount = input.conversationCount ?? 0
    const estimated = estimateCostMicroUsd(input.provider, input.model, input.usage)
    const now = input.at ?? new Date()

    await this.db
      .insert(aiUsageHourly)
      .values({
        bucketHour,
        userId: input.userId,
        keySource,
        provider: input.provider,
        model: input.model,
        feature: input.feature,
        courseId,
        lessonId,
        requestCount: 1,
        conversationCount,
        promptTokens: input.usage.promptTokens,
        completionTokens: input.usage.completionTokens,
        totalTokens: input.usage.totalTokens,
        estimatedCostMicroUsd: estimated ?? 0,
        pricedRequestCount: estimated !== null ? 1 : 0,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          aiUsageHourly.bucketHour,
          aiUsageHourly.userId,
          aiUsageHourly.keySource,
          aiUsageHourly.provider,
          aiUsageHourly.model,
          aiUsageHourly.feature,
          aiUsageHourly.courseId,
          aiUsageHourly.lessonId,
        ],
        set: {
          requestCount: sql`${aiUsageHourly.requestCount} + excluded.request_count`,
          conversationCount: sql`${aiUsageHourly.conversationCount} + excluded.conversation_count`,
          promptTokens: sql`${aiUsageHourly.promptTokens} + excluded.prompt_tokens`,
          completionTokens: sql`${aiUsageHourly.completionTokens} + excluded.completion_tokens`,
          totalTokens: sql`${aiUsageHourly.totalTokens} + excluded.total_tokens`,
          estimatedCostMicroUsd: sql`${aiUsageHourly.estimatedCostMicroUsd} + excluded.estimated_cost_micro_usd`,
          pricedRequestCount: sql`${aiUsageHourly.pricedRequestCount} + excluded.priced_request_count`,
          updatedAt: now,
        },
      })
  }

  async getReport(filter: AiUsageFilter): Promise<AiUsageReport> {
    const conditions: SQL[] = [
      gte(aiUsageHourly.bucketHour, filter.from),
      lte(aiUsageHourly.bucketHour, filter.to),
    ]
    if (filter.userId) conditions.push(eq(aiUsageHourly.userId, filter.userId))
    if (filter.keySource) conditions.push(eq(aiUsageHourly.keySource, filter.keySource))
    if (filter.provider) conditions.push(eq(aiUsageHourly.provider, filter.provider))
    if (filter.courseId) conditions.push(eq(aiUsageHourly.courseId, filter.courseId))

    const where = and(...conditions)
    const prefixLen = bucketPrefixLength(filter.granularity)
    const bucketExpr = sql<string>`substr(${aiUsageHourly.bucketHour}, 1, ${prefixLen})`

    const requestsSum = sql<number>`coalesce(sum(${aiUsageHourly.requestCount}), 0)`
    const conversationsSum = sql<number>`coalesce(sum(${aiUsageHourly.conversationCount}), 0)`
    const promptSum = sql<number>`coalesce(sum(${aiUsageHourly.promptTokens}), 0)`
    const completionSum = sql<number>`coalesce(sum(${aiUsageHourly.completionTokens}), 0)`
    const totalSum = sql<number>`coalesce(sum(${aiUsageHourly.totalTokens}), 0)`
    const costSum = sql<number>`coalesce(sum(${aiUsageHourly.estimatedCostMicroUsd}), 0)`
    const pricedSum = sql<number>`coalesce(sum(${aiUsageHourly.pricedRequestCount}), 0)`

    const [summaryRows, timeline, byProviderModel, byFeature, byCourse, byLesson, byUser] =
      await Promise.all([
        this.db
          .select({
            requests: requestsSum,
            conversations: conversationsSum,
            promptTokens: promptSum,
            completionTokens: completionSum,
            totalTokens: totalSum,
            estimatedCostMicroUsd: costSum,
            pricedRequests: pricedSum,
          })
          .from(aiUsageHourly)
          .where(where),

        this.db
          .select({
            bucket: bucketExpr,
            requests: requestsSum,
            conversations: conversationsSum,
            promptTokens: promptSum,
            completionTokens: completionSum,
            totalTokens: totalSum,
            estimatedCostMicroUsd: costSum,
          })
          .from(aiUsageHourly)
          .where(where)
          .groupBy(bucketExpr)
          .orderBy(bucketExpr),

        this.db
          .select({
            keySource: aiUsageHourly.keySource,
            provider: aiUsageHourly.provider,
            model: aiUsageHourly.model,
            requests: requestsSum,
            conversations: conversationsSum,
            promptTokens: promptSum,
            completionTokens: completionSum,
            totalTokens: totalSum,
            estimatedCostMicroUsd: costSum,
          })
          .from(aiUsageHourly)
          .where(where)
          .groupBy(aiUsageHourly.keySource, aiUsageHourly.provider, aiUsageHourly.model)
          .orderBy(desc(totalSum), desc(requestsSum)),

        this.db
          .select({
            feature: aiUsageHourly.feature,
            requests: requestsSum,
            totalTokens: totalSum,
            estimatedCostMicroUsd: costSum,
          })
          .from(aiUsageHourly)
          .where(where)
          .groupBy(aiUsageHourly.feature)
          .orderBy(desc(totalSum), desc(requestsSum)),

        this.db
          .select({
            courseId: aiUsageHourly.courseId,
            courseTitle: courses.title,
            requests: requestsSum,
            conversations: conversationsSum,
            totalTokens: totalSum,
            estimatedCostMicroUsd: costSum,
          })
          .from(aiUsageHourly)
          .leftJoin(courses, eq(aiUsageHourly.courseId, courses.id))
          .where(and(where, ne(aiUsageHourly.courseId, '')))
          .groupBy(aiUsageHourly.courseId, courses.title)
          .orderBy(desc(totalSum), desc(requestsSum))
          .limit(25),

        this.db
          .select({
            courseId: aiUsageHourly.courseId,
            courseTitle: sql<string | null>`${courses.title}`.as('course_title'),
            lessonId: aiUsageHourly.lessonId,
            lessonTitle: sql<string | null>`${lessons.title}`.as('lesson_title'),
            requests: requestsSum,
            conversations: conversationsSum,
            totalTokens: totalSum,
            estimatedCostMicroUsd: costSum,
          })
          .from(aiUsageHourly)
          .leftJoin(courses, eq(aiUsageHourly.courseId, courses.id))
          .leftJoin(lessons, eq(aiUsageHourly.lessonId, lessons.id))
          .where(and(where, ne(aiUsageHourly.lessonId, '')))
          .groupBy(aiUsageHourly.courseId, courses.title, aiUsageHourly.lessonId, lessons.title)
          .orderBy(desc(totalSum), desc(requestsSum))
          .limit(25),

        filter.includeUsers
          ? this.db
              .select({
                userId: aiUsageHourly.userId,
                userName: user.name,
                userEmail: user.email,
                requests: requestsSum,
                conversations: conversationsSum,
                totalTokens: totalSum,
                estimatedCostMicroUsd: costSum,
              })
              .from(aiUsageHourly)
              .leftJoin(user, eq(aiUsageHourly.userId, user.id))
              .where(where)
              .groupBy(aiUsageHourly.userId, user.name, user.email)
              .orderBy(desc(totalSum), desc(requestsSum))
              .limit(50)
          : Promise.resolve(undefined),
      ])

    const raw = summaryRows[0]
    const requests = Number(raw?.requests ?? 0)
    const pricedRequests = Number(raw?.pricedRequests ?? 0)

    return {
      granularity: filter.granularity,
      from: filter.from,
      to: filter.to,
      summary: {
        requests,
        conversations: Number(raw?.conversations ?? 0),
        promptTokens: Number(raw?.promptTokens ?? 0),
        completionTokens: Number(raw?.completionTokens ?? 0),
        totalTokens: Number(raw?.totalTokens ?? 0),
        estimatedCostMicroUsd: Number(raw?.estimatedCostMicroUsd ?? 0),
        pricedRequests,
        unpricedRequests: Math.max(0, requests - pricedRequests),
      },
      timeline: timeline.map((row) => ({
        bucket: row.bucket,
        requests: Number(row.requests),
        conversations: Number(row.conversations),
        promptTokens: Number(row.promptTokens),
        completionTokens: Number(row.completionTokens),
        totalTokens: Number(row.totalTokens),
        estimatedCostMicroUsd: Number(row.estimatedCostMicroUsd),
      })),
      byProviderModel: byProviderModel.map((row) => ({
        keySource: row.keySource,
        provider: row.provider,
        model: row.model,
        requests: Number(row.requests),
        conversations: Number(row.conversations),
        promptTokens: Number(row.promptTokens),
        completionTokens: Number(row.completionTokens),
        totalTokens: Number(row.totalTokens),
        estimatedCostMicroUsd: Number(row.estimatedCostMicroUsd),
      })),
      byFeature: byFeature.map((row) => ({
        feature: row.feature,
        requests: Number(row.requests),
        totalTokens: Number(row.totalTokens),
        estimatedCostMicroUsd: Number(row.estimatedCostMicroUsd),
      })),
      byCourse: byCourse.map((row) => ({
        courseId: row.courseId,
        courseTitle: row.courseTitle ?? null,
        requests: Number(row.requests),
        conversations: Number(row.conversations),
        totalTokens: Number(row.totalTokens),
        estimatedCostMicroUsd: Number(row.estimatedCostMicroUsd),
      })),
      byLesson: byLesson.map((row) => ({
        courseId: row.courseId,
        courseTitle: row.courseTitle ?? null,
        lessonId: row.lessonId,
        lessonTitle: row.lessonTitle ?? null,
        requests: Number(row.requests),
        conversations: Number(row.conversations),
        totalTokens: Number(row.totalTokens),
        estimatedCostMicroUsd: Number(row.estimatedCostMicroUsd),
      })),
      ...(byUser
        ? {
            byUser: byUser.map((row) => ({
              userId: row.userId,
              userName: row.userName ?? null,
              userEmail: row.userEmail ?? null,
              requests: Number(row.requests),
              conversations: Number(row.conversations),
              totalTokens: Number(row.totalTokens),
              estimatedCostMicroUsd: Number(row.estimatedCostMicroUsd),
            })),
          }
        : {}),
    }
  }
}
