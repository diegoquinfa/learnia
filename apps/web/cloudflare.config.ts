import { bindings, defineConfig, exports } from 'cf/config'

const name = 'learnia'
const writer = 'learnia-course-writer'

/** `pnpm dev` applies the migrations to this one. Changing it leaves the local data behind. */
const LOCAL_DATABASE_ID = '00000000-0000-4000-8000-000000000000'
/** Replace it with the ID that `cf d1 create` returns. */
const DATABASE_ID = '00000000-0000-0000-0000-000000000000'

export default defineConfig(({ mode }) => ({
  worker: {
    name,
    entrypoint: 'src/server.ts',
    compatibilityDate: '2026-11-30',
    compatibilityFlags: ['nodejs_compat'],
    env: {
      DB: bindings.d1({
        name: 'learnia-db',
        id: mode === 'production' ? DATABASE_ID : LOCAL_DATABASE_ID,
      }),
      COURSE_WRITER: bindings.workflow({ name: writer, worker: name, exportName: 'CourseWriter' }),
      BETTER_AUTH_URL: bindings.secret(),
      BETTER_AUTH_SECRET: bindings.secret(),
      ENCRYPTION_SECRET: bindings.secret(),
    },
    exports: { CourseWriter: exports.workflow({ name: writer }) },
    observability: { enabled: true },
  },
}))
