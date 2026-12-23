import { and, asc, createDb, eq, schema, type D1Binding } from '@learnia/db'

export type PracticeEvidenceRow = typeof schema.practiceEvidence.$inferSelect
export type FlashcardRow = typeof schema.flashcards.$inferSelect

const isUniqueViolation = (error: unknown) =>
  error instanceof Error && /unique/i.test(error.message)

export function createPracticeRepository(binding: D1Binding) {
  const db = createDb(binding)

  const findEvidenceBySourceEvent = async (userId: string, sourceEventId: string) => {
    const [row] = await db
      .select()
      .from(schema.practiceEvidence)
      .where(
        and(
          eq(schema.practiceEvidence.userId, userId),
          eq(schema.practiceEvidence.sourceEventId, sourceEventId),
        ),
      )
      .limit(1)
    return row ?? null
  }

  const findFlashcardBySourceEvent = async (userId: string, sourceEventId: string) => {
    const [row] = await db
      .select()
      .from(schema.flashcards)
      .where(
        and(
          eq(schema.flashcards.userId, userId),
          eq(schema.flashcards.sourceEventId, sourceEventId),
        ),
      )
      .limit(1)
    return row ?? null
  }

  return {
    findEvidenceBySourceEvent,

    async insertEvidence(
      values: typeof schema.practiceEvidence.$inferInsert,
    ): Promise<{ row: PracticeEvidenceRow; deduplicated: boolean }> {
      const existing = await findEvidenceBySourceEvent(values.userId, values.sourceEventId)
      if (existing) return { row: existing, deduplicated: true }
      try {
        await db.insert(schema.practiceEvidence).values(values)
      } catch (error) {
        if (!isUniqueViolation(error)) throw error
        const raced = await findEvidenceBySourceEvent(values.userId, values.sourceEventId)
        if (raced) return { row: raced, deduplicated: true }
        throw error
      }
      const row = await findEvidenceBySourceEvent(values.userId, values.sourceEventId)
      return { row: row ?? (values as PracticeEvidenceRow), deduplicated: false }
    },

    async listEvidenceForLesson(userId: string, courseId: string, lessonId: string) {
      return db
        .select()
        .from(schema.practiceEvidence)
        .where(
          and(
            eq(schema.practiceEvidence.userId, userId),
            eq(schema.practiceEvidence.courseId, courseId),
            eq(schema.practiceEvidence.lessonId, lessonId),
          ),
        )
        .orderBy(asc(schema.practiceEvidence.createdAt), asc(schema.practiceEvidence.id))
    },

    findFlashcardBySourceEvent,

    async insertFlashcard(
      values: typeof schema.flashcards.$inferInsert,
    ): Promise<{ row: FlashcardRow; deduplicated: boolean }> {
      const existing = await findFlashcardBySourceEvent(values.userId, values.sourceEventId)
      if (existing) return { row: existing, deduplicated: true }
      try {
        await db.insert(schema.flashcards).values(values)
      } catch (error) {
        if (!isUniqueViolation(error)) throw error
        const raced = await findFlashcardBySourceEvent(values.userId, values.sourceEventId)
        if (raced) return { row: raced, deduplicated: true }
        throw error
      }
      const row = await findFlashcardBySourceEvent(values.userId, values.sourceEventId)
      return { row: row ?? (values as FlashcardRow), deduplicated: false }
    },

    async listFlashcardsForLesson(userId: string, courseId: string, lessonId: string) {
      return db
        .select()
        .from(schema.flashcards)
        .where(
          and(
            eq(schema.flashcards.userId, userId),
            eq(schema.flashcards.courseId, courseId),
            eq(schema.flashcards.lessonId, lessonId),
          ),
        )
        .orderBy(asc(schema.flashcards.createdAt), asc(schema.flashcards.id))
    },

    async deleteFlashcard(params: {
      cardId: string
      userId: string
      courseId: string
      lessonId: string
    }): Promise<boolean> {
      const [existing] = await db
        .select({ id: schema.flashcards.id })
        .from(schema.flashcards)
        .where(
          and(
            eq(schema.flashcards.id, params.cardId),
            eq(schema.flashcards.userId, params.userId),
            eq(schema.flashcards.courseId, params.courseId),
            eq(schema.flashcards.lessonId, params.lessonId),
          ),
        )
        .limit(1)
      if (!existing) return false
      await db.delete(schema.flashcards).where(eq(schema.flashcards.id, params.cardId))
      return true
    },
  }
}
