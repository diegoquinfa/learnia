import { env } from 'cloudflare:workers'
import { api as worker, type ApiBindings } from '@learnia/api'
import { ERROR_CODES, type ErrorCode, type ErrorParams } from '@learnia/domain'
import { translateError } from '@learnia/i18n'
import { m } from '@learnia/i18n/messages'
import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { getLocale } from '../i18n/locale'

export class ApiError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly params?: ErrorParams

  constructor(code: ErrorCode, status: number, params?: ErrorParams) {
    // SSR serialization keeps only `message`, so the code travels there too.
    super(code)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.params = params
  }
}

// On the server the API runs in this same Worker: call it in process with the visitor's cookies.
const send = createIsomorphicFn()
  .server(async (path: string, init: RequestInit): Promise<Response> => {
    const incoming = getRequest()
    const headers = new Headers(init.headers)
    for (const name of ['cookie', 'accept-language']) {
      const value = incoming.headers.get(name)
      if (value) headers.set(name, value)
    }
    return worker.fetch(
      new Request(new URL(path, incoming.url), { ...init, headers }),
      env as ApiBindings,
    )
  })
  .client((path: string, init: RequestInit): Promise<Response> => fetch(path, init))

function toErrorCode(value: unknown): ErrorCode {
  return typeof value === 'string' && Object.hasOwn(ERROR_CODES, value)
    ? (value as ErrorCode)
    : ERROR_CODES.INTERNAL_ERROR
}

async function request<T>(
  method: string,
  path: `/${string}`,
  body?: unknown,
): Promise<T> {
  const response = await send(`/api${path}`, {
    method,
    headers:
      body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.ok) return (await response.json()) as T

  const payload = (await response.json().catch(() => null)) as {
    error?: { code?: string; params?: ErrorParams }
  } | null
  // Request validation answers 400 without the error envelope.
  const code =
    payload?.error?.code ??
    (response.status === 400 ? ERROR_CODES.VALIDATION_ERROR : undefined)
  throw new ApiError(toErrorCode(code), response.status, payload?.error?.params)
}

/** Paths are relative to `/api`. Pass the response type: `api.get<MyCourses>('/courses')`. */
export const api = {
  get: <T>(path: `/${string}`) => request<T>('GET', path),
  post: <T>(path: `/${string}`, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: `/${string}`, body?: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: `/${string}`, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T>(path: `/${string}`) => request<T>('DELETE', path),
}

/** Text for any thrown error, in the active locale. Never shows the server's `message`. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    return translateError(error.code, error.params, getLocale())
  }
  if (error instanceof TypeError) return m.common_error_network()
  const code = error instanceof Error ? error.message : undefined
  return translateError(toErrorCode(code), undefined, getLocale())
}
