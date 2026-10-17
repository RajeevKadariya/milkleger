import { afterEach, describe, expect, it, vi } from 'vitest'

import { apiRequest } from '@/lib/api/client'

/** Minimal Response stand-in so the test does not depend on a global constructor. */
function mockResponse(status: number, body = '', contentType = 'text/plain'): Response {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      get: (key: string) => (key.toLowerCase() === 'content-type' ? contentType : null),
    },
    text: async () => body,
  } as unknown as Response
}

describe('apiRequest error mapping', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('explains an unreachable backend when the proxy answers 502 with an empty body', async () => {
    // This is exactly what the Vite dev proxy returns when uvicorn is not running.
    vi.stubGlobal('fetch', vi.fn(async () => mockResponse(502)))

    await expect(apiRequest('/auth/login', { method: 'POST', body: {} })).rejects.toThrow(
      /Cannot reach the API server/,
    )
  })

  it('surfaces the backend error detail verbatim', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        mockResponse(400, JSON.stringify({ detail: 'Incorrect email or password' }), 'application/json'),
      ),
    )

    await expect(apiRequest('/auth/login', { method: 'POST', body: {} })).rejects.toThrow(
      'Incorrect email or password',
    )
  })
})
