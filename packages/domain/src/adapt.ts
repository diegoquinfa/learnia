import { z } from 'zod'
import { isScoredEvidence, type PracticeEvidence } from './practice'

const id = z.string().min(1).max(128)
const text = (max: number) => z.string().min(1).max(max)
const timestampMs = z.number().int().min(0)

export const difficultyTierSchema = z.enum(['foundational', 'standard', 'stretch'])
export type DifficultyTier = z.infer<typeof difficultyTierSchema>

export const adaptiveRecommendationKindSchema = z.enum([
  'targeted_review',
  'spaced_review',
  'progressive_challenge',
  'diagnostic',
])
export type AdaptiveRecommendationKind = z.infer<typeof adaptiveRecommendationKindSchema>

export const adaptiveReasonCodeSchema = z.enum([
  'recent_mistake',
  'needed_hint',
  'spaced_due',
  'ready_for_stretch',
  'insufficient_evidence',
])
export type AdaptiveReasonCode = z.infer<typeof adaptiveReasonCodeSchema>

export const reviewSkipSchema = z.strictObject({
  id,
  userId: id,
  courseId: id,
  lessonId: id.nullable(),
  concept: text(200),
  skippedUntil: timestampMs,
  createdAt: timestampMs,
  updatedAt: timestampMs,
})
export type ReviewSkip = z.infer<typeof reviewSkipSchema>

export const adaptiveRecommendationSchema = z.strictObject({
  concept: text(200),
  kind: adaptiveRecommendationKindSchema,
  difficulty: difficultyTierSchema,
  reasonCode: adaptiveReasonCodeSchema,
  dueAt: timestampMs,
  /** Consecutive unaided correct answers at the tail of the scored evidence. */
  unaidedStreak: z.number().int().min(0).max(100_000),
})
export type AdaptiveRecommendation = z.infer<typeof adaptiveRecommendationSchema>

export const adaptivePlanSchema = z.strictObject({
  nextRecommendation: adaptiveRecommendationSchema.nullable(),
  dueItems: z.array(adaptiveRecommendationSchema),
  skippedItems: z.array(reviewSkipSchema),
  hasSufficientEvidence: z.boolean(),
})
export type AdaptivePlan = z.infer<typeof adaptivePlanSchema>

export const SPACED_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const

const DAY_MS = 86_400_000

/** Canonical concept key so case/whitespace differences never split streaks or bypass skips. */
export function normalizeConceptKey(concept: string): string {
  return concept.trim().replace(/\s+/g, ' ').toLowerCase()
}

function cleanConceptLabel(concept: string): string {
  return concept.trim().replace(/\s+/g, ' ')
}

export type BuildAdaptivePlanInput = {
  evidence: PracticeEvidence[]
  skips: ReviewSkip[]
  candidateConcepts: string[]
  now: number
}

/** Only scored, verified outcomes count; unscored feedback never claims mastery. */
function validScored(evidence: PracticeEvidence[]): PracticeEvidence[] {
  return evidence.filter(
    (item) =>
      isScoredEvidence(item) && (item.outcome as string) !== 'skipped',
  )
}

function unaidedStreak(items: PracticeEvidence[]): number {
  let streak = 0
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index]!
    if (item.outcome !== 'correct' || item.hintUsed) break
    streak++
  }
  return streak
}

const kindRank: Record<AdaptiveRecommendationKind, number> = {
  targeted_review: 0,
  spaced_review: 1,
  diagnostic: 2,
  progressive_challenge: 3,
}

const reasonRank: Record<AdaptiveReasonCode, number> = {
  recent_mistake: 0,
  needed_hint: 1,
  spaced_due: 0,
  insufficient_evidence: 0,
  ready_for_stretch: 0,
}

function compareRecommendations(
  a: AdaptiveRecommendation,
  b: AdaptiveRecommendation,
): number {
  return (
    kindRank[a.kind] - kindRank[b.kind] ||
    reasonRank[a.reasonCode] - reasonRank[b.reasonCode] ||
    a.dueAt - b.dueAt ||
    a.concept.localeCompare(b.concept)
  )
}

export function buildAdaptivePlan({
  evidence,
  skips,
  candidateConcepts,
  now,
}: BuildAdaptivePlanInput): AdaptivePlan {
  const scored = validScored(evidence)
  const byConcept = new Map<string, PracticeEvidence[]>()
  for (const item of scored) {
    const key = normalizeConceptKey(item.concept)
    if (!key) continue
    byConcept.set(key, [...(byConcept.get(key) ?? []), item])
  }
  const labels = new Map<string, string>()
  for (const [key, items] of byConcept.entries()) {
    items.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
    labels.set(key, cleanConceptLabel(items.at(-1)!.concept))
  }

  for (const raw of candidateConcepts) {
    const key = normalizeConceptKey(raw)
    if (key && !labels.has(key)) labels.set(key, cleanConceptLabel(raw))
  }

  const activeSkips = skips
    .filter((item) => item.skippedUntil > now)
    .sort((a, b) => a.concept.localeCompare(b.concept) || a.skippedUntil - b.skippedUntil)
  const skippedKeys = new Set(activeSkips.map((item) => normalizeConceptKey(item.concept)))

  const dueItems: AdaptiveRecommendation[] = []
  for (const [key, concept] of labels.entries()) {
    if (skippedKeys.has(key)) continue

    const items = byConcept.get(key) ?? []
    const last = items.at(-1)
    if (!last) {
      dueItems.push({
        concept,
        kind: 'diagnostic',
        difficulty: 'standard',
        reasonCode: 'insufficient_evidence',
        dueAt: now,
        unaidedStreak: 0,
      })
      continue
    }

    if (last.outcome === 'incorrect' || (last.outcome as string) === 'partial') {
      dueItems.push({
        concept,
        kind: 'targeted_review',
        difficulty: 'foundational',
        reasonCode: 'recent_mistake',
        dueAt: now,
        unaidedStreak: 0,
      })
      continue
    }

    if (last.hintUsed) {
      const dueAt = last.createdAt + DAY_MS
      if (now >= dueAt) {
        dueItems.push({
          concept,
          kind: 'targeted_review',
          difficulty: 'standard',
          reasonCode: 'needed_hint',
          dueAt,
          unaidedStreak: 0,
        })
      }
      continue
    }

    const streak = unaidedStreak(items)
    const intervalDays =
      SPACED_INTERVAL_DAYS[
        Math.min(Math.max(streak - 1, 0), SPACED_INTERVAL_DAYS.length - 1)
      ]!
    const dueAt = last.createdAt + intervalDays * DAY_MS
    if (now < dueAt) continue
    const stretch = streak >= 2
    dueItems.push({
      concept,
      kind: stretch ? 'progressive_challenge' : 'spaced_review',
      difficulty: stretch ? 'stretch' : 'standard',
      reasonCode: stretch ? 'ready_for_stretch' : 'spaced_due',
      dueAt,
      unaidedStreak: streak,
    })
  }

  dueItems.sort(compareRecommendations)
  return {
    nextRecommendation: dueItems[0] ?? null,
    dueItems,
    skippedItems: activeSkips,
    hasSufficientEvidence: scored.length > 0,
  }
}
