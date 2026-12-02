/** A full load, so the new session and membership reach every query. */
export function openJoined(courseId: string | null) {
  window.location.assign(courseId ? `/courses/${encodeURIComponent(courseId)}` : '/')
}
