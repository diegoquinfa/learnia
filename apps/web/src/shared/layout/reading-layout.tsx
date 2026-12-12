import type { ReactNode } from 'react'

/**
 * Lesson, quiz and attempts pages: the shell collapses the rail to icons from the
 * route's `reading: true` staticData, and the reading breadcrumb carries navigation.
 */
export function ReadingLayout({ children }: { children: ReactNode }) {
  return <>{children}</>
}
