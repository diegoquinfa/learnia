import type { ReactNode } from 'react'
import { ReadingLayout } from '#/shared/layout/reading-layout'

/** Lesson and quiz pages inside the reading shell. */
export function ReadingPage({ children }: { children: ReactNode }) {
  return <ReadingLayout>{children}</ReadingLayout>
}
