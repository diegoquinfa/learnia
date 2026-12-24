import type { D1Binding } from '@learnia/db'
import type { AuthUser } from '../modules/auth/domain/auth.policy'

/** Stored by Workflows with each run, so it never carries a key. */
export type CourseWriterParams = { userId: string; courseId: string; lessonIds: string[] }

/** The part of a Cloudflare Workflow binding the API uses. */
type CourseWriterBinding = {
  create(options: { id: string; params: CourseWriterParams }): Promise<unknown>
  get(id: string): Promise<{ status(): Promise<{ status: string }>; terminate(): Promise<void> }>
}

export type ApiBindings = {
  DB?: D1Binding
  BETTER_AUTH_SECRET?: string
  BETTER_AUTH_URL?: string
  ENCRYPTION_SECRET?: string
  /** Writes courses in the background. Without it, lessons are written one by one. */
  COURSE_WRITER?: CourseWriterBinding
}

export type AppEnv = {
  Bindings: ApiBindings
  Variables: {
    authUser: AuthUser | null
  }
}
