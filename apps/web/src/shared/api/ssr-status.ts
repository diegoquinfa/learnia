import type { AnyRouter } from '@tanstack/react-router'
import { createIsomorphicFn } from '@tanstack/react-start'
import { setResponseStatus } from '@tanstack/react-start/server'
import { ApiError } from './client'

/** The router answers 500 for any loader error; a 403 or 404 from the API keeps its status. */
export const followApiErrorStatus = createIsomorphicFn()
  .server((router: AnyRouter) => {
    const failed = router.state.matches.find((match) => match.status === 'error')
    if (failed?.error instanceof ApiError) setResponseStatus(failed.error.status)
  })
  .client(() => {})
