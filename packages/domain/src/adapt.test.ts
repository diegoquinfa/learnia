import { describe, expect, it } from 'vitest'
import {
  adaptivePlanSchema,
  buildAdaptivePlan,
  type PracticeEvidence,
  type ReviewSkip,
} from './index'

const DAY = 86_400_000
const T0 = 10 * DAY

const evidence = (overrides: Partial<PracticeEvidence> = {}): PracticeEvidence => ({
  id: 'ev1',
  userId: 'user1',
  courseId: 'course1',
  lessonId: 'lesson1',
  concept: 'be verb',
  sourceEventId: 'event1',
  activityMode: 'practice',
  exerciseType: 'gap_fill',
  outcome: 'correct',
  hintUsed: false,
  scored: true,
  createdAt: T0,
  ...overrides,
})

const skip = (overrides: Partial<ReviewSkip> = {}): ReviewSkip => ({
  id: 'skip1',
  userId: 'user1',
  courseId: 'course1',
  lessonId: 'lesson1',
  concept: 'be verb',
  skippedUntil: T0 + DAY,
  createdAt: T0,
  updatedAt: T0,
  ...overrides,
})

const plan = (input: Parameters<typeof buildAdaptivePlan>[0]) => buildAdaptivePlan(input)

describe('buildAdaptivePlan', () => {
  it('offers a diagnostic instead of mastery on insufficient or unverified evidence', () => {
    const empty = plan({ evidence: [], skips: [], candidateConcepts: ['be verb'], now: T0 })
    expect(empty.hasSufficientEvidence).toBe(false)
    expect(empty.nextRecommendation).toEqual(
      expect.objectContaining({
        concept: 'be verb',
        kind: 'diagnostic',
        difficulty: 'standard',
        reasonCode: 'insufficient_evidence',
        dueAt: T0,
        unaidedStreak: 0,
      }),
    )
    expect(adaptivePlanSchema.safeParse(empty).success).toBe(true)

    const unverifiedOnly = plan({
      evidence: [
        evidence({ outcome: 'unverified', scored: false, exerciseType: 'open_response' }),
        // Invalid at the schema boundary; the planner must still ignore it.
        evidence({ id: 'b', sourceEventId: 'b', outcome: 'correct', scored: false, createdAt: T0 + 1 }),
        evidence({
          id: 'c',
          sourceEventId: 'c',
          outcome: 'skipped' as PracticeEvidence['outcome'],
          createdAt: T0 + 2,
        }),
      ],
      skips: [],
      candidateConcepts: ['be verb'],
      now: T0,
    })
    expect(unverifiedOnly.hasSufficientEvidence).toBe(false)
    expect(unverifiedOnly.nextRecommendation?.kind).toBe('diagnostic')
  })

  it('routes a mistake to foundational targeted review, then a later unaided success changes the next recommendation and grows interval and difficulty', () => {
    const mistake = evidence({ id: 'm', sourceEventId: 'm', outcome: 'incorrect', createdAt: T0 })
    const atMistake = plan({
      evidence: [mistake],
      skips: [],
      candidateConcepts: ['be verb'],
      now: T0,
    })
    expect(atMistake.nextRecommendation).toEqual(
      expect.objectContaining({
        kind: 'targeted_review',
        difficulty: 'foundational',
        reasonCode: 'recent_mistake',
        dueAt: T0,
      }),
    )

    const partial = plan({
      evidence: [
        evidence({
          id: 'p',
          sourceEventId: 'p',
          outcome: 'partial' as PracticeEvidence['outcome'],
          createdAt: T0,
        }),
      ],
      skips: [],
      candidateConcepts: ['be verb'],
      now: T0,
    })
    expect(partial.nextRecommendation).toMatchObject({ kind: 'targeted_review', difficulty: 'foundational' })

    const firstSuccess = evidence({
      id: 's1',
      sourceEventId: 's1',
      outcome: 'correct',
      hintUsed: false,
      createdAt: T0 + DAY,
    })
    const notYetDue = plan({
      evidence: [mistake, firstSuccess],
      skips: [],
      candidateConcepts: ['be verb'],
      now: T0 + DAY,
    })
    expect(notYetDue.dueItems).toEqual([])
    expect(notYetDue.nextRecommendation).toBeNull()

    const spaced = plan({
      evidence: [mistake, firstSuccess],
      skips: [],
      candidateConcepts: ['be verb'],
      now: T0 + 2 * DAY,
    })
    expect(spaced.nextRecommendation).toEqual(
      expect.objectContaining({
        kind: 'spaced_review',
        difficulty: 'standard',
        reasonCode: 'spaced_due',
        dueAt: T0 + 2 * DAY,
        unaidedStreak: 1,
      }),
    )

    const secondSuccess = evidence({
      id: 's2',
      sourceEventId: 's2',
      outcome: 'correct',
      hintUsed: false,
      createdAt: T0 + 2 * DAY,
    })
    const stretch = plan({
      evidence: [mistake, firstSuccess, secondSuccess],
      skips: [],
      candidateConcepts: ['be verb'],
      now: T0 + 5 * DAY,
    })
    expect(stretch.nextRecommendation).toEqual(
      expect.objectContaining({
        kind: 'progressive_challenge',
        difficulty: 'stretch',
        reasonCode: 'ready_for_stretch',
        dueAt: T0 + 5 * DAY,
        unaidedStreak: 2,
      }),
    )
  })

  it('keeps an aided success at a short targeted interval without claiming mastery', () => {
    const aided = evidence({ outcome: 'correct', hintUsed: true, createdAt: T0 })
    const beforeDue = plan({ evidence: [aided], skips: [], candidateConcepts: ['be verb'], now: T0 })
    expect(beforeDue.dueItems).toEqual([])

    const due = plan({
      evidence: [aided],
      skips: [],
      candidateConcepts: ['be verb'],
      now: T0 + DAY,
    })
    expect(due.nextRecommendation).toEqual(
      expect.objectContaining({
        kind: 'targeted_review',
        difficulty: 'standard',
        reasonCode: 'needed_hint',
        dueAt: T0 + DAY,
        unaidedStreak: 0,
      }),
    )
  })

  it('suppresses actively skipped concepts without erasing evidence, and restores them after expiry', () => {
    const mistake = evidence({ outcome: 'incorrect', createdAt: T0 })
    const active = skip({ skippedUntil: T0 + DAY })
    const suppressed = plan({
      evidence: [mistake],
      skips: [active],
      candidateConcepts: ['be verb'],
      now: T0,
    })
    expect(suppressed.dueItems).toEqual([])
    expect(suppressed.nextRecommendation).toBeNull()
    expect(suppressed.skippedItems).toEqual([active])
    expect(suppressed.hasSufficientEvidence).toBe(true)

    const restored = plan({
      evidence: [mistake],
      skips: [skip({ skippedUntil: T0 })],
      candidateConcepts: ['be verb'],
      now: T0,
    })
    expect(restored.skippedItems).toEqual([])
    expect(restored.nextRecommendation).toMatchObject({ kind: 'targeted_review' })
  })

  it('orders due items by deterministic priority, most overdue first, then concept', () => {
    const now = T0 + 30 * DAY
    const items = [
      evidence({ id: '1', sourceEventId: '1', concept: 'z-mistake', outcome: 'incorrect', createdAt: T0 }),
      evidence({ id: '2', sourceEventId: '2', concept: 'a-mistake', outcome: 'incorrect', createdAt: T0 }),
      evidence({ id: '3', sourceEventId: '3', concept: 'b-hint', outcome: 'correct', hintUsed: true, createdAt: T0 }),
      evidence({ id: '4', sourceEventId: '4', concept: 'c-spaced-late', outcome: 'correct', createdAt: T0 + 20 * DAY }),
      evidence({ id: '5', sourceEventId: '5', concept: 'd-spaced-early', outcome: 'correct', createdAt: T0 }),
      evidence({
        id: '6',
        sourceEventId: '6',
        concept: 'f-stretch',
        outcome: 'correct',
        createdAt: T0,
      }),
      evidence({
        id: '7',
        sourceEventId: '7',
        concept: 'f-stretch',
        outcome: 'correct',
        createdAt: T0 + DAY,
      }),
    ]
    const result = plan({
      evidence: items,
      skips: [],
      candidateConcepts: [
        'z-mistake',
        'a-mistake',
        'b-hint',
        'c-spaced-late',
        'd-spaced-early',
        'e-diagnostic',
        'f-stretch',
      ],
      now,
    })
    expect(result.dueItems.map(({ concept, kind }) => [concept, kind])).toEqual([
      ['a-mistake', 'targeted_review'],
      ['z-mistake', 'targeted_review'],
      ['b-hint', 'targeted_review'],
      ['d-spaced-early', 'spaced_review'],
      ['c-spaced-late', 'spaced_review'],
      ['e-diagnostic', 'diagnostic'],
      ['f-stretch', 'progressive_challenge'],
    ])
    expect(result.nextRecommendation).toEqual(result.dueItems[0])
  })

  it('normalizes concept casing/whitespace across evidence and skips, and keeps scored evidence not listed in candidateConcepts', () => {
    const first = evidence({
      id: 'n1',
      sourceEventId: 'n1',
      concept: '  Present Tense  ',
      outcome: 'correct',
      createdAt: T0,
    })
    const second = evidence({
      id: 'n2',
      sourceEventId: 'n2',
      concept: 'present   tense',
      outcome: 'correct',
      createdAt: T0 + DAY,
    })
    const extra = evidence({
      id: 'n3',
      sourceEventId: 'n3',
      concept: 'Articles',
      outcome: 'incorrect',
      createdAt: T0 + DAY,
    })

    const combined = plan({
      evidence: [first, second, extra],
      skips: [],
      candidateConcepts: ['PRESENT TENSE'],
      now: T0 + 5 * DAY,
    })
    expect(combined.dueItems.map(({ concept, kind, unaidedStreak }) => [concept, kind, unaidedStreak])).toEqual([
      ['Articles', 'targeted_review', 0],
      ['present tense', 'progressive_challenge', 2],
    ])

    const skipped = plan({
      evidence: [extra],
      skips: [skip({ concept: '  articles ', skippedUntil: T0 + 10 * DAY })],
      candidateConcepts: ['Articles'],
      now: T0 + 5 * DAY,
    })
    expect(skipped.dueItems).toEqual([])
    expect(skipped.nextRecommendation).toBeNull()
  })
})
