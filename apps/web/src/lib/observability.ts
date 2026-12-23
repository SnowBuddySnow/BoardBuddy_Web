import * as Sentry from '@sentry/react'

const MAX_TAG_LENGTH = 64
const REDACTED_EXCEPTION_VALUE = '[redacted]'
const EXTERNAL_STACK_FILENAME = '<external>'
const SAFE_TAG_VALUE = /^[A-Za-z0-9_.:/-]{1,64}$/
const SAFE_ERROR_TYPE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/
const SAFE_FUNCTION_NAME = /^[A-Za-z_$][A-Za-z0-9_$.<>[\]]{0,119}$/
const TRUSTED_VITE_ASSET_PATH = /^\/assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{8,}\.(?:js|mjs|cjs)$/
const TRUSTED_ROOT_ENTRY_PATH = /^\/(?:index|main|app|entry|vendor)\.(?:js|mjs|cjs)$/
const TRUSTED_SRC_DEV_PATH = /^\/src\/(?:[a-z][a-z0-9._-]*\/)*[A-Za-z0-9._-]+\.(?:ts|tsx|js|jsx|mjs|cjs)$/

/**
 * Strict allowlist of static BoardBuddy web/API route segments (lowercase kebab-case).
 * Every segment not in this set is replaced by `:param` by default so unknown routes,
 * user handles, invitation tokens, or opaque keys can never leak into GlitchTip.
 */
const ALLOWED_PATH_SEGMENTS = new Set([
  'api',
  'crews',
  'season-house',
  'season-stays',
  'season-house-invitations',
  'season-guests',
  'reservations',
  'events',
  'public',
  'auth',
  'accounts',
  'notifications',
  'passes',
  'pass',
  'gifts',
  'preview',
  'accept',
  'decline',
  'lookup',
  'availability',
  'admission',
  'guest-season',
  'operations',
  'health',
  'flags',
  'feature-flags',
  'app-config',
  'schools',
  'members',
  'invitations',
  'applications',
  'my-applications',
  'discover',
  'calendar',
  'dashboard',
  'admin',
  'operator',
  'me',
  'login',
  'logout',
  'social',
  'kakao',
  'consents',
  'responses',
  'draft',
  'join',
  'cancel',
  'payment-info',
  'page',
  'days',
  'waitlist',
  'verify',
  'confirm',
  'status',
  'unread',
  'read-all',
  'devices',
  'settings',
  'summary',
  'count',
  'active',
  'current',
  'list',
  'search',
  'stats',
  'school-email-verifications',
  'activate',
  'signup-audits',
  'profile-type',
  'phone-sharing',
  'native-handoff',
])

const ALLOWED_BREADCRUMB_CATEGORIES = new Set(['navigation', 'fetch', 'xhr'])

let observabilityInitialized = false

export interface ObservabilityContext {
  boundary?: string
  view?: string
}

const sanitizeTag = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim()
  if (!trimmed) return undefined
  const bounded = trimmed.slice(0, MAX_TAG_LENGTH)
  return SAFE_TAG_VALUE.test(bounded) ? bounded : undefined
}

const sanitizePathSegments = (pathname: string): string => {
  const rawSegments = pathname.split('/').filter(Boolean)
  if (rawSegments.length === 0) return '/'

  const sanitized = rawSegments.map((segment) =>
    ALLOWED_PATH_SEGMENTS.has(segment) ? segment : ':param',
  )
  return `/${sanitized.join('/')}`
}

export const sanitizeUrlToPathTemplate = (value: string | undefined): string | undefined => {
  if (!value) return undefined
  const withoutQueryOrHash = value.trim().split(/[?#]/, 1)[0]
  if (!withoutQueryOrHash) return undefined

  try {
    const parsed = new URL(withoutQueryOrHash, 'https://placeholder.invalid')
    return sanitizePathSegments(parsed.pathname)
  } catch {
    return sanitizePathSegments(withoutQueryOrHash)
  }
}

const sanitizeStackFilename = (value: string | undefined): string | undefined => {
  if (!value) return undefined
  const withoutQueryOrHash = value.trim().split(/[?#]/, 1)[0]
  if (!withoutQueryOrHash || withoutQueryOrHash.includes('..')) return EXTERNAL_STACK_FILENAME

  let pathname: string
  if (withoutQueryOrHash.startsWith('/') && !withoutQueryOrHash.startsWith('//')) {
    pathname = withoutQueryOrHash
  } else {
    try {
      const parsed = new URL(withoutQueryOrHash)
      const currentOrigin = globalThis.window?.location?.origin
      if (!currentOrigin || currentOrigin === 'null' || parsed.origin !== currentOrigin) {
        return EXTERNAL_STACK_FILENAME
      }
      pathname = parsed.pathname
    } catch {
      return EXTERNAL_STACK_FILENAME
    }
  }

  if (pathname.includes('..')) return EXTERNAL_STACK_FILENAME
  if (
    TRUSTED_VITE_ASSET_PATH.test(pathname) ||
    TRUSTED_ROOT_ENTRY_PATH.test(pathname) ||
    (import.meta.env.DEV && TRUSTED_SRC_DEV_PATH.test(pathname))
  ) {
    return pathname
  }

  return EXTERNAL_STACK_FILENAME
}

const sanitizeFunctionName = (value: string | undefined): string | undefined => {
  if (!value) return undefined
  const trimmed = value.trim()
  return SAFE_FUNCTION_NAME.test(trimmed) ? trimmed : '<anonymous>'
}

const sanitizeErrorType = (value: string | undefined): string => {
  const trimmed = value?.trim()
  return trimmed && SAFE_ERROR_TYPE.test(trimmed) ? trimmed : 'Error'
}

export const sanitizeBreadcrumb = (breadcrumb: Sentry.Breadcrumb): Sentry.Breadcrumb | null => {
  const category = breadcrumb.category?.toLowerCase() ?? ''
  const type = breadcrumb.type?.toLowerCase() ?? ''

  if (category === 'console' || type === 'console') return null
  if (category === 'ui.input' || category.startsWith('ui.')) return null
  if (!ALLOWED_BREADCRUMB_CATEGORIES.has(category)) return null

  const rawData = breadcrumb.data ?? {}
  const data: Record<string, string | number> = {}

  if (category === 'navigation') {
    if (typeof rawData.from === 'string') {
      const from = sanitizeUrlToPathTemplate(rawData.from)
      if (from) data.from = from
    }
    if (typeof rawData.to === 'string') {
      const to = sanitizeUrlToPathTemplate(rawData.to)
      if (to) data.to = to
    }
  } else {
    if (typeof rawData.method === 'string' && /^[A-Z]{2,10}$/.test(rawData.method.trim().toUpperCase())) {
      data.method = rawData.method.trim().toUpperCase()
    }
    if (typeof rawData.status_code === 'number' && Number.isFinite(rawData.status_code)) {
      data.status_code = rawData.status_code
    }
    if (typeof rawData.url === 'string') {
      const url = sanitizeUrlToPathTemplate(rawData.url)
      if (url) data.url = url
    }
  }

  return {
    type: breadcrumb.type,
    category,
    level: breadcrumb.level,
    timestamp: breadcrumb.timestamp,
    ...(Object.keys(data).length > 0 ? { data } : {}),
  }
}

const sanitizeContexts = (contexts: Sentry.Contexts | undefined): Sentry.Contexts | undefined => {
  if (!contexts) return undefined
  const sanitized: Sentry.Contexts = {}

  const browser = contexts.browser
  if (browser && typeof browser === 'object') {
    const safeBrowser: Record<string, string> = {}
    if (typeof browser.name === 'string') safeBrowser.name = browser.name.slice(0, 64)
    if (typeof browser.version === 'string') safeBrowser.version = browser.version.slice(0, 32)
    if (Object.keys(safeBrowser).length > 0) sanitized.browser = safeBrowser
  }

  const os = contexts.os
  if (os && typeof os === 'object') {
    const safeOs: Record<string, string> = {}
    if (typeof os.name === 'string') safeOs.name = os.name.slice(0, 64)
    if (typeof os.version === 'string') safeOs.version = os.version.slice(0, 32)
    if (Object.keys(safeOs).length > 0) sanitized.os = safeOs
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined
}

const sanitizeTags = (tags: Sentry.ErrorEvent['tags']): Record<string, string> | undefined => {
  if (!tags) return undefined
  const sanitized: Record<string, string> = {}
  const boundary = typeof tags.boundary === 'string' ? sanitizeTag(tags.boundary) : undefined
  const view = typeof tags.view === 'string' ? sanitizeTag(tags.view) : undefined
  if (boundary) sanitized.boundary = boundary
  if (view) sanitized.view = view
  return Object.keys(sanitized).length > 0 ? sanitized : undefined
}

const hasMultilineErrorMessage = (
  event: Sentry.ErrorEvent,
  hint?: Sentry.EventHint,
): boolean => {
  const original = hint?.originalException
  if (original && typeof original === 'object' && 'message' in original) {
    const message = (original as { message?: unknown }).message
    if (typeof message === 'string' && /[\r\n]/.test(message)) {
      return true
    }
  }
  if (
    event.exception?.values?.some(
      (item) => typeof item.value === 'string' && /[\r\n]/.test(item.value),
    )
  ) {
    return true
  }
  return false
}

const sanitizeExceptions = (
  exception: Sentry.ErrorEvent['exception'],
  stripFrameFunctions: boolean,
): Sentry.ErrorEvent['exception'] | undefined => {
  if (!exception?.values || exception.values.length === 0) return undefined

  return {
    values: exception.values.map((item) => {
      const frames = stripFrameFunctions
        ? undefined
        : item.stacktrace?.frames?.map((frame) => {
            const filename = frame.filename ? sanitizeStackFilename(frame.filename) : undefined
            const isTrustedFilename = filename !== undefined && filename !== EXTERNAL_STACK_FILENAME
            const safeFunction =
              isTrustedFilename && frame.function
                ? sanitizeFunctionName(frame.function)
                : undefined

            return {
              ...(filename ? { filename } : {}),
              ...(safeFunction ? { function: safeFunction } : {}),
              ...(typeof frame.lineno === 'number' ? { lineno: frame.lineno } : {}),
              ...(typeof frame.colno === 'number' ? { colno: frame.colno } : {}),
              ...(typeof frame.in_app === 'boolean' ? { in_app: frame.in_app } : {}),
            }
          })

      return {
        type: sanitizeErrorType(item.type),
        value: REDACTED_EXCEPTION_VALUE,
        ...(item.mechanism
          ? {
              mechanism: {
                type: typeof item.mechanism.type === 'string' ? item.mechanism.type.slice(0, 40) : 'generic',
                handled: typeof item.mechanism.handled === 'boolean' ? item.mechanism.handled : true,
              },
            }
          : {}),
        ...(frames && frames.length > 0 ? { stacktrace: { frames } } : {}),
      }
    }),
  }
}

export const sanitizeEvent = (
  event: Sentry.ErrorEvent,
  hint?: Sentry.EventHint,
): Sentry.ErrorEvent => {
  const sanitizedRequestUrl = sanitizeUrlToPathTemplate(event.request?.url)
  const sanitizedBreadcrumbs = event.breadcrumbs
    ?.map((crumb) => sanitizeBreadcrumb(crumb))
    .filter((crumb): crumb is Sentry.Breadcrumb => crumb !== null)
  const sanitizedTags = sanitizeTags(event.tags)
  const sanitizedContexts = sanitizeContexts(event.contexts)
  const stripFrameFunctions = hasMultilineErrorMessage(event, hint)
  const sanitizedException = sanitizeExceptions(event.exception, stripFrameFunctions)

  return {
    ...(event.event_id ? { event_id: event.event_id } : {}),
    ...(typeof event.timestamp === 'number' ? { timestamp: event.timestamp } : {}),
    ...(event.platform ? { platform: event.platform } : {}),
    ...(event.level ? { level: event.level } : {}),
    ...(event.environment ? { environment: event.environment } : {}),
    ...(event.release ? { release: event.release } : {}),
    ...(event.sdk ? { sdk: event.sdk } : {}),
    type: event.type,
    ...(sanitizedTags ? { tags: sanitizedTags } : {}),
    ...(sanitizedRequestUrl ? { request: { url: sanitizedRequestUrl } } : {}),
    ...(sanitizedException ? { exception: sanitizedException } : {}),
    ...(sanitizedBreadcrumbs && sanitizedBreadcrumbs.length > 0
      ? { breadcrumbs: sanitizedBreadcrumbs }
      : {}),
    ...(sanitizedContexts ? { contexts: sanitizedContexts } : {}),
  }
}

export const initializeObservability = (): boolean => {
  const dsn = import.meta.env.VITE_GLITCHTIP_DSN
  const environment = import.meta.env.VITE_OBSERVABILITY_ENVIRONMENT
  if (!dsn || !environment) {
    observabilityInitialized = false
    return false
  }

  Sentry.init({
    dsn,
    environment,
    release: `boardbuddy-web@${__APP_VERSION__}`,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    maxBreadcrumbs: 50,
    integrations: [Sentry.breadcrumbsIntegration({ console: false, dom: false })],
    beforeSend(event, hint) {
      return sanitizeEvent(event, hint)
    },
    beforeBreadcrumb(breadcrumb) {
      return sanitizeBreadcrumb(breadcrumb)
    },
  })
  observabilityInitialized = true
  return true
}

export const captureException = (error: unknown, context?: ObservabilityContext): void => {
  if (!observabilityInitialized) return
  const tags: Record<string, string> = {}
  const boundary = sanitizeTag(context?.boundary)
  const view = sanitizeTag(context?.view)
  if (boundary) tags.boundary = boundary
  if (view) tags.view = view
  Sentry.captureException(error, Object.keys(tags).length > 0 ? { tags } : undefined)
}

export { Sentry }
