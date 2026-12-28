import { queryOptions } from '@tanstack/react-query'
import type { Attribution } from '#/features/learning/api/courses.queries'
import { api } from '#/shared/api/client'
import type { CoverColor } from '#/shared/ui/course-cover'
import { studioKeys } from './studio.keys'

export type Program = {
  id: string
  title: string
  description: string
  canManage: boolean
}

export type ProgramCourse = {
  id: string
  title: string
  coverColor: CoverColor
  position: number
}

export type ProgramDetail = Program & {
  courses: ProgramCourse[]
  attribution: Attribution | null
  canExport: boolean
  /** AI drafts that an export leaves out. */
  drafts: number
}

export type ProgramMember = { userId: string; name: string; email: string }

export const programPath = (programId: string) =>
  `/programs/${encodeURIComponent(programId)}` as const

/** `all` lists every program of the instance. Super admins only. */
export const programsQuery = (scope: 'mine' | 'all') =>
  queryOptions({
    queryKey: studioKeys.programs(scope),
    queryFn: () => api.get<{ programs: Program[] }>(`/programs?scope=${scope}`),
  })

export const programQuery = (programId: string) =>
  queryOptions({
    queryKey: studioKeys.program(programId),
    queryFn: () => api.get<ProgramDetail>(programPath(programId)),
  })

export const programMembersQuery = (programId: string) =>
  queryOptions({
    queryKey: studioKeys.programMembers(programId),
    queryFn: () => api.get<{ members: ProgramMember[] }>(`${programPath(programId)}/members`),
  })
