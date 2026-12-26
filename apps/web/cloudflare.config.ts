import { bindings, defineConfig, exports } from 'cf/config'

const name = 'learnia'
const writer = 'learnia-course-writer'

/** `pnpm dev` applies the migrations to this one. Changing it leaves the local data behind. */
const LOCAL_DATABASE_ID = '00000000-0000-4000-8000-000000000000'
/** Replace it with the ID that `cf d1 create` returns. */
const DATABASE_ID = '6c444bec-13fd-4e79-8c68-359d5356e26a'

export default defineConfig(({ mode }) => ({
  worker: {
    name,
    entrypoint: 'src/server.ts',
    domains: ['learnia.diegoquinfa.dev'],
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
      // Optional, but local env files are only read for declared names. A deploy does not need it.
      BETTER_AUTH_TRUSTED_ORIGINS: mode !== 'production' && bindings.secret(),
    },
    exports: { CourseWriter: exports.workflow({ name: writer }) },
    observability: { enabled: true },
  },
}))
