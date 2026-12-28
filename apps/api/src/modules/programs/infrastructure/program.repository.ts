import { and, asc, createDb, desc, eq, inArray, or, schema, type D1Binding } from '@learnia/db'

const courseColumns = {
  id: schema.courses.id,
  title: schema.courses.title,
  description: schema.courses.description,
  coverColor: schema.courses.coverColor,
  position: schema.courses.position,
}

export function createProgramRepository(binding: D1Binding) {
  const db = createDb(binding)

  return {
    async create(params: { title: string; description: string; userId: string; now: Date }) {
      const program = {
        id: crypto.randomUUID(),
        title: params.title,
        description: params.description,
        createdByUserId: params.userId,
        createdAt: params.now,
        updatedAt: params.now,
      }
      await db.insert(schema.programs).values(program)
      return program
    },

    async findById(programId: string) {
      const [program] = await db
        .select()
        .from(schema.programs)
        .where(eq(schema.programs.id, programId))
        .limit(1)
      return program ?? null
    },

    async listAll() {
      return db.select().from(schema.programs).orderBy(desc(schema.programs.updatedAt))
    },

    /** Programs the user created, joined, or has at least one course in. */
    async listForUser(userId: string) {
      return db
        .select()
        .from(schema.programs)
        .where(
          or(
            eq(schema.programs.createdByUserId, userId),
            inArray(
              schema.programs.id,
              db
                .select({ id: schema.programMembers.programId })
                .from(schema.programMembers)
                .where(eq(schema.programMembers.userId, userId)),
            ),
            inArray(
              schema.programs.id,
              db
                .select({ id: schema.courses.programId })
                .from(schema.courses)
                .innerJoin(schema.courseAccess, eq(schema.courseAccess.courseId, schema.courses.id))
                .where(eq(schema.courseAccess.userId, userId)),
            ),
          ),
        )
        .orderBy(desc(schema.programs.updatedAt))
    },

    async update(programId: string, patch: { title?: string; description?: string }, now: Date) {
      const [updated] = await db
        .update(schema.programs)
        .set({ ...patch, updatedAt: now })
        .where(eq(schema.programs.id, programId))
        .returning()
      return updated ?? null
    },

    async delete(programId: string): Promise<void> {
      await db.delete(schema.programs).where(eq(schema.programs.id, programId))
    },

    async listCourses(programId: string) {
      return db
        .select(courseColumns)
        .from(schema.courses)
        .where(eq(schema.courses.programId, programId))
        .orderBy(asc(schema.courses.position))
    },

    async listAccessibleCourses(programId: string, userId: string) {
      return db
        .select(courseColumns)
        .from(schema.courses)
        .innerJoin(schema.courseAccess, eq(schema.courseAccess.courseId, schema.courses.id))
        .where(and(eq(schema.courses.programId, programId), eq(schema.courseAccess.userId, userId)))
        .orderBy(asc(schema.courses.position))
    },

    /** Replaces the ordered course list; omitted courses become standalone. */
    async setCourses(programId: string, courseIds: string[]): Promise<void> {
      await db.batch([
        db
          .update(schema.courses)
          .set({ programId: null, position: 0 })
          .where(eq(schema.courses.programId, programId)),
        ...courseIds.map((courseId, position) =>
          db
            .update(schema.courses)
            .set({ programId, position })
            .where(eq(schema.courses.id, courseId)),
        ),
      ])
    },

    /** Courses that exist among `courseIds`, with the user's direct role in each. */
    async findCoursesWithDirectRole(courseIds: string[], userId: string) {
      if (courseIds.length === 0) return []
      return db
        .select({ id: schema.courses.id, role: schema.courseMembers.role })
        .from(schema.courses)
        .leftJoin(
          schema.courseMembers,
          and(
            eq(schema.courseMembers.courseId, schema.courses.id),
            eq(schema.courseMembers.userId, userId),
          ),
        )
        .where(inArray(schema.courses.id, courseIds))
    },

    /** AI drafts waiting for review in the courses of a program. */
    async countReadyDrafts(programId: string): Promise<number> {
      return db.$count(
        schema.lessonDrafts,
        and(
          eq(schema.lessonDrafts.status, 'ready'),
          inArray(
            schema.lessonDrafts.lessonId,
            db
              .select({ id: schema.lessons.id })
              .from(schema.lessons)
              .innerJoin(schema.modules, eq(schema.lessons.moduleId, schema.modules.id))
              .innerJoin(schema.courses, eq(schema.modules.courseId, schema.courses.id))
              .where(eq(schema.courses.programId, programId)),
          ),
        ),
      )
    },

    async isMember(programId: string, userId: string): Promise<boolean> {
      const [row] = await db
        .select({ userId: schema.programMembers.userId })
        .from(schema.programMembers)
        .where(
          and(
            eq(schema.programMembers.programId, programId),
            eq(schema.programMembers.userId, userId),
          ),
        )
        .limit(1)
      return Boolean(row)
    },

    async listMembers(programId: string) {
      return db
        .select({
          userId: schema.programMembers.userId,
          name: schema.user.name,
          email: schema.user.email,
          joinedAt: schema.programMembers.joinedAt,
        })
        .from(schema.programMembers)
        .innerJoin(schema.user, eq(schema.programMembers.userId, schema.user.id))
        .where(eq(schema.programMembers.programId, programId))
        .orderBy(asc(schema.programMembers.joinedAt))
    },

    async addMember(programId: string, userId: string, now: Date): Promise<void> {
      await db
        .insert(schema.programMembers)
        .values({ programId, userId, joinedAt: now })
        .onConflictDoNothing()
    },

    async removeMember(programId: string, userId: string): Promise<boolean> {
      const deleted = await db
        .delete(schema.programMembers)
        .where(
          and(
            eq(schema.programMembers.programId, programId),
            eq(schema.programMembers.userId, userId),
          ),
        )
        .returning({ userId: schema.programMembers.userId })
      return deleted.length > 0
    },
  }
}

export type ProgramRepository = ReturnType<typeof createProgramRepository>
