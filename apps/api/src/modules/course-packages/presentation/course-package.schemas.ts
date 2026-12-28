import { z } from '@hono/zod-openapi'
import { packageMetadataSchema } from '@learnia/domain'

const credits = { credit: true, license: true, release: true, homepage: true } as const

/** What the file of an imported course or program says about its origin; nobody verified it. */
export const attributionSchema = packageMetadataSchema
  .pick(credits)
  .nullable()
  .openapi('Attribution')

const digest = z.string().regex(/^[0-9a-f]{64}$/)

export const exportPackageBodySchema = z
  .object({
    /** The course brief and the lesson objectives, which only editors can read. */
    includeAiNotes: z.boolean().default(false),
    metadata: packageMetadataSchema.pick(credits).optional(),
  })
  .openapi('ExportPackageInput')

const installationSchema = z.object({ kind: z.enum(['course', 'program']), id: z.string() })

export const packagePreviewSchema = z
  .object({
    kind: z.enum(['course', 'program']),
    title: z.string(),
    metadata: packageMetadataSchema,
    counts: z.object({
      courses: z.number().int(),
      modules: z.number().int(),
      lessons: z.number().int(),
      quizzes: z.number().int(),
      questions: z.number().int(),
    }),
    emptyLessons: z.number().int(),
    hasAiNotes: z.boolean(),
    contentDigest: digest,
    previewDigest: digest,
    /** Something the caller already installed with the same content. */
    duplicate: installationSchema.nullable(),
  })
  .openapi('PackagePreview')

export const installHeadersSchema = z.object({
  'learnia-preview-digest': digest.openapi({ description: '`previewDigest` of the preview' }),
  'learnia-install-id': z
    .string()
    .regex(/^[A-Za-z0-9_-]{8,64}$/)
    .openapi({ description: 'New for each confirmed install; the same one in its retries' }),
})

export const installQuerySchema = z.object({
  allowDuplicate: z.enum(['true', 'false']).optional(),
})

/** Only in the answer to a retry. */
const existing = z.literal(true).optional()
export const installedPackageSchema = z
  .discriminatedUnion('kind', [
    z.object({ kind: z.literal('course'), courseId: z.string(), existing }),
    z.object({
      kind: z.literal('program'),
      programId: z.string(),
      courseIds: z.array(z.string()),
      existing,
    }),
  ])
  .openapi('InstalledPackage')
