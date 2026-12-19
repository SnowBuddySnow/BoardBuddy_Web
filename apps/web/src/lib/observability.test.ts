import { beforeEach, describe, expect, it, vi } from 'vitest'

const init = vi.fn()
const sentryCaptureException = vi.fn()
vi.mock('@sentry/react', () => ({ init, captureException: sentryCaptureException }))

describe('initializeObservability', () => {
  beforeEach(() => {
    vi.resetModules()
    init.mockReset()
    sentryCaptureException.mockReset()
    vi.stubGlobal('__APP_VERSION__', '1.0.0+abcdef0')
    vi.stubEnv('VITE_GLITCHTIP_DSN', '')
    vi.stubEnv('VITE_OBSERVABILITY_ENVIRONMENT', '')
  })

  it('does not initialize without a DSN and keeps captureException as a no-op', async () => {
    const { initializeObservability, captureException } = await import('./observability')

    expect(initializeObservability()).toBe(false)
    expect(init).not.toHaveBeenCalled()

    captureException(new Error('ignored before init'), { boundary: 'page', view: 'home' })
    expect(sentryCaptureException).not.toHaveBeenCalled()
  })

  it('removes identity and request details before sending', async () => {
    vi.stubEnv('VITE_GLITCHTIP_DSN', 'https://public@example.test/1')
    vi.stubEnv('VITE_OBSERVABILITY_ENVIRONMENT', 'staging')
    const { initializeObservability } = await import('./observability')

    expect(initializeObservability()).toBe(true)
    const options = init.mock.calls[0][0]
    expect(options.tracesSampleRate).toBe(0)
    const sanitized = options.beforeSend({
      user: { id: '42', email: 'person@example.test' },
      request: {
        url: 'https://stg.boardbuddy.kr/callback?code=secret#fragment',
        headers: { Authorization: 'Bearer secret' },
        cookies: { session: 'secret' },
        data: 'private',
        query_string: 'code=secret',
      },
    })

    expect(sanitized.user).toBeUndefined()
    expect(sanitized.request).toEqual({
      url: 'https://stg.boardbuddy.kr/callback',
      headers: undefined,
      cookies: undefined,
      data: undefined,
      query_string: undefined,
    })
  })

  it('captures exceptions with only safe non-PII tags after initialization', async () => {
    vi.stubEnv('VITE_GLITCHTIP_DSN', 'https://public@example.test/1')
    vi.stubEnv('VITE_OBSERVABILITY_ENVIRONMENT', 'staging')
    const { initializeObservability, captureException } = await import('./observability')

    expect(initializeObservability()).toBe(true)

    const error = new Error('render failed')
    captureException(error, {
      boundary: ' page ',
      view: ' my_reservations ',
      ...({ email: 'secret@example.test' } as Record<string, string>),
    })
    expect(sentryCaptureException).toHaveBeenCalledWith(error, {
      tags: { boundary: 'page', view: 'my_reservations' },
    })

    sentryCaptureException.mockReset()
    captureException(error, { boundary: '   ', view: '' })
    expect(sentryCaptureException).toHaveBeenCalledWith(error, undefined)
  })
})
