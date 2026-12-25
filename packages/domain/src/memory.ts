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
  .regex(
    /^[a-z][a-z0-9]*(?:[/._-][a-z0-9]+)*$/,
    'topicKey must be a stable slug like learning/method',
  )
const content = z.string().trim().min(1).max(400)

function scopeInvariants(
  value: {
    scope: MemoryScope
    courseId?: string | null
    lessonId?: string | null
  },
  ctx: z.RefinementCtx,
) {
  if (value.scope === 'course' && !value.courseId) {
    ctx.addIssue({
      code: 'custom',
      path: ['courseId'],
      message: 'courseId is required for course scope',
    })
  }
  if (value.scope === 'learner' && value.courseId) {
    ctx.addIssue({
      code: 'custom',
      path: ['courseId'],
      message: 'courseId is forbidden for learner scope',
    })
  }
  if (value.scope === 'learner' && value.lessonId) {
    ctx.addIssue({
      code: 'custom',
      path: ['lessonId'],
      message: 'lessonId is forbidden for learner scope',
    })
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

/** Lowercase and strip diacritics so "Fútbol" and "futbol" compare equal. */
function foldText(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
}

function words(text: string): string[] {
  return (
    foldText(text)
      .replace(/['’]/g, '')
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}

// Raw text: case-sensitive credential shapes.
const SECRET_SHAPES = [
  /\b(?:sk|ghp|gho|github_pat|xox[bp])[-_][A-Za-z0-9_-]{8,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{32,}\b/,
]

// Folded text (lowercase, no accents), EN and ES.
const CONDITIONS =
  'depression|depresion|diabetes|hypertension|hipertension|asthma|asma|cancer|epilepsy|epilepsia|adhd|tdah|hiv|vih|bipolar|schizophrenia|esquizofrenia'
const SENSITIVE_PATTERNS = [
  /\b(api[\s_-]?key|password|passwd|secret|access[\s_-]?token|auth[\s_-]?token|bearer\s+\S+|ssn|social\s+security(?:\s+number)?)\b/,
  /\b(contrasena|clave\s+(?:de\s+acceso|api|secreta|privada)|token\s+de\s+(?:acceso|autenticacion)|(?:numero\s+de\s+)?seguro\s+social|tarjeta\s+de\s+credito)\b/,
  /\b\d{3}-\d{2}-\d{4}\b/,
  /\b\d{4}[ -]?\d{4}[ -]?\d{4}[ -]?\d{1,4}\b/,
  /\b(?:diagnosed\s+with|diagnosis\s+of|medical\s+(?:condition|diagnosis))\b/,
  /\b(?:diagnostico|diagnosticad[oa]s?|diagnosticaron|condicion\s+medica)\b/,
  /\b(?:(?:i am|i['’]m) (?:a |an )?(?:diabetic|asthmatic|epileptic|bipolar)|soy (?:diabetic[oa]|asmatic[oa]|epileptic[oa]|bipolar))\b/,
  new RegExp(`\\b(?:${CONDITIONS})\\b[^.]{0,40}\\bdiagnos`),
  new RegExp(
    `\\b(?:i\\s+have|i\\s+suffer\\s+from|i\\s+live\\s+with|tengo|padezco(?:\\s+de)?|sufro\\s+de)\\s+(?:\\w+\\s+){0,2}(?:${CONDITIONS})\\b`,
  ),
]

// A candidate made only of these words carries no durable learning signal.
const TRIVIAL_WORDS = new Set([
  'hi',
  'hello',
  'hey',
  'thanks',
  'thank',
  'you',
  'thx',
  'ty',
  'ok',
  'okay',
  'yes',
  'no',
  'sure',
  'cool',
  'great',
  'got',
  'it',
  'bye',
  'goodbye',
  'good',
  'morning',
  'please',
  'help',
  'me',
  'now',
  'do',
  'this',
  'for',
  'thats',
  'all',
  'hola',
  'buenas',
  'buenos',
  'dias',
  'tardes',
  'noches',
  'gracias',
  'muchas',
  'si',
  'vale',
  'por',
  'favor',
  'ayuda',
  'ayudame',
  'ahora',
  'hazlo',
  'esto',
  'adios',
  'chao',
  'listo',
  'perfecto',
  'genial',
  'claro',
  'entendido',
  'de',
  'nada',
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
  const folded = foldText(candidate.content)
  if (
    SECRET_SHAPES.some((pattern) => pattern.test(candidate.content)) ||
    SENSITIVE_PATTERNS.some((pattern) => pattern.test(folded))
  ) {
    return { action: 'reject', reason: 'sensitive' }
  }
  if (words(candidate.content).every((word) => TRIVIAL_WORDS.has(word))) {
    return { action: 'reject', reason: 'trivial' }
  }
  if (
    options?.promotesCourseMemory &&
    candidate.scope === 'learner' &&
    candidate.captureMode === 'automatic'
  ) {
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
  return (
    record.scope === 'learner' || (ctx.courseId !== undefined && record.courseId === ctx.courseId)
  )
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

// Folded EN/ES function words of 3+ letters; shorter tokens are dropped anyway.
const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'what',
  'that',
  'this',
  'these',
  'those',
  'are',
  'was',
  'were',
  'how',
  'why',
  'when',
  'where',
  'who',
  'which',
  'can',
  'could',
  'does',
  'did',
  'you',
  'your',
  'from',
  'into',
  'about',
  'have',
  'has',
  'not',
  'but',
  'its',
  'our',
  'their',
  'there',
  'then',
  'than',
  'also',
  'just',
  'more',
  'some',
  'any',
  'all',
  'very',
  'should',
  'would',
  'will',
  'explain',
  'tell',
  'show',
  'que',
  'una',
  'uno',
  'unos',
  'unas',
  'los',
  'las',
  'del',
  'por',
  'para',
  'con',
  'sin',
  'como',
  'cual',
  'cuales',
  'cuando',
  'donde',
  'quien',
  'este',
  'esta',
  'esto',
  'estos',
  'estas',
  'ese',
  'esa',
  'eso',
  'pero',
  'mas',
  'muy',
  'sus',
  'mis',
  'tus',
  'hay',
  'son',
  'fue',
  'ser',
  'estar',
  'entre',
  'sobre',
  'desde',
  'hasta',
  'porque',
  'explica',
  'explicame',
  'dime',
  'puedes',
])

const MAX_QUERY_CHARS = 500
const MAX_QUERY_TERMS = 16
const MAX_RECALL_CANDIDATES = 50

function tokens(text: string): string[] {
  return [...new Set(words(text))].filter((t) => t.length >= 3 && !STOP_WORDS.has(t))
}

/** Bounded lexical recall over active observations only; preferences load by topic regardless of query. */
export function selectRecallMemories(
  records: readonly MemoryRecord[],
  ctx: SelectRecallContext,
): RecallResult {
  if (!recallEnabled(ctx)) return { preferences: [], observations: [], snippets: [] }
  const preferences = resolveEffectivePreferences(records, ctx)
  const terms = tokens((ctx.query ?? '').slice(0, MAX_QUERY_CHARS)).slice(0, MAX_QUERY_TERMS)
  if (terms.length === 0) return { preferences, observations: [], snippets: [] }

  const recency = (a: MemoryRecord, b: MemoryRecord) =>
    b.updatedAt.getTime() - a.updatedAt.getTime()
  const inLesson = (r: MemoryRecord) => Number(r.lessonId != null && r.lessonId === ctx.lessonId)
  // Relevance, then course over learner scope; the lesson only breaks ties. Ranked before the budget.
  const scored = records
    .filter((r) => r.kind !== 'preference' && eligible(r, ctx))
    .sort(recency)
    .slice(0, MAX_RECALL_CANDIDATES)
    .map((record) => {
      const haystack = new Set(words(`${record.topicKey} ${record.content}`))
      return { record, score: terms.filter((t) => haystack.has(t)).length }
    })
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.record.scope === 'course') - Number(a.record.scope === 'course') ||
        inLesson(b.record) - inLesson(a.record) ||
        recency(a.record, b.record),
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
