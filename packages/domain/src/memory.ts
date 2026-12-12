import { z } from 'zod'

export const memoryScopeSchema = z.enum(['learner', 'course'])
export type MemoryScope = z.infer<typeof memoryScopeSchema>

export const memoryKindSchema = z.enum(['preference', 'observation', 'goal', 'follow_up'])
export type MemoryKind = z.infer<typeof memoryKindSchema>

export const memoryStatusSchema = z.enum(['active', 'superseded', 'resolved', 'expired'])
export type MemoryStatus = z.infer<typeof memoryStatusSchema>

export const memoryCaptureModeSchema = z.enum(['automatic', 'manual', 'confirmed'])
export type MemoryCaptureMode = z.infer<typeof memoryCaptureModeSchema>

const id = z.string().min(1).max(128)
const topicKey = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z][a-z0-9]*(?:[/._-][a-z0-9]+)*$/, 'topicKey must be a stable slug like learning/method')
const content = z.string().trim().min(1).max(400)

function scopeInvariants(value: {
  scope: MemoryScope
  courseId?: string | null
  lessonId?: string | null
}, ctx: z.RefinementCtx) {
  if (value.scope === 'course' && !value.courseId) {
    ctx.addIssue({ code: 'custom', path: ['courseId'], message: 'courseId is required for course scope' })
  }
  if (value.scope === 'learner' && value.courseId) {
    ctx.addIssue({ code: 'custom', path: ['courseId'], message: 'courseId is forbidden for learner scope' })
  }
  if (value.scope === 'learner' && value.lessonId) {
    ctx.addIssue({ code: 'custom', path: ['lessonId'], message: 'lessonId is forbidden for learner scope' })
  }
}

export const memorySettingsSchema = z.strictObject({
  userId: id,
  memoryEnabled: z.boolean().default(false),
  automaticCaptureEnabled: z.boolean().default(false),
  recallEnabled: z.boolean().default(true),
  updatedAt: z.date(),
})
export type MemorySettings = z.infer<typeof memorySettingsSchema>

export const memoryRecordSchema = z
  .strictObject({
    id,
    userId: id,
    scope: memoryScopeSchema,
    courseId: id.nullable(),
    lessonId: id.nullable(),
    kind: memoryKindSchema,
    topicKey,
    content,
    captureMode: memoryCaptureModeSchema,
    status: memoryStatusSchema,
    sourceEventId: z.string().min(1).max(256).nullable(),
    revision: z.number().int().min(1),
    expiresAt: z.date().nullable(),
    createdAt: z.date(),
    updatedAt: z.date(),
  })
  .superRefine(scopeInvariants)
export type MemoryRecord = z.infer<typeof memoryRecordSchema>

export const rememberCandidateSchema = z
  .strictObject({
    userId: id,
    scope: memoryScopeSchema,
    courseId: id.nullable().optional(),
    lessonId: id.nullable().optional(),
    kind: memoryKindSchema,
    topicKey,
    content,
    captureMode: memoryCaptureModeSchema,
    sourceEventId: z.string().min(1).max(256).nullable().optional(),
    expectedRevision: z.number().int().min(1).optional(),
    expiresAt: z.date().nullable().optional(),
  })
  .superRefine(scopeInvariants)
export type RememberCandidate = z.infer<typeof rememberCandidateSchema>

const SENSITIVE_PATTERNS = [
  /\b(api[\s_-]?key|password|passwd|secret|access[\s_-]?token|auth[\s_-]?token|bearer\s+\S+|ssn|social\s+security(?:\s+number)?)\b/i,
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b(?:sk|ghp|github_pat|AKIA)[-_A-Za-z0-9]{8,}\b/,
  /\b(?:diagnosed\s+with|diagnosis\s+of|medical\s+(?:condition|diagnosis))\b/i,
  /\b(?:depression|diabetes|hypertension|asthma)\b[^.]{0,40}\bdiagnos/i,
]

const TRIVIAL = new Set([
  'hi', 'hello', 'hey', 'thanks', 'thank you', 'ok', 'okay', 'yes', 'no',
  'please', 'help', 'help me', 'help me now', 'do this for me', "that's all", 'thats all',
])

export type MemoryCandidateDecision =
  | { action: 'save'; candidate: RememberCandidate }
  | { action: 'reject'; reason: 'sensitive' | 'trivial' | 'memory_disabled' }
  | { action: 'confirmation_required'; reason: 'scope_promotion'; candidate: RememberCandidate }

/** Write policy gate; persistence and identity checks stay with the caller. */
export function evaluateMemoryCandidate(
  candidate: RememberCandidate,
  settings?: MemorySettings,
  options?: { promotesCourseMemory?: boolean },
): MemoryCandidateDecision {
  if (settings && !settings.memoryEnabled) return { action: 'reject', reason: 'memory_disabled' }
  if (SENSITIVE_PATTERNS.some((pattern) => pattern.test(candidate.content))) {
    return { action: 'reject', reason: 'sensitive' }
  }
  const normalized = candidate.content.toLowerCase().replace(/[!.?]+$/, '').trim()
  if (TRIVIAL.has(normalized)) return { action: 'reject', reason: 'trivial' }
  if (options?.promotesCourseMemory && candidate.scope === 'learner' && candidate.captureMode === 'automatic') {
    return { action: 'confirmation_required', reason: 'scope_promotion', candidate }
  }
  return { action: 'save', candidate }
}

export type RevisionCheck =
  | { ok: true }
  | { ok: false; reason: 'revision_conflict'; expectedRevision: number; currentRevision: number }

/** Guard before edit/undo: a stale expected revision must leave newer data untouched. */
export function verifyExpectedRevision(
  record: Pick<MemoryRecord, 'revision'>,
  expectedRevision: number,
): RevisionCheck {
  return record.revision === expectedRevision
    ? { ok: true }
    : { ok: false, reason: 'revision_conflict', expectedRevision, currentRevision: record.revision }
}

export interface MemoryContext {
  userId: string
  courseId?: string
  lessonId?: string
  now?: Date
  settings?: MemorySettings
}

export interface EffectivePreference {
  topicKey: string
  content: string
  source: 'current_request' | 'course' | 'learner'
  record?: MemoryRecord
}

function recallEnabled(ctx: MemoryContext): boolean {
  return !ctx.settings || (ctx.settings.memoryEnabled && ctx.settings.recallEnabled)
}

function eligible(record: MemoryRecord, ctx: MemoryContext): boolean {
  if (record.userId !== ctx.userId || record.status !== 'active') return false
  if (record.expiresAt && record.expiresAt <= (ctx.now ?? new Date())) return false
  return record.scope === 'learner' || (ctx.courseId !== undefined && record.courseId === ctx.courseId)
}

export interface ResolvePreferencesContext extends MemoryContext {
  currentRequest?: readonly { topicKey: string; content: string }[]
}

/** One preference per topicKey: current request → course → learner-wide. */
export function resolveEffectivePreferences(
  records: readonly MemoryRecord[],
  ctx: ResolvePreferencesContext,
): EffectivePreference[] {
  if (!recallEnabled(ctx)) return []
  const byTopic = new Map<string, EffectivePreference>()
  for (const record of records) {
    if (record.kind !== 'preference' || !eligible(record, ctx)) continue
    const current = byTopic.get(record.topicKey)
    const wins =
      !current ||
      (record.scope === 'course' && current.source === 'learner') ||
      (record.scope === current.source &&
        (current.record ? record.updatedAt > current.record.updatedAt : false))
    if (wins) {
      byTopic.set(record.topicKey, {
        topicKey: record.topicKey,
        content: record.content,
        source: record.scope === 'course' ? 'course' : 'learner',
        record,
      })
    }
  }
  for (const request of ctx.currentRequest ?? []) {
    byTopic.set(request.topicKey, {
      topicKey: request.topicKey,
      content: request.content,
      source: 'current_request',
    })
  }
  return [...byTopic.values()].sort((a, b) => a.topicKey.localeCompare(b.topicKey))
}

export interface SelectRecallContext extends MemoryContext {
  query?: string
  maxSnippets?: number
  maxChars?: number
}

export interface RecallResult {
  preferences: EffectivePreference[]
  observations: MemoryRecord[]
  snippets: string[]
}

function tokens(text: string): string[] {
  return [...new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? [])].filter((t) => t.length >= 3)
}

/** Bounded lexical recall over active observations only; preferences load by topic regardless of query. */
export function selectRecallMemories(
  records: readonly MemoryRecord[],
  ctx: SelectRecallContext,
): RecallResult {
  if (!recallEnabled(ctx)) return { preferences: [], observations: [], snippets: [] }
  const preferences = resolveEffectivePreferences(records, ctx)
  const terms = tokens(ctx.query ?? '')
  if (terms.length === 0) return { preferences, observations: [], snippets: [] }

  const scored = records
    .filter((r) => r.kind !== 'preference' && eligible(r, ctx))
    .map((record) => {
      const haystack = `${record.topicKey} ${record.content}`.toLowerCase()
      return { record, score: terms.filter((t) => haystack.includes(t)).length }
    })
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        Number(b.record.lessonId != null && b.record.lessonId === ctx.lessonId) -
          Number(a.record.lessonId != null && a.record.lessonId === ctx.lessonId) ||
        Number(b.record.scope === 'course') - Number(a.record.scope === 'course') ||
        b.score - a.score ||
        b.record.updatedAt.getTime() - a.record.updatedAt.getTime(),
    )

  const maxSnippets = ctx.maxSnippets ?? 3
  const maxChars = ctx.maxChars ?? 600
  const observations: MemoryRecord[] = []
  const snippets: string[] = []
  let total = 0
  for (const { record } of scored) {
    if (observations.length >= maxSnippets || total >= maxChars) break
    const snippet = record.content.slice(0, maxChars - total)
    if (!snippet) break
    observations.push(record)
    snippets.push(snippet)
    total += snippet.length
  }
  return { preferences, observations, snippets }
}
