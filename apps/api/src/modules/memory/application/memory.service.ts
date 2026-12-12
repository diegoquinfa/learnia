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
import { createMemoryRepository } from '../infrastructure/memory.repository'

export type MemoryActor = { id: string; instanceRole: InstanceRole }

const notFound = () => new DomainError(ERROR_CODES.VALIDATION_ERROR, 404, { reason: 'memory_not_found' })
const conflict = (currentRevision: number) =>
  new DomainError(ERROR_CODES.VALIDATION_ERROR, 409, {
    reason: 'revision_conflict',
    currentRevision,
  })
const rejected = (reason: string) =>
  new DomainError(ERROR_CODES.VALIDATION_ERROR, 400, { reason })
const disabled = () =>
  new DomainError(ERROR_CODES.AUTH_FORBIDDEN, 403, { reason: 'memory_disabled' })

function checkRevision(record: MemoryRecord, expectedRevision: number) {
  const check = verifyExpectedRevision(record, expectedRevision)
  if (!check.ok) throw conflict(check.currentRevision)
}

export function createMemoryService(binding: D1Binding) {
  const repo = createMemoryRepository(binding)
  const courseRepo = createCourseRepository(binding)

  async function assertCourseAccess(actor: MemoryActor, courseId: string) {
    const courseRole = await courseRepo.getCourseRole(courseId, actor.id)
    assertCanReadCourse({ actorRole: actor.instanceRole, courseRole })
  }

  async function ownedRecord(actor: MemoryActor, id: string): Promise<MemoryRecord> {
    const record = await repo.findById(actor.id, id)
    if (!record) throw notFound()
    return record
  }

  async function writeRevision(params: {
    record: MemoryRecord
    revision: number
    previousContent: string | null
    previousStatus: MemoryRecord['status'] | null
    action: 'created' | 'updated' | 'undone'
    now: Date
  }) {
    await repo.insertRevision({
      id: crypto.randomUUID(),
      memoryId: params.record.id,
      userId: params.record.userId,
      revision: params.revision,
      previousContent: params.previousContent,
      previousStatus: params.previousStatus,
      action: params.action,
      createdAt: params.now,
    })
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
      }

      const decision = evaluateMemoryCandidate(candidate, settings)
      if (decision.action === 'reject') {
        if (decision.reason === 'memory_disabled') throw disabled()
        throw rejected(decision.reason)
      }
      if (decision.action === 'confirmation_required') throw rejected('confirmation_required')

      if (candidate.sourceEventId) {
        const existing = await repo.findBySourceEvent(actor.id, candidate.sourceEventId)
        if (existing) return { record: existing, created: false }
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
          if (candidate.expectedRevision !== undefined) {
            checkRevision(existing, candidate.expectedRevision)
          }
          if (existing.content === candidate.content) {
            return { record: existing, created: false }
          }
          const revision = existing.revision + 1
          const updated = await repo.update(actor.id, existing.id, {
            content: candidate.content,
            lessonId,
            captureMode: candidate.captureMode,
            sourceEventId: candidate.sourceEventId ?? existing.sourceEventId,
            expiresAt: candidate.expiresAt ?? existing.expiresAt,
            status: 'active',
            revision,
            updatedAt: now,
          })
          if (!updated) throw notFound()
          await writeRevision({
            record: existing,
            revision,
            previousContent: existing.content,
            previousStatus: existing.status,
            action: 'updated',
            now,
          })
          return { record: updated, created: false }
        }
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
      await repo.insert(record)
      await writeRevision({
        record,
        revision: 1,
        previousContent: null,
        previousStatus: null,
        action: 'created',
        now,
      })
      return { record, created: true }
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
      const revision = existing.revision + 1
      const updated = await repo.update(actor.id, id, {
        content: input.content,
        revision,
        updatedAt: now,
      })
      if (!updated) throw notFound()
      await writeRevision({
        record: existing,
        revision,
        previousContent: existing.content,
        previousStatus: existing.status,
        action: 'updated',
        now,
      })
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
      const revisionRow = await repo.findRevision(id, expectedRevision)
      if (!revisionRow) throw conflict(existing.revision)

      if (revisionRow.action === 'created') {
        await repo.deleteById(actor.id, id)
        return { undone: true, record: null }
      }
      if (revisionRow.previousContent === null) throw conflict(existing.revision)
      const revision = existing.revision + 1
      const restored = await repo.update(actor.id, id, {
        content: revisionRow.previousContent,
        status: revisionRow.previousStatus ?? 'active',
        revision,
        updatedAt: now,
      })
      if (!restored) throw notFound()
      await writeRevision({
        record: existing,
        revision,
        previousContent: existing.content,
        previousStatus: existing.status,
        action: 'undone',
        now,
      })
      return { undone: true, record: restored }
    },

    async forget(actor: MemoryActor, id: string): Promise<boolean> {
      await ownedRecord(actor, id)
      return repo.deleteById(actor.id, id)
    },

    async clearCourse(actor: MemoryActor, courseId: string): Promise<number> {
      return repo.clearCourse(actor.id, courseId)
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
      const records = await repo.findForRecall(params.userId, params.courseId)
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
