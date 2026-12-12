import { and, asc, createDb, eq, schema, type D1Binding } from '@learnia/db'
import {
  buildAdaptivePlan,
  isScoredEvidence,
  normalizeConceptKey,
  type AdaptivePlan,
  type PracticeEvidence,
  type ReviewSkip,
} from '@learnia/domain'

export type ReviewSkipRow = typeof schema.reviewSkips.$inferSelect

export function createAdaptRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async listEvidence(userId: string, courseId: string, lessonId?: string) {
      const conditions = [
        eq(schema.practiceEvidence.userId, userId),
        eq(schema.practiceEvidence.courseId, courseId),
      ]
      if (lessonId) conditions.push(eq(schema.practiceEvidence.lessonId, lessonId))
      return db
        .select()
        .from(schema.practiceEvidence)
        .where(and(...conditions))
        .orderBy(asc(schema.practiceEvidence.createdAt), asc(schema.practiceEvidence.id))
    },

    async listSkips(userId: string, courseId: string) {
      return db
        .select()
        .from(schema.reviewSkips)
        .where(
          and(eq(schema.reviewSkips.userId, userId), eq(schema.reviewSkips.courseId, courseId)),
        )
        .orderBy(asc(schema.reviewSkips.concept), asc(schema.reviewSkips.skippedUntil))
    },

    async getLessonTitle(courseId: string, lessonId: string): Promise<string | null> {
      const [row] = await db
        .select({ title: schema.lessons.title })
        .from(schema.lessons)
        .innerJoin(schema.modules, eq(schema.lessons.moduleId, schema.modules.id))
        .where(and(eq(schema.lessons.id, lessonId), eq(schema.modules.courseId, courseId)))
        .limit(1)
      return row?.title ?? null
    },

    async upsertSkip(params: {
      id: string
      userId: string
      courseId: string
      lessonId: string | null
      concept: string
      skippedUntil: Date
      now: Date
    }) {
      const cleaned = params.concept.trim().replace(/\s+/g, ' ')
      const targetKey = normalizeConceptKey(cleaned)
      const existingRows = await db
        .select({ id: schema.reviewSkips.id, concept: schema.reviewSkips.concept })
        .from(schema.reviewSkips)
        .where(
          and(
            eq(schema.reviewSkips.userId, params.userId),
            eq(schema.reviewSkips.courseId, params.courseId),
          ),
        )
      const match = existingRows.find((row) => normalizeConceptKey(row.concept) === targetKey)
      if (match) {
        await db
          .update(schema.reviewSkips)
          .set({
            lessonId: params.lessonId,
            skippedUntil: params.skippedUntil,
            updatedAt: params.now,
          })
          .where(eq(schema.reviewSkips.id, match.id))
        return
      }
      await db
        .insert(schema.reviewSkips)
        .values({
          id: params.id,
          userId: params.userId,
          courseId: params.courseId,
          lessonId: params.lessonId,
          concept: cleaned,
          skippedUntil: params.skippedUntil,
          createdAt: params.now,
          updatedAt: params.now,
        })
        .onConflictDoUpdate({
          target: [
            schema.reviewSkips.userId,
            schema.reviewSkips.courseId,
            schema.reviewSkips.concept,
          ],
          set: {
            lessonId: params.lessonId,
            skippedUntil: params.skippedUntil,
            updatedAt: params.now,
          },
        })
    },

    async deleteSkip(userId: string, courseId: string, concept: string): Promise<boolean> {
      const targetKey = normalizeConceptKey(concept)
      const existingRows = await db
        .select({ id: schema.reviewSkips.id, concept: schema.reviewSkips.concept })
        .from(schema.reviewSkips)
        .where(
          and(eq(schema.reviewSkips.userId, userId), eq(schema.reviewSkips.courseId, courseId)),
        )
      const matches = existingRows.filter((row) => normalizeConceptKey(row.concept) === targetKey)
      if (matches.length === 0) return false
      for (const match of matches) {
        await db.delete(schema.reviewSkips).where(eq(schema.reviewSkips.id, match.id))
      }
      return true
    },
  }
}

function toDomainEvidence(row: typeof schema.practiceEvidence.$inferSelect): PracticeEvidence {
  return {
    id: row.id,
    userId: row.userId,
    courseId: row.courseId,
    lessonId: row.lessonId,
    concept: row.concept,
    sourceEventId: row.sourceEventId,
    activityMode: row.activityMode,
    exerciseType: row.exerciseType,
    outcome: row.outcome,
    hintUsed: row.hintUsed,
    scored: row.scored,
    createdAt: row.createdAt.getTime(),
  }
}

function toDomainSkip(row: ReviewSkipRow): ReviewSkip {
  return {
    id: row.id,
    userId: row.userId,
    courseId: row.courseId,
    lessonId: row.lessonId,
    concept: row.concept,
    skippedUntil: row.skippedUntil.getTime(),
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}

/**
 * Builds the learner's adaptive plan from persisted evidence and skips.
 * With a lessonId the lesson title is a fallback candidate so empty or
 * unverified-only evidence yields a diagnostic instead of a silent pass.
 */
export async function loadAdaptivePlan(
  binding: D1Binding,
  params: {
    userId: string
    courseId: string
    lessonId?: string
    lessonTitle?: string
    now?: number
  },
): Promise<AdaptivePlan> {
  const repo = createAdaptRepository(binding)
  const [evidenceRows, skipRows] = await Promise.all([
    repo.listEvidence(params.userId, params.courseId, params.lessonId),
    repo.listSkips(params.userId, params.courseId),
  ])
  const evidence = evidenceRows.map(toDomainEvidence)
  const hasScored = evidence.some(isScoredEvidence)
  const candidateConcepts: string[] = []
  if (params.lessonId && !hasScored) {
    const title = params.lessonTitle ?? (await repo.getLessonTitle(params.courseId, params.lessonId))
    if (title) candidateConcepts.push(title)
  }
  for (const item of evidence) {
    if (!candidateConcepts.includes(item.concept)) candidateConcepts.push(item.concept)
  }
  const allSkips = skipRows.map(toDomainSkip)
  const candidateKeys = new Set(candidateConcepts.map(normalizeConceptKey))
  const scopedSkips = params.lessonId
    ? allSkips.filter(
        (skip) =>
          skip.lessonId === params.lessonId ||
          skip.lessonId === null ||
          candidateKeys.has(normalizeConceptKey(skip.concept)),
      )
    : allSkips
  return buildAdaptivePlan({
    evidence,
    skips: scopedSkips,
    candidateConcepts,
    now: params.now ?? Date.now(),
  })
}
