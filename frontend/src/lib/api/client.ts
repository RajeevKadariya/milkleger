import {
  accessToken,
  clearSession,
  refreshToken,
  setSession,
  type TokenResponse,
} from '@/lib/auth/session'

const BASE = import.meta.env.VITE_API_BASE ?? '/api/v1'

export interface ApiErrorBody {
  detail?: string
  code?: string
  details?: unknown
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details?: unknown
  readonly fieldErrors?: Record<string, string>

  constructor(message: string, status: number, body?: ApiErrorBody) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = body?.code
    this.details = body?.details
    this.fieldErrors = extractFieldErrors(body?.details)
  }

  get isNetwork() {
    return this.status === 0
  }
  get isUnauthorized() {
    return this.status === 401
  }
  get isForbidden() {
    return this.status === 403
  }
}

function extractFieldErrors(details: unknown): Record<string, string> | undefined {
  if (!details || typeof details !== 'object') return undefined
  const errors = (details as { errors?: unknown }).errors
  if (!Array.isArray(errors)) return undefined
  const out: Record<string, string> = {}
  for (const e of errors) {
    if (e && typeof e === 'object') {
      const field = String((e as { field?: unknown }).field ?? '')
      const message = String((e as { message?: unknown }).message ?? '')
      if (field) out[field] = message
    }
  }
  return Object.keys(out).length ? out : undefined
}

export type QueryValue = string | number | boolean | null | undefined | (string | number)[]

export function buildQuery(query?: Record<string, QueryValue>): string {
  if (!query) return ''
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      if (value.length) params.set(key, value.join(','))
    } else {
      params.set(key, String(value))
    }
  }
  const s = params.toString()
  return s ? `?${s}` : ''
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, QueryValue>
  signal?: AbortSignal
  skipAuth?: boolean
}

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204) return null
  const text = await res.text()
  if (!text) return null
  const contentType = res.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  return text
}

/**
 * The Vite dev proxy answers 502/503/504 with an *empty* body when it cannot reach
 * the backend, which would otherwise surface as a bare "Request failed (502)".
 * Give the user an actionable message instead.
 */
function defaultErrorMessage(status: number): string {
  if (status === 502 || status === 503 || status === 504) {
    return (
      'Cannot reach the API server. Make sure the backend is running on ' +
      'http://127.0.0.1:8010 and that DATABASE_URL is set.'
    )
  }
  return `Request failed (${status})`
}

async function rawRequest(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (!options.skipAuth) {
    const token = accessToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  try {
    return await fetch(`${BASE}${path}${buildQuery(options.query)}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    throw new ApiError(
      'Unable to reach the API server. Check that the backend is running on http://127.0.0.1:8010.',
      0,
    )
  }
}

let refreshInFlight: Promise<boolean> | null = null

async function tryRefresh(): Promise<boolean> {
  const token = refreshToken()
  if (!token) return false
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${BASE}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ refresh_token: token }),
        })
        if (!res.ok) return false
        const data = (await res.json()) as TokenResponse
        setSession(data)
        return true
      } catch {
        return false
      } finally {
        refreshInFlight = null
      }
    })()
  }
  return refreshInFlight
}

/** Perform an API call, transparently refreshing the access token once on 401. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let res = await rawRequest(path, options)

  if (res.status === 401 && !options.skipAuth) {
    const refreshed = await tryRefresh()
    if (refreshed) {
      res = await rawRequest(path, options)
    } else {
      clearSession()
    }
  }

  const body = await parseBody(res)

  if (!res.ok) {
    const errorBody = (body ?? {}) as ApiErrorBody
    const detail = typeof errorBody.detail === 'string' ? errorBody.detail : ''
    throw new ApiError(detail || defaultErrorMessage(res.status), res.status, errorBody)
  }

  return body as T
}

export const api = {
  get: <T>(path: string, query?: Record<string, QueryValue>, signal?: AbortSignal) =>
    apiRequest<T>(path, { method: 'GET', query, signal }),
  post: <T>(path: string, body?: unknown, query?: Record<string, QueryValue>) =>
    apiRequest<T>(path, { method: 'POST', body, query }),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) => apiRequest<T>(path, { method: 'PUT', body }),
  delete: <T>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
}

export interface DownloadResult {
  blob: Blob
  /** Filename advertised by the server (`Content-Disposition`), if any. */
  filename: string | null
}

function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(header)
  return match ? decodeURIComponent(match[1]) : null
}

/**
 * Authenticated binary download. Mirrors `apiRequest`'s 401-refresh behaviour
 * but returns a `Blob` plus the server-suggested filename instead of parsing
 * the body as JSON.
 */
export async function apiDownload(
  path: string,
  query?: Record<string, QueryValue>,
): Promise<DownloadResult> {
  const url = `${BASE}${path}${buildQuery(query)}`
  const headers: Record<string, string> = { Accept: '*/*' }
  const token = accessToken()
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(url, { headers })
  } catch {
    throw new ApiError(
      'Unable to reach the API server. Check that the backend is running on http://127.0.0.1:8010.',
      0,
    )
  }

  if (res.status === 401) {
    const refreshed = await tryRefresh()
    if (refreshed) {
      const next = accessToken()
      if (next) headers.Authorization = `Bearer ${next}`
      res = await fetch(url, { headers })
    } else {
      clearSession()
    }
  }

  if (!res.ok) {
    const body = await parseBody(res)
    const errorBody = (body ?? {}) as ApiErrorBody
    const detail = typeof errorBody.detail === 'string' ? errorBody.detail : ''
    throw new ApiError(detail || defaultErrorMessage(res.status), res.status, errorBody)
  }

  return { blob: await res.blob(), filename: filenameFromDisposition(res.headers.get('content-disposition')) }
}
