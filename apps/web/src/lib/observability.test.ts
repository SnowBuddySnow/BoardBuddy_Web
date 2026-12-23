import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const init = vi.fn()
const sentryCaptureException = vi.fn()
const breadcrumbsIntegration = vi.fn((options?: Record<string, unknown>) => ({
  name: 'Breadcrumbs',
  options,
}))
vi.mock('@sentry/react', () => ({
  init,
  captureException: sentryCaptureException,
  breadcrumbsIntegration,
}))

describe('initializeObservability', () => {
  beforeEach(() => {
    vi.resetModules()
    init.mockReset()
    sentryCaptureException.mockReset()
    breadcrumbsIntegration.mockClear()
    vi.stubGlobal('__APP_VERSION__', '1.0.0+abcdef0')
    vi.stubGlobal('window', { location: { origin: 'https://stg.boardbuddy.kr' } })
    vi.stubEnv('VITE_GLITCHTIP_DSN', '')
    vi.stubEnv('VITE_OBSERVABILITY_ENVIRONMENT', '')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('does not initialize without a DSN and keeps captureException as a no-op', async () => {
    const { initializeObservability, captureException } = await import('./observability')

    expect(initializeObservability()).toBe(false)
    expect(init).not.toHaveBeenCalled()

    captureException(new Error('ignored before init'), { boundary: 'page', view: 'home' })
    expect(sentryCaptureException).not.toHaveBeenCalled()
  })

  it('disables console and DOM automatic breadcrumbs via Sentry.breadcrumbsIntegration', async () => {
    vi.stubEnv('VITE_GLITCHTIP_DSN', 'https://public@example.test/1')
    vi.stubEnv('VITE_OBSERVABILITY_ENVIRONMENT', 'staging')
    const { initializeObservability } = await import('./observability')

    expect(initializeObservability()).toBe(true)
    expect(breadcrumbsIntegration).toHaveBeenCalledWith({ console: false, dom: false })
    const options = init.mock.calls[0][0]
    expect(options.tracesSampleRate).toBe(0)
    expect(options.sendDefaultPii).toBe(false)
    expect(options.integrations).toEqual([{ name: 'Breadcrumbs', options: { console: false, dom: false } }])
  })

  it('drops console and ui.input breadcrumbs and sanitizes navigation/fetch/xhr URLs', async () => {
    vi.stubEnv('VITE_GLITCHTIP_DSN', 'https://public@example.test/1')
    vi.stubEnv('VITE_OBSERVABILITY_ENVIRONMENT', 'staging')
    const { initializeObservability } = await import('./observability')

    expect(initializeObservability()).toBe(true)
    const { beforeBreadcrumb } = init.mock.calls[0][0]

    expect(
      beforeBreadcrumb({
        category: 'console',
        message: 'Logged rider@example.com and 010-1234-5678',
      }),
    ).toBeNull()

    expect(
      beforeBreadcrumb({
        category: 'ui.input',
        message: 'input#phone[value="010-1234-5678"]',
      }),
    ).toBeNull()

    expect(
      beforeBreadcrumb({
        category: 'ui.click',
        message: 'button.submit',
      }),
    ).toBeNull()

    expect(
      beforeBreadcrumb({
        type: 'navigation',
        category: 'navigation',
        data: {
          from: 'https://stg.boardbuddy.kr/guest-season/tok-secret?email=rider@example.com#guestInvite=tok-hash',
          to: '/api/season-house-invitations/tok-secret/preview?code=secret',
          extraSecret: 'must-not-appear',
        },
      }),
    ).toEqual({
      type: 'navigation',
      category: 'navigation',
      level: undefined,
      timestamp: undefined,
      data: {
        from: '/guest-season/:param',
        to: '/api/season-house-invitations/:param/preview',
      },
    })

    expect(
      beforeBreadcrumb({
        type: 'http',
        category: 'fetch',
        data: {
          method: 'post',
          status_code: 500,
          url: 'https://api-stg.boardbuddy.kr/api/season-house-invitations/tok-secret/preview?phone=010-1234-5678',
          request_body: '{"phone":"010-1234-5678"}',
          response_body: '{"email":"rider@example.com"}',
        },
      }),
    ).toEqual({
      type: 'http',
      category: 'fetch',
      level: undefined,
      timestamp: undefined,
      data: {
        method: 'POST',
        status_code: 500,
        url: '/api/season-house-invitations/:param/preview',
      },
    })
  })

  it('constructs a strictly allowlisted zero-PII serialized event in beforeSend', async () => {
    vi.stubEnv('VITE_GLITCHTIP_DSN', 'https://public@example.test/1')
    vi.stubEnv('VITE_OBSERVABILITY_ENVIRONMENT', 'staging')
    const { initializeObservability } = await import('./observability')

    expect(initializeObservability()).toBe(true)
    const { beforeSend } = init.mock.calls[0][0]

    const sanitized = beforeSend({
      event_id: 'abc123',
      level: 'error',
      environment: 'staging',
      release: 'boardbuddy-web@1.0.0+abcdef0',
      message: 'Raw message with synthetic@example.test and 070-0000-0000',
      user: { id: '42', email: 'person@example.test', ip_address: '203.0.113.10' },
      extra: { payload: '{"bookingToken":"synthetic-value"}', email: 'extra@example.test' },
      tags: {
        boundary: 'page',
        view: 'guest_season',
        email: 'tag-leak@example.test',
        token: 'tok-secret',
      },
      contexts: {
        browser: { name: 'Chrome', version: '130.0', extraPii: 'person@example.test' },
        os: { name: 'macOS', version: '15.0' },
        trace: { data: { url: '/guest-season/tok-secret?code=1' } },
        user_session: { phone: '010-1234-5678' },
      },
      request: {
        url: 'https://stg.boardbuddy.kr/api/season-house-invitations/tok-secret/preview?code=secret#fragment',
        headers: { Authorization: 'Bearer secret-jwt' },
        cookies: { session: 'cookie-secret' },
        data: 'private-body',
        query_string: 'code=secret',
      },
      breadcrumbs: [
        {
          category: 'console',
          message: 'console leak synthetic@example.test',
        },
        {
          category: 'ui.input',
          message: 'input leak 010-1234-5678',
        },
        {
          type: 'navigation',
          category: 'navigation',
          data: {
            from: '/guest-season/tok-secret?fromQuery=1#fromFrag',
            to: '/api/season-house-invitations/tok-secret/preview?toQuery=2#toFrag',
          },
        },
        {
          type: 'http',
          category: 'xhr',
          data: {
            method: 'GET',
            status_code: 500,
            url: 'https://api-stg.boardbuddy.kr/api/season-house-invitations/tok-secret/preview?token=xyz',
          },
        },
      ],
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Failed for synthetic@example.test on /guest-season/tok-secret with 070-0000-0000',
            stacktrace: {
              frames: [
                {
                  filename: 'https://stg.boardbuddy.kr/assets/index-DXgmINT-.js?token=leak#frag',
                  abs_path: 'https://stg.boardbuddy.kr/guest-season/tok-secret?abs=1',
                  function: 'renderGuestSeason',
                  lineno: 42,
                  colno: 11,
                  in_app: true,
                  vars: { email: 'frame-var@example.test' },
                },
                {
                  filename: 'https://stg.boardbuddy.kr/guest-season/tok-secret?inline=1#hash',
                  function: 'anonymous',
                  lineno: 1,
                  colno: 1,
                },
              ],
            },
          },
        ],
      },
    })

    const serialized = JSON.stringify(sanitized)
    const forbiddenFragments = [
      'synthetic@example.test',
      'person@example.test',
      'extra@example.test',
      'tag-leak@example.test',
      'frame-var@example.test',
      '070-0000-0000',
      '010-1234-5678',
      'tok-secret',
      'fromQuery',
      'fromFrag',
      'toQuery',
      'toFrag',
      'code=secret',
      'fragment',
      'secret-jwt',
      'cookie-secret',
      'private-body',
      'synthetic-value',
      'console leak',
      'input leak',
      '203.0.113.10',
    ]

    for (const fragment of forbiddenFragments) {
      expect(serialized).not.toContain(fragment)
    }

    expect(sanitized.user).toBeUndefined()
    expect(sanitized.extra).toBeUndefined()
    expect(sanitized.message).toBeUndefined()
    expect(sanitized.tags).toEqual({ boundary: 'page', view: 'guest_season' })
    expect(sanitized.request).toEqual({ url: '/api/season-house-invitations/:param/preview' })
    expect(sanitized.contexts).toEqual({
      browser: { name: 'Chrome', version: '130.0' },
      os: { name: 'macOS', version: '15.0' },
    })
    expect(sanitized.exception?.values?.[0]).toEqual({
      type: 'TypeError',
      value: '[redacted]',
      stacktrace: {
        frames: [
          {
            filename: '/assets/index-DXgmINT-.js',
            function: 'renderGuestSeason',
            lineno: 42,
            colno: 11,
            in_app: true,
          },
          {
            filename: '<external>',
            lineno: 1,
            colno: 1,
          },
        ],
      },
    })
    expect(sanitized.breadcrumbs).toEqual([
      {
        type: 'navigation',
        category: 'navigation',
        level: undefined,
        timestamp: undefined,
        data: {
          from: '/guest-season/:param',
          to: '/api/season-house-invitations/:param/preview',
        },
      },
      {
        type: 'http',
        category: 'xhr',
        level: undefined,
        timestamp: undefined,
        data: {
          method: 'GET',
          status_code: 500,
          url: '/api/season-house-invitations/:param/preview',
        },
      },
    ])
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

  it('replaces unknown route segments and untrusted stack filenames by default so arbitrary identifiers never leak', async () => {
    const { sanitizeEvent, sanitizeUrlToPathTemplate } = await import('./observability')

    expect(sanitizeUrlToPathTemplate('https://stg.boardbuddy.kr/booking/AliceKey')).toBe('/:param/:param')
    expect(sanitizeUrlToPathTemplate('/profile/AliceSmith?tab=private')).toBe('/:param/:param')

    const sanitized = sanitizeEvent({
      type: undefined,
      event_id: 'allowlist-check',
      level: 'error',
      request: {
        url: 'https://stg.boardbuddy.kr/booking/AliceKey?next=/profile/AliceSmith',
      },
      breadcrumbs: [
        {
          type: 'navigation',
          category: 'navigation',
          data: {
            from: '/booking/AliceKey',
            to: '/profile/AliceSmith',
          },
        },
        {
          type: 'http',
          category: 'fetch',
          data: {
            method: 'GET',
            status_code: 404,
            url: 'https://api-stg.boardbuddy.kr/profile/AliceSmith',
          },
        },
      ],
      exception: {
        values: [
          {
            type: 'Error',
            value: 'Failed for AliceKey / AliceSmith',
            stacktrace: {
              frames: [
                {
                  filename: 'https://stg.boardbuddy.kr/assets/index-DXgmINT-.js',
                  function: 'loadBooking',
                  lineno: 10,
                  colno: 2,
                },
                {
                  filename: 'https://stg.boardbuddy.kr/api/season-house-invitations/AliceKey.js',
                  function: 'inlineLoader',
                  lineno: 1,
                  colno: 1,
                },
                {
                  filename: 'https://stg.boardbuddy.kr/assets/../api/season-house-invitations/AliceSmith.js',
                  function: 'traversalAttempt',
                  lineno: 2,
                  colno: 2,
                },
              ],
            },
          },
        ],
      },
    })

    const serialized = JSON.stringify(sanitized)
    expect(serialized).not.toContain('AliceKey')
    expect(serialized).not.toContain('AliceSmith')
    expect(sanitized.request).toEqual({ url: '/:param/:param' })
    expect(sanitized.breadcrumbs).toEqual([
      {
        type: 'navigation',
        category: 'navigation',
        level: undefined,
        timestamp: undefined,
        data: {
          from: '/:param/:param',
          to: '/:param/:param',
        },
      },
      {
        type: 'http',
        category: 'fetch',
        level: undefined,
        timestamp: undefined,
        data: {
          method: 'GET',
          status_code: 404,
          url: '/:param/:param',
        },
      },
    ])
    expect(sanitized.exception?.values?.[0].stacktrace?.frames).toEqual([
      {
        filename: '/assets/index-DXgmINT-.js',
        function: 'loadBooking',
        lineno: 10,
        colno: 2,
      },
      {
        filename: '<external>',
        lineno: 1,
        colno: 1,
      },
      {
        filename: '<external>',
        lineno: 2,
        colno: 2,
      },
    ])
  })

  it('rejects cross-origin and unhashed asset filenames and strips spoofed frame functions from external or multiline-message errors', async () => {
    vi.stubEnv('VITE_GLITCHTIP_DSN', 'https://public@example.test/1')
    vi.stubEnv('VITE_OBSERVABILITY_ENVIRONMENT', 'staging')
    const { initializeObservability } = await import('./observability')

    expect(initializeObservability()).toBe(true)
    const { beforeSend } = init.mock.calls[0][0]

    // 1. Cross-origin /assets/AliceSmith.js, cross-origin hashed asset, same-origin unhashed asset, and relative trusted asset
    const originSanitized = beforeSend(
      {
        type: undefined,
        event_id: 'origin-check',
        level: 'error',
        exception: {
          values: [
            {
              type: 'Error',
              value: 'Single-line error',
              stacktrace: {
                frames: [
                  {
                    filename: 'https://other.example/assets/AliceSmith.js',
                    function: 'AliceKey',
                    lineno: 12,
                    colno: 3,
                    in_app: false,
                  },
                  {
                    filename: 'https://other.example/assets/index-DXgmINT-.js',
                    function: 'AliceKeyCrossOrigin',
                    lineno: 14,
                    colno: 4,
                    in_app: false,
                  },
                  {
                    filename: 'https://stg.boardbuddy.kr/assets/AliceSmith.js',
                    function: 'AliceKeyUnhashed',
                    lineno: 15,
                    colno: 5,
                    in_app: true,
                  },
                  {
                    filename: '/assets/index-DXgmINT-.js',
                    function: 'renderBooking',
                    lineno: 20,
                    colno: 6,
                    in_app: true,
                  },
                ],
              },
            },
          ],
        },
      },
      { originalException: new Error('Single-line error') },
    )

    const originSerialized = JSON.stringify(originSanitized)
    expect(originSerialized).not.toContain('AliceSmith')
    expect(originSerialized).not.toContain('AliceKey')
    expect(originSanitized.exception?.values?.[0].stacktrace?.frames).toEqual([
      { filename: '<external>', lineno: 12, colno: 3, in_app: false },
      { filename: '<external>', lineno: 14, colno: 4, in_app: false },
      { filename: '<external>', lineno: 15, colno: 5, in_app: true },
      { filename: '/assets/index-DXgmINT-.js', function: 'renderBooking', lineno: 20, colno: 6, in_app: true },
    ])

    // 2. Multiline Error message spoofing a same-origin frame function & hash-shaped filename
    const multilineError = new Error(
      'fail\n    at AliceKey (https://stg.boardbuddy.kr/assets/index-AliceSmith.js:10:2)\n    at devFn (/src/AliceSmith.tsx:12:3)',
    )
    const spoofedSanitized = beforeSend(
      {
        type: undefined,
        event_id: 'multiline-spoof-check',
        level: 'error',
        exception: {
          values: [
            {
              type: 'Error',
              value: multilineError.message,
              stacktrace: {
                frames: [
                  {
                    filename: 'https://stg.boardbuddy.kr/assets/index-AliceSmith.js',
                    function: 'AliceKey',
                    lineno: 10,
                    colno: 2,
                    in_app: true,
                  },
                  {
                    filename: '/src/AliceSmith.tsx',
                    function: 'devFn',
                    lineno: 12,
                    colno: 3,
                    in_app: true,
                  },
                ],
              },
            },
          ],
        },
      },
      { originalException: multilineError },
    )

    const spoofedSerialized = JSON.stringify(spoofedSanitized)
    expect(spoofedSerialized).not.toContain('AliceKey')
    expect(spoofedSerialized).not.toContain('AliceSmith')
    expect(spoofedSanitized.exception?.values?.[0].stacktrace).toBeUndefined()
  })
})
