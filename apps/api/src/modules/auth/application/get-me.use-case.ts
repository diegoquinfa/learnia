import {
  computeUserCapabilities,
  type UserCapabilities,
} from '@learnia/domain'
import type { AuthUser } from '../domain/auth.policy'

export type MeResult = {
  user: AuthUser
  capabilities: UserCapabilities
}

export function getMeUseCase(params: {
  user: AuthUser
  hasUserAiConfig: boolean
  hasInstanceAiConfig: boolean
  hasEditableCourse?: boolean
}): MeResult {
  return {
    user: params.user,
    capabilities: computeUserCapabilities({
      instanceRole: params.user.instanceRole,
      hasInAppAi: params.hasUserAiConfig || params.hasInstanceAiConfig,
      hasEditableCourse: params.hasEditableCourse,
    }),
  }
}
