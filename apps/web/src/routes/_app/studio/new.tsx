import { createFileRoute } from '@tanstack/react-router'
import { NewCoursePage } from '#/features/studio/new-course-page'

export const Route = createFileRoute('/_app/studio/new')({ component: NewCoursePage })
