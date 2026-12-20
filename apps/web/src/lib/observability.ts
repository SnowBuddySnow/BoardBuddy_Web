import * as Sentry from '@sentry/react'

const MAX_TAG_LENGTH = 64
const REDACTED_EXCEPTION_VALUE = '[redacted]'
const SAFE_TAG_VALUE = /^[A-Za-z0-9_.:/-]{1,64}$/
const SAFE_ERROR_TYPE = /^[A-Za-z][A-Za-z0-9_]{0,40}$/
const SAFE_FUNCTION_NAME = /^[A-Za-z0-9_$.<>[\] ]{1,120}$/
const UUID_SEGMENT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const NUMERIC_SEGMENT = /^\d+$/
const TOKEN_LIKE_SEGMENT = /^(?:tok|inv|token|key|code|secret)[-_].+$/i
const JWT_LIKE_SEGMENT = /^eyJ[A-Za-z0-9_-]{6,}/
const HEX_OR_OPAQUE_ID = /^[0-9a-f]{16,}$/i
const DIGIT_RUN = /\d{3,}/
const UNSAFE_SEGMENT_CHARS = /[^\x21-\x7E]|[@%=+]/
const ASSET_FILENAME = /\.(?:[cm]?js|jsx|ts|tsx|bundle)$/i

const TOKEN_ONLY_PARENTS = new Set([
  'season-house-invitations',
  'guest-invitations',
  'crew-invitations',
  'organizer-invitations',
  'invitations',
  'invite',
  'invites',
  'guest-season',
  'guest-access',
  'tokens',
  'token',
  'devices',
])

const PARAMETERIZED_PARENTS = new Set([
  'users',
  'crews',
  'events',
  'reservations',
  'members',
  'groups',
  'parties',
  'applications',
  'notifications',
  'schools',
  'passes',
  'stays',
])

const STATIC_SUBRESOURCES = new Set([
  'me',
  'preview',
  'new',
  'edit',
  'availability',
  'pass',
  'passes',
  'settings',
  'stats',
  'list',
  'search',
  'redeem',
  'config',
  'nonce',
  'callback',
  'public',
  'active',
  'current',
  'summary',
  'count',
  'unread',
  'read-all',
  'export',
  'delete',
  'cancel',
  'approve',
  'reject',
  'waitlist',
  'admission',
  'phone-sharing',
  'native-handoff',
  'days',
  'reservations',
  'members',
  'groups',
  'parties',
  'events',
  'invitations',
  'devices',
  'status',
  'verify',
  'confirm',
  'accept',
  'decline',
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

const isDynamicSegment = (segment: string, previousSegment: string | undefined): boolean => {
  const prevLower = previousSegment?.toLowerCase()
  if (prevLower && TOKEN_ONLY_PARENTS.has(prevLower)) return true
  if (prevLower && PARAMETERIZED_PARENTS.has(prevLower) && !STATIC_SUBRESOURCES.has(segment.toLowerCase())) {
    return true
  }
  if (NUMERIC_SEGMENT.test(segment)) return true
  if (UUID_SEGMENT.test(segment)) return true
  if (UNSAFE_SEGMENT_CHARS.test(segment)) return true
  if (TOKEN_LIKE_SEGMENT.test(segment)) return true
  if (JWT_LIKE_SEGMENT.test(segment)) return true
  if (HEX_OR_OPAQUE_ID.test(segment)) return true
  if (DIGIT_RUN.test(segment)) return true
  if (segment.length >= 24 && /[A-Z]/.test(segment) && /[a-z0-9]/.test(segment)) return true
  return false
}

const sanitizePathSegments = (pathname: string, preserveAssetBasename = false): string => {
  const rawSegments = pathname.split('/').filter(Boolean)
  if (rawSegments.length === 0) return '/'

  const sanitized: string[] = []
  for (let i = 0; i < rawSegments.length; i += 1) {
    const segment = rawSegments[i]
    const isLast = i === rawSegments.length - 1
    if (preserveAssetBasename && isLast && ASSET_FILENAME.test(segment) && !UNSAFE_SEGMENT_CHARS.test(segment)) {
      sanitized.push(segment)
      continue
    }
    const previous = i > 0 ? rawSegments[i - 1] : undefined
    sanitized.push(isDynamicSegment(segment, previous) ? ':param' : segment)
  }

  return `/${sanitized.join('/')}`
}

export const sanitizeUrlToPathTemplate = (value: string | undefined): string | undefined => {
  if (!value) return undefined
  const withoutQueryOrHash = value.trim().split(/[?#]/, 1)[0]
  if (!withoutQueryOrHash) return undefined

  try {
    const parsed = new URL(withoutQueryOrHash, 'https://placeholder.invalid')
    return sanitizePathSegments(parsed.pathname, false)
  } catch {
    return sanitizePathSegments(withoutQueryOrHash, false)
  }
}

const sanitizeStackFilename = (value: string | undefined): string | undefined => {
  if (!value) return undefined
  const withoutQueryOrHash = value.trim().split(/[?#]/, 1)[0]
  if (!withoutQueryOrHash) return undefined

  try {
    const parsed = new URL(withoutQueryOrHash, 'https://placeholder.invalid')
    return sanitizePathSegments(parsed.pathname, true)
  } catch {
    return sanitizePathSegments(withoutQueryOrHash, true)
  }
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

const sanitizeExceptions = (
  exception: Sentry.ErrorEvent['exception'],
): Sentry.ErrorEvent['exception'] | undefined => {
  if (!exception?.values || exception.values.length === 0) return undefined

  return {
    values: exception.values.map((item) => {
      const frames = item.stacktrace?.frames?.map((frame) => ({
        ...(frame.filename ? { filename: sanitizeStackFilename(frame.filename) } : {}),
        ...(frame.function ? { function: sanitizeFunctionName(frame.function) } : {}),
        ...(typeof frame.lineno === 'number' ? { lineno: frame.lineno } : {}),
        ...(typeof frame.colno === 'number' ? { colno: frame.colno } : {}),
        ...(typeof frame.in_app === 'boolean' ? { in_app: frame.in_app } : {}),
      }))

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

export const sanitizeEvent = (event: Sentry.ErrorEvent): Sentry.ErrorEvent => {
  const sanitizedRequestUrl = sanitizeUrlToPathTemplate(event.request?.url)
  const sanitizedBreadcrumbs = event.breadcrumbs
    ?.map((crumb) => sanitizeBreadcrumb(crumb))
    .filter((crumb): crumb is Sentry.Breadcrumb => crumb !== null)
  const sanitizedTags = sanitizeTags(event.tags)
  const sanitizedContexts = sanitizeContexts(event.contexts)
  const sanitizedException = sanitizeExceptions(event.exception)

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
    beforeSend(event) {
      return sanitizeEvent(event)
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
