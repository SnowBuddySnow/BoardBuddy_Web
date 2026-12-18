/// <reference types="vite/client" />

declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  readonly VITE_GLITCHTIP_DSN?: string;
  readonly VITE_OBSERVABILITY_ENVIRONMENT?: 'staging' | 'production';
  /** 'true' turns on events (lists, management, host groups); hidden for every role otherwise. */
  readonly VITE_EVENTS_ENABLED?: string;
  /** Sign in with Apple Services ID for this site. The Apple button also needs the apple-sign-in flag. */
  readonly VITE_APPLE_SERVICES_ID?: string;
  /** Return URL registered for the Services ID; defaults to this origin + '/'. */
  readonly VITE_APPLE_REDIRECT_URI?: string;
}
