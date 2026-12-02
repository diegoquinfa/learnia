import { Link } from '@tanstack/react-router'
import type { ComponentProps } from 'react'
import type { Step } from '../lib/outline'

/** Link to a lesson or to its quiz. */
export function StepLink({
  courseId,
  step,
  ...props
}: {
  courseId: string
  step: Pick<Step, 'kind' | 'lessonId'>
} & Pick<ComponentProps<'a'>, 'className' | 'children' | 'aria-current'>) {
  return (
    <Link
      to={
        step.kind === 'quiz'
          ? '/courses/$courseId/lessons/$lessonId/quiz'
          : '/courses/$courseId/lessons/$lessonId'
      }
      params={{ courseId, lessonId: step.lessonId }}
      activeOptions={{ exact: true }}
      {...props}
    />
  )
}
