import { and, asc, createDb, desc, eq, schema, type D1Binding } from '@learnia/db'

export type TutorThreadRow = typeof schema.tutorThreads.$inferSelect
export type TutorThreadMessageRow = typeof schema.tutorThreadMessages.$inferSelect

export type NewTutorThreadMessage = {
  role: 'user' | 'assistant' | 'system'
  content: string
  style?: string | null
  activityMode?: 'chat' | 'practice' | 'assess' | 'review' | null
  metadataJson?: string | null
}

export function createTutorThreadRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async getActiveThread(
      userId: string,
      courseId: string,
      lessonId: string,
    ): Promise<TutorThreadRow | null> {
      const [row] = await db
        .select()
        .from(schema.tutorThreads)
        .where(
          and(
            eq(schema.tutorThreads.userId, userId),
            eq(schema.tutorThreads.courseId, courseId),
            eq(schema.tutorThreads.lessonId, lessonId),
            eq(schema.tutorThreads.status, 'active'),
          ),
        )
        .orderBy(desc(schema.tutorThreads.createdAt))
        .limit(1)
      return row ?? null
    },

    async listMessages(threadId: string): Promise<TutorThreadMessageRow[]> {
      return db
        .select()
        .from(schema.tutorThreadMessages)
        .where(eq(schema.tutorThreadMessages.threadId, threadId))
        .orderBy(asc(schema.tutorThreadMessages.position))
    },

    async createThread(params: {
      userId: string
      courseId: string
      lessonId: string
      title: string
      now: Date
    }): Promise<TutorThreadRow> {
      const thread = {
        id: crypto.randomUUID(),
        userId: params.userId,
        courseId: params.courseId,
        lessonId: params.lessonId,
        title: params.title,
        summary: null,
        status: 'active' as const,
        createdAt: params.now,
        updatedAt: params.now,
      }
      await db.insert(schema.tutorThreads).values(thread)
      return thread
    },

    async appendMessages(
      thread: TutorThreadRow,
      userId: string,
      messages: NewTutorThreadMessage[],
      now: Date,
    ): Promise<TutorThreadMessageRow[]> {
      const existing = await this.listMessages(thread.id)
      let position = existing.length
      const rows: TutorThreadMessageRow[] = []
      for (const message of messages) {
        const row = {
          id: crypto.randomUUID(),
          threadId: thread.id,
          userId,
          role: message.role,
          content: message.content,
          style: message.style ?? null,
          activityMode: message.activityMode ?? null,
          metadataJson: message.metadataJson ?? null,
          position,
          createdAt: now,
        }
        position += 1
        rows.push(row)
      }
      if (rows.length > 0) {
        await db.insert(schema.tutorThreadMessages).values(rows)
        await db
          .update(schema.tutorThreads)
          .set({ updatedAt: now })
          .where(eq(schema.tutorThreads.id, thread.id))
      }
      return rows
    },

    async archiveThread(threadId: string, now: Date): Promise<TutorThreadRow | null> {
      const [row] = await db
        .update(schema.tutorThreads)
        .set({ status: 'archived', updatedAt: now })
        .where(eq(schema.tutorThreads.id, threadId))
        .returning()
      return row ?? null
    },
  }
}

export type TutorThreadRepository = ReturnType<typeof createTutorThreadRepository>
