import type { D1Binding } from '@learnia/db'
import {
  DomainError,
  ERROR_CODES,
  evaluateMemoryCandidate,
  rememberCandidateSchema,
  selectRecallMemories,
  verifyExpectedRevision,
  type InstanceRole,
  type MemoryRecord,
  type MemorySettings,
  type RecallResult,
  type RememberCandidate,
} from '@learnia/domain'
import { assertCanReadCourse } from '../../courses/domain/course.policy'
import { createCourseRepository } from '../../courses/infrastructure/course.repository'
import { createLearningRepository } from '../../learning/infrastructure/learning.repository'
import { createMemoryRepository } from '../infrastructure/memory.repository'
import { createTutorThreadRepository } from '../infrastructure/tutor-thread.repository'

export type MemoryActor = { id: string; instanceRole: InstanceRole }

const notFound = () =>
  new DomainError(ERROR_CODES.VALIDATION_ERROR, 404, { reason: 'memory_not_found' })
const conflict = (currentRevision: number) =>
  new DomainError(ERROR_CODES.VALIDATION_ERROR, 409, {
    reason: 'revision_conflict',
    currentRevision,
  })
const rejected = (reason: string) => new DomainError(ERROR_CODES.VALIDATION_ERROR, 400, { reason })
const disabled = () =>
  new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403, { reason: 'memory_disabled' })
const automaticOff = () =>
  new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403, { reason: 'automatic_capture_disabled' })

function checkRevision(record: MemoryRecord, expectedRevision: number) {
  const check = verifyExpectedRevision(record, expectedRevision)
  if (!check.ok) throw conflict(check.currentRevision)
}

/** Recall ranks at most this many notes, so every stored one stays reachable. */
const NOTE_LIMIT = 50

export function createMemoryService(binding: D1Binding) {
  const repo = createMemoryRepository(binding)
  const courseRepo = createCourseRepository(binding)
  const threadRepo = createTutorThreadRepository(binding)
  const learningRepo = createLearningRepository(binding)

  async function assertCourseAccess(actor: MemoryActor, courseId: string) {
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
  }

  async function ownedRecord(actor: MemoryActor, id: string): Promise<MemoryRecord> {
    const record = await repo.findById(actor.id, id)
    if (!record) throw notFound()
    return record
  }

  /** Error for a write that lost its compare-and-set: the record moved on or is gone. */
  async function staleError(actor: MemoryActor, id: string) {
    const current = await repo.findById(actor.id, id)
    return current ? conflict(current.revision) : notFound()
  }

  return {
    async getSettings(actor: MemoryActor): Promise<MemorySettings> {
      return repo.getSettings(actor.id)
    },

    async updateSettings(
      actor: MemoryActor,
      patch: Partial<
        Pick<MemorySettings, 'memoryEnabled' | 'automaticCaptureEnabled' | 'recallEnabled'>
      >,
    ): Promise<MemorySettings> {
      return repo.upsertSettings(actor.id, patch, new Date())
    },

    async list(
      actor: MemoryActor,
      filter: { scope?: 'learner' | 'course'; courseId?: string },
    ): Promise<MemoryRecord[]> {
      if (filter.scope === 'course' && !filter.courseId) throw rejected('course_id_required')
      if (filter.scope === 'course' && filter.courseId) {
        await assertCourseAccess(actor, filter.courseId)
      }
      return repo.listByOwner(actor.id, filter)
    },

    async remember(
      actor: MemoryActor,
      input: Omit<RememberCandidate, 'userId'>,
    ): Promise<{ record: MemoryRecord; created: boolean }> {
      const now = new Date()
      const settings = await repo.getSettings(actor.id)
      // Owner is always the authenticated actor; body-supplied userId is never trusted.
      const parsed = rememberCandidateSchema.safeParse({ ...input, userId: actor.id })
      if (!parsed.success) throw rejected('invalid_memory')
      const candidate = parsed.data

      if (candidate.scope === 'course') {
        if (!candidate.courseId) throw rejected('course_id_required')
        await assertCourseAccess(actor, candidate.courseId)
        if (
          candidate.lessonId &&
          !(await learningRepo.lessonBelongsToCourse(candidate.courseId, candidate.lessonId))
        ) {
          throw new DomainError(ERROR_CODES.LESSON_NOT_FOUND, 404)
        }
      }

      const decision = evaluateMemoryCandidate(candidate, settings)
      if (decision.action === 'reject') {
        if (decision.reason === 'memory_disabled') throw disabled()
        throw rejected(decision.reason)
      }
      if (decision.action === 'confirmation_required') throw rejected('confirmation_required')
      if (candidate.captureMode === 'automatic' && !settings.automaticCaptureEnabled) {
        throw automaticOff()
      }

      const replay = async () =>
        candidate.sourceEventId ? repo.findBySourceEvent(actor.id, candidate.sourceEventId) : null
      const replayed = await replay()
      if (replayed) return { record: replayed, created: false }
      // An event can win in another request between lookup and batch commit.
      const recoverReplay = async (error: unknown) => {
        const winner = await replay()
        if (!winner) throw error
        return winner
      }

      const courseId = candidate.scope === 'course' ? (candidate.courseId ?? null) : null
      const lessonId = candidate.scope === 'course' ? (candidate.lessonId ?? null) : null

      if (candidate.kind === 'preference') {
        const existing = await repo.findActivePreference(
          actor.id,
          candidate.scope,
          courseId,
          candidate.topicKey,
        )
        if (existing) {
          const expired = existing.expiresAt !== null && existing.expiresAt <= now
          if (candidate.expectedRevision !== undefined) {
            checkRevision(existing, candidate.expectedRevision)
          }
          if (existing.content === candidate.content && !expired) {
            if (
              candidate.sourceEventId &&
              !(await repo.acknowledge(existing, candidate.sourceEventId))
            ) {
              const winner = await replay()
              if (winner) return { record: winner, created: false }
              throw await staleError(actor, existing.id)
            }
            return { record: existing, created: false }
          }
          const updated = await repo
            .writeRevision({
              userId: actor.id,
              id: existing.id,
              expectedRevision: existing.revision,
              patch: {
                content: candidate.content,
                lessonId,
                captureMode: candidate.captureMode,
                expiresAt: candidate.expiresAt ?? (expired ? null : existing.expiresAt),
                status: 'active',
              },
              action: 'updated',
              sourceEventId: candidate.sourceEventId ?? null,
              now,
            })
            .catch(recoverReplay)
          if (updated) return { record: updated, created: false }
          const raced = await replay()
          if (raced) return { record: raced, created: false }
          throw await staleError(actor, existing.id)
        }
      }

      if (candidate.kind !== 'preference') {
        const notes = (await repo.listByOwner(actor.id, {})).filter(
          (note) => note.kind !== 'preference' && !(note.expiresAt && note.expiresAt <= now),
        )
        const same = notes.find(
          (note) =>
            note.scope === candidate.scope &&
            note.courseId === courseId &&
            note.topicKey === candidate.topicKey &&
            note.content === candidate.content,
        )
        if (same) return { record: same, created: false }
        // ponytail: checked before the insert, so parallel adds can overshoot by a few.
        if (notes.length >= NOTE_LIMIT) throw rejected('note_limit')
      }

      const record: MemoryRecord = {
        id: crypto.randomUUID(),
        userId: actor.id,
        scope: candidate.scope,
        courseId,
        lessonId,
        kind: candidate.kind,
        topicKey: candidate.topicKey,
        content: candidate.content,
        captureMode: candidate.captureMode,
        status: 'active',
        sourceEventId: candidate.sourceEventId ?? null,
        revision: 1,
        expiresAt: candidate.expiresAt ?? null,
        createdAt: now,
        updatedAt: now,
      }
      const created = await repo.create(record).catch(recoverReplay)
      if (created === true) return { record, created: true }
      if (created) return { record: created, created: false }
      // A unique rule kept the row out: the same event or an active preference landed first.
      const raced = await replay()
      if (raced) return { record: raced, created: false }
      const rival = await repo.findActivePreference(
        actor.id,
        record.scope,
        courseId,
        record.topicKey,
      )
      throw conflict(rival?.revision ?? record.revision)
    },

    async edit(
      actor: MemoryActor,
      id: string,
      input: { content: string; expectedRevision: number },
    ): Promise<MemoryRecord> {
      const now = new Date()
      const existing = await ownedRecord(actor, id)
      checkRevision(existing, input.expectedRevision)
      const decision = evaluateMemoryCandidate(
        {
          userId: actor.id,
          scope: existing.scope,
          courseId: existing.courseId,
          lessonId: existing.lessonId,
          kind: existing.kind,
          topicKey: existing.topicKey,
          content: input.content,
          captureMode: existing.captureMode,
          sourceEventId: existing.sourceEventId,
          expiresAt: existing.expiresAt,
        },
        { ...DEFAULT_ENABLED_FOR_EDIT, userId: actor.id },
      )
      if (decision.action === 'reject') throw rejected(decision.reason)
      const updated = await repo.writeRevision({
        userId: actor.id,
        id,
        expectedRevision: existing.revision,
        patch: { content: input.content },
        action: 'updated',
        sourceEventId: null,
        now,
      })
      if (!updated) throw await staleError(actor, id)
      return updated
    },

    async undo(
      actor: MemoryActor,
      id: string,
      expectedRevision: number,
    ): Promise<{ undone: true; record: MemoryRecord | null }> {
      const now = new Date()
      const existing = await ownedRecord(actor, id)
      checkRevision(existing, expectedRevision)
      if (existing.status === 'superseded') throw conflict(existing.revision)
      const revisionRow = await repo.findRevision(id, expectedRevision)
      if (!revisionRow) throw conflict(existing.revision)

      if (revisionRow.action === 'created') {
        if (!(await repo.deleteAtRevision(actor.id, id, expectedRevision))) {
          throw await staleError(actor, id)
        }
        return { undone: true, record: null }
      }
      if (revisionRow.previousContent === null) throw conflict(existing.revision)
      const restored = await repo.writeRevision({
        userId: actor.id,
        id,
        expectedRevision,
        patch: {
          content: revisionRow.previousContent,
          status: revisionRow.previousStatus ?? 'active',
        },
        action: 'undone',
        sourceEventId: null,
        now,
      })
      if (!restored) throw await staleError(actor, id)
      return { undone: true, record: restored }
    },

    async forget(actor: MemoryActor, id: string): Promise<boolean> {
      await ownedRecord(actor, id)
      const deleted = await repo.deleteById(actor.id, id)
      await threadRepo.clearSummaries(actor.id)
      return deleted
    },

    async clearCourse(actor: MemoryActor, courseId: string): Promise<number> {
      await assertCourseAccess(actor, courseId)
      const cleared = await repo.clearCourse(actor.id, courseId)
      await threadRepo.clearSummaries(actor.id)
      return cleared
    },

    async recall(params: {
      userId: string
      courseId?: string
      lessonId?: string
      question?: string
      heading?: string
    }): Promise<RecallResult> {
      const settings = await repo.getSettings(params.userId)
      const empty: RecallResult = { preferences: [], observations: [], snippets: [] }
      if (!settings.memoryEnabled || !settings.recallEnabled) return empty
      const records = await repo.findForRecall({
        userId: params.userId,
        courseId: params.courseId,
        lessonId: params.lessonId,
        now: new Date(),
      })
      const query = [params.question, params.heading].filter(Boolean).join(' ')
      return selectRecallMemories(records, {
        userId: params.userId,
        courseId: params.courseId,
        lessonId: params.lessonId,
        settings,
        query,
        maxSnippets: 3,
        maxChars: 600,
      })
    },
  }
}

export type MemoryService = ReturnType<typeof createMemoryService>

const DEFAULT_ENABLED_FOR_EDIT: MemorySettings = {
  userId: '',
  memoryEnabled: true,
  automaticCaptureEnabled: true,
  recallEnabled: true,
  updatedAt: new Date(0),
}
