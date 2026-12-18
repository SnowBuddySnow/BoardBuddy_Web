// Platform-neutral code shared by apps/web and apps/mobile. Import modules by path,
// for example `@boardbuddy/shared/services/seasonStays`; this entry exposes the platform binding.
export { configurePlatform, platform, publicApiBaseUrl } from './platform';
export type { Platform, PlatformStorage } from './platform';
