import type { ApiBindings, CourseWriterParams } from '@learnia/api'
import handler from '@tanstack/react-start/server-entry'
import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers'

/** Writes the drafts of a course in the background. Cloudflare runs it, bound as COURSE_WRITER. */
export class CourseWriter extends WorkflowEntrypoint<ApiBindings, CourseWriterParams> {
  async run(event: WorkflowEvent<CourseWriterParams>, step: WorkflowStep) {
    // Loaded on use: every request starts this file, and the AI libraries are large.
    const { writeLessonDrafts } = await import('@learnia/api/course-writer')
    await writeLessonDrafts(this.env, event.payload, event.instanceId, {
      do: (name, config, callback) => step.do(name, config, callback),
    })
  }
}

export default { fetch: handler.fetch }
