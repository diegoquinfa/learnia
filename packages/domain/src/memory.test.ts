import { describe, expect, it } from 'vitest'
import {
  evaluateMemoryCandidate,
  memoryRecordSchema,
  memorySettingsSchema,
  rememberCandidateSchema,
  resolveEffectivePreferences,
  selectRecallMemories,
  verifyExpectedRevision,
  type MemoryRecord,
  type MemorySettings,
  type RememberCandidate,
} from './index'

const now = new Date('2026-12-12T10:00:00.000Z')
const enabled: MemorySettings = memorySettingsSchema.parse({
  userId: 'user-1',
  memoryEnabled: true,
  automaticCaptureEnabled: true,
  recallEnabled: true,
  updatedAt: now,
})

function record(overrides: Partial<MemoryRecord> = {}): MemoryRecord {
  return memoryRecordSchema.parse({
    id: 'mem-1',
    userId: 'user-1',
    scope: 'learner',
    courseId: null,
    lessonId: null,
    kind: 'preference',
    topicKey: 'learning/method',
    content: 'Prefers exercises first',
    captureMode: 'manual',
    status: 'active',
    sourceEventId: null,
    revision: 1,
    expiresAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  })
}

function candidate(overrides: Partial<RememberCandidate> = {}): RememberCandidate {
  return rememberCandidateSchema.parse({
    userId: 'user-1',
    scope: 'learner',
    courseId: null,
    lessonId: null,
    kind: 'preference',
    topicKey: 'learning/method',
    content: 'Prefers exercises first in all my courses',
    captureMode: 'manual',
    sourceEventId: 'evt-1',
    expiresAt: null,
    ...overrides,
  })
}

const ctx = { userId: 'user-1', courseId: 'course-a', now, settings: enabled }

describe('memory schemas', () => {
  it('enforces scope and content invariants', () => {
    expect(() => record({ courseId: 'course-a' })).toThrow()
    expect(() => record({ scope: 'course' })).toThrow()
    expect(() => record({ lessonId: 'lesson-1' })).toThrow()
    expect(() => record({ topicKey: 'Learning Method!' })).toThrow()
    expect(() => record({ content: 'x'.repeat(401) })).toThrow()
    expect(record({ scope: 'course', courseId: 'course-a', lessonId: 'lesson-1' })).toMatchObject({
      scope: 'course',
      courseId: 'course-a',
    })
  })
})

describe('evaluateMemoryCandidate', () => {
  it('rejects secrets and sensitive details', () => {
    for (const content of [
      'My api key is sk-1234567890abcdef',
      'My password is hunter2 for this site',
      'My SSN is 123-45-6789',
      'I was diagnosed with depression last year',
    ]) {
      expect(evaluateMemoryCandidate(candidate({ content }), enabled)).toMatchObject({
        action: 'reject',
        reason: 'sensitive',
      })
    }
  })

  it('rejects greetings and one-offs, requires confirmation to widen scope, and honors pause', () => {
    expect(evaluateMemoryCandidate(candidate({ content: 'Hello!' }), enabled)).toMatchObject({
      action: 'reject',
      reason: 'trivial',
    })
    expect(
      evaluateMemoryCandidate(candidate({ captureMode: 'automatic' }), enabled, {
        promotesCourseMemory: true,
      }),
    ).toMatchObject({ action: 'confirmation_required', reason: 'scope_promotion' })
    expect(
      evaluateMemoryCandidate(candidate(), { ...enabled, memoryEnabled: false }),
    ).toMatchObject({ action: 'reject', reason: 'memory_disabled' })
    expect(evaluateMemoryCandidate(candidate(), enabled)).toMatchObject({ action: 'save' })
  })

  it('rejects EN/ES sensitive details without flagging ordinary words (L3)', () => {
    for (const content of [
      'Tengo un diagnóstico de diabetes',
      'I am diabetic',
      'Soy diabético',
      'Me diagnosticaron depresión el año pasado',
      'Padezco de asma',
      'I have epilepsy',
      'Mi contraseña es gato123',
      'Mi clave de acceso es 9988',
      'Mi número de seguro social es 123456789',
      'My card is 4111 1111 1111 1111',
      'token ghp_abcdefghijklmnop1234',
    ]) {
      expect(evaluateMemoryCandidate(candidate({ content }), enabled), content).toMatchObject({
        action: 'reject',
        reason: 'sensitive',
      })
    }
    for (const content of [
      'Prefiero ejemplos de skateboarding',
      'Repasa los conceptos clave antes del examen',
      'Skips secretly long explanations? No: prefers short ones',
    ]) {
      expect(evaluateMemoryCandidate(candidate({ content }), enabled), content).toMatchObject({
        action: 'save',
      })
    }
  })

  it('rejects EN/ES greetings and filler after normalization (L3)', () => {
    for (const content of [
      'hola',
      'Gracias',
      '¡Muchas gracias!',
      'ok, thanks',
      "That's all.",
      'Buenos días',
      '👍',
    ]) {
      expect(evaluateMemoryCandidate(candidate({ content }), enabled), content).toMatchObject({
        action: 'reject',
        reason: 'trivial',
      })
    }
    expect(
      evaluateMemoryCandidate(candidate({ content: 'No me gustan los vídeos' }), enabled),
    ).toMatchObject({
      action: 'save',
    })
  })
})

describe('first memory-specific proof', () => {
  it('capture, replay, override, undo, isolation, pause, and caps end to end', () => {
    const store: MemoryRecord[] = []
    let nextId = 0
    const remember = (input: RememberCandidate) => {
      const existing = input.sourceEventId
        ? store.find((m) => m.userId === input.userId && m.sourceEventId === input.sourceEventId)
        : undefined
      if (existing) return { action: 'unchanged' as const, record: existing }
      const decision = evaluateMemoryCandidate(input, enabled)
      if (decision.action !== 'save') return decision
      nextId += 1
      const saved = record({
        id: `mem-${nextId}`,
        userId: input.userId,
        scope: input.scope,
        courseId: input.courseId ?? null,
        lessonId: input.lessonId ?? null,
        kind: input.kind,
        topicKey: input.topicKey,
        content: input.content,
        captureMode: input.captureMode,
        sourceEventId: input.sourceEventId ?? null,
        expiresAt: input.expiresAt ?? null,
      })
      store.push(saved)
      return { action: 'saved' as const, record: saved }
    }

    const first = remember(
      candidate({
        content: 'I prefer exercises first in all my courses',
        sourceEventId: 'turn-1',
      }),
    )
    expect(first).toMatchObject({ action: 'saved' })
    expect(
      remember(candidate({ sourceEventId: 'turn-1', content: 'I prefer exercises first' })),
    ).toMatchObject({ action: 'unchanged' })
    expect(store).toHaveLength(1)

    const inB = (settings = enabled) =>
      resolveEffectivePreferences(store, { ...ctx, courseId: 'course-b', settings })
    const inA = () => resolveEffectivePreferences(store, ctx)
    expect(inB()).toMatchObject([
      { content: expect.stringContaining('exercises first'), source: 'learner' },
    ])
    // The tutor and a review planner obtain the same effective preference.
    expect(inB()).toEqual(inB())

    const override = remember(
      candidate({
        scope: 'course',
        courseId: 'course-a',
        content: 'I prefer explanations first in this course',
        sourceEventId: 'turn-2',
      }),
    )
    expect(override).toMatchObject({ action: 'saved' })
    expect(inA()).toMatchObject([{ topicKey: 'learning/method', source: 'course' }])
    expect(inA()[0]?.content).toContain('explanations first')
    expect(inB()[0]?.content).toContain('exercises first')

    if (override.action !== 'saved') throw new Error('expected override saved')
    expect(verifyExpectedRevision(override.record, override.record.revision)).toMatchObject({
      ok: true,
    })
    override.record.status = 'superseded' // undo the override
    expect(inA()[0]?.content).toContain('exercises first')

    expect(resolveEffectivePreferences(store, { ...ctx, userId: 'user-2' })).toEqual([])
    expect(inB({ ...enabled, memoryEnabled: false })).toEqual([])
    expect(inB({ ...enabled, recallEnabled: false })).toEqual([])

    expect(
      remember(candidate({ content: 'My password is hunter2', sourceEventId: 'turn-3' })),
    ).toMatchObject({ action: 'reject', reason: 'sensitive' })
    expect(store).toHaveLength(2)

    for (let i = 0; i < 4; i += 1) {
      store.push(
        record({
          id: `obs-${i}`,
          kind: 'observation',
          topicKey: `practice/football-${i}`,
          content: `football verbs practice ${'x'.repeat(300)}`,
          sourceEventId: `obs-evt-${i}`,
          updatedAt: new Date(now.getTime() + i * 1000),
        }),
      )
    }
    const recall = selectRecallMemories(store, { ...ctx, query: 'football verbs practice' })
    expect(recall.observations.length).toBeLessThanOrEqual(3)
    expect(recall.snippets.length).toBeLessThanOrEqual(3)
    expect(recall.snippets.join('').length).toBeLessThanOrEqual(600)
  })
})

describe('precedence and recall scope', () => {
  it('applies current request over course over learner, never conflicting values', () => {
    const records = [
      record({ id: 'learner', content: 'Explain in Spanish' }),
      record({
        id: 'course',
        scope: 'course',
        courseId: 'course-a',
        content: 'Explain in English',
      }),
      record({ id: 'other-topic', topicKey: 'examples/style', content: 'Likes football examples' }),
    ]
    const effective = resolveEffectivePreferences(records, {
      ...ctx,
      currentRequest: [{ topicKey: 'learning/method', content: 'Explain in French now' }],
    })
    expect(effective).toHaveLength(2)
    expect(effective.find((p) => p.topicKey === 'learning/method')).toMatchObject({
      content: 'Explain in French now',
      source: 'current_request',
    })
    expect(
      resolveEffectivePreferences(records, ctx).find((p) => p.topicKey === 'learning/method'),
    ).toMatchObject({ content: 'Explain in English', source: 'course' })
  })

  it('strictly filters owner, course, status, and expiry', () => {
    const records = [
      record({
        id: 'ok',
        kind: 'observation',
        topicKey: 'practice/verbs',
        content: 'Struggles with verbs',
      }),
      record({
        id: 'other-owner',
        userId: 'user-2',
        kind: 'observation',
        topicKey: 'practice/verbs',
        content: 'verbs other',
      }),
      record({
        id: 'other-course',
        scope: 'course',
        courseId: 'course-b',
        kind: 'observation',
        topicKey: 'practice/verbs',
        content: 'verbs other course',
      }),
      record({
        id: 'superseded',
        status: 'superseded',
        kind: 'observation',
        topicKey: 'practice/verbs',
        content: 'verbs old',
      }),
      record({
        id: 'resolved',
        status: 'resolved',
        kind: 'observation',
        topicKey: 'practice/verbs',
        content: 'verbs done',
      }),
      record({
        id: 'expired',
        kind: 'observation',
        topicKey: 'practice/verbs',
        content: 'verbs stale',
        expiresAt: now,
      }),
    ]
    const recall = selectRecallMemories(records, { ...ctx, query: 'verbs' })
    expect(recall.observations.map((m) => m.id)).toEqual(['ok'])
    expect(recall.snippets).toEqual(['Struggles with verbs'])
  })

  it('matches complete accent-folded words and ignores EN/ES stop words (L5)', () => {
    const obs = (id: string, content: string, extra: Partial<MemoryRecord> = {}) =>
      record({ id, kind: 'observation', topicKey: 'practice/notes', content, ...extra })
    const records = [
      obs('futbol', 'Le encanta el fútbol'),
      obs('arboles', 'Dibuja árboles para explicar recursión'),
      obs('luna', 'Le gusta la luna'),
      obs('what', 'What the learner said about that'),
    ]
    const ids = (query: string) =>
      selectRecallMemories(records, { ...ctx, query }).observations.map((m) => m.id)
    expect(ids('ejemplos de futbol')).toEqual(['futbol'])
    expect(ids('ARBOLES binarios')).toEqual(['arboles'])
    expect(ids('¿Qué es una variable?')).toEqual([])
    expect(ids('What is that about?')).toEqual([])
    expect(ids('lun')).toEqual([])
  })

  it('ranks relevance and course scope before the budget, lesson only as tiebreak', () => {
    const obs = (id: string, content: string, extra: Partial<MemoryRecord> = {}) =>
      record({ id, kind: 'observation', topicKey: 'practice/notes', content, ...extra })
    const inCourse = { scope: 'course' as const, courseId: 'course-a' }
    const records = [
      obs('lesson-weak', 'verbs', { ...inCourse, lessonId: 'lesson-1' }),
      obs('strong', 'irregular verbs past tense'),
      obs('course-tie', 'irregular verbs drills', inCourse),
      obs('lesson-tie', 'irregular verbs songs', { ...inCourse, lessonId: 'lesson-1' }),
    ]
    const recall = selectRecallMemories(records, {
      ...ctx,
      lessonId: 'lesson-1',
      query: 'irregular verbs',
      maxSnippets: 3,
    })
    expect(recall.observations.map((m) => m.id)).toEqual(['lesson-tie', 'course-tie', 'strong'])
  })

  it('bounds query terms and candidate work', () => {
    const many = Array.from({ length: 80 }, (_, i) =>
      record({
        id: `obs-${i}`,
        kind: 'observation',
        topicKey: 'practice/notes',
        content: 'loves chess openings',
        updatedAt: new Date(now.getTime() + i * 1000),
      }),
    )
    const recall = selectRecallMemories(many, {
      ...ctx,
      query: 'chess',
      maxSnippets: 80,
      maxChars: 99_999,
    })
    // Only the 50 most recent eligible observations are scored.
    expect(recall.observations).toHaveLength(50)
    expect(recall.observations.at(-1)?.id).toBe('obs-30')
    const longQuery = `${'filler '.repeat(200)}chess`
    expect(selectRecallMemories(many, { ...ctx, query: longQuery }).observations).toEqual([])
  })

  it('checks expected revision before edit or undo', () => {
    expect(verifyExpectedRevision(record({ revision: 3 }), 3)).toEqual({ ok: true })
    expect(verifyExpectedRevision(record({ revision: 3 }), 2)).toMatchObject({
      ok: false,
      reason: 'revision_conflict',
      currentRevision: 3,
    })
  })
})
