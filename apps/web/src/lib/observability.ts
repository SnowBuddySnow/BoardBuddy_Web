import * as Sentry from '@sentry/react'

const MAX_TAG_LENGTH = 64
let observabilityInitialized = false

export interface ObservabilityContext {
  boundary?: string
  view?: string
}

const sanitizeTag = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim()
  return trimmed ? trimmed.slice(0, MAX_TAG_LENGTH) : undefined
}

const stripQueryAndFragment = (value: string | undefined): string | undefined => {
  if (!value) return value
  try {
    const url = new URL(value, window.location.origin)
    url.search = ''
    url.hash = ''
    return url.toString()
  } catch {
    return value.split(/[?#]/, 1)[0]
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
    beforeSend(event) {
      return {
        ...event,
        user: undefined,
        request: event.request
          ? {
              ...event.request,
              cookies: undefined,
              data: undefined,
              headers: undefined,
              query_string: undefined,
              url: stripQueryAndFragment(event.request.url),
            }
          : undefined,
      }
    },
    beforeBreadcrumb(breadcrumb) {
      if (!breadcrumb.data) return breadcrumb
      const sanitizedData = { ...breadcrumb.data }
      if (typeof sanitizedData.url === 'string') {
        sanitizedData.url = stripQueryAndFragment(sanitizedData.url)
      }
      delete sanitizedData.request_body
      delete sanitizedData.response_body
      return { ...breadcrumb, data: sanitizedData }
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
