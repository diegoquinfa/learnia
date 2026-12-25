/** A full load, so the new session and membership reach every query. */
export function openJoined(joined: { courseId: string | null; programId: string | null }) {
  const path = joined.programId ? '/courses' : '/'
  window.location.assign(
    joined.courseId ? `/courses/${encodeURIComponent(joined.courseId)}` : path,
  )
}
