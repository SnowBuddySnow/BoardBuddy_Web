export type OperatingMode = 'SEASON' | 'OFF_SEASON' | 'BOTH';

// Reopened for the reservation season; crew-level opening and server permissions still apply.
export const SEASON_HOUSE_RESERVATIONS_ENABLED: boolean = true;

const DEV_OPERATING_MODE_KEY = 'dev_operating_mode';

/**
 * Events (event lists, event management, host groups and their guides) stay hidden for every role until launch.
 * Turn them on per environment with VITE_EVENTS_ENABLED=true; the local test harness does this.
 * Read at call time so tests can switch it with vi.stubEnv.
 */
export const eventsEnabled = (): boolean => import.meta.env.VITE_EVENTS_ENABLED === 'true';

const envOverride = (
  import.meta.env.VITE_OPERATING_MODE_OVERRIDE
  || import.meta.env.VITE_OPERATING_SEASON_OVERRIDE
) as string | undefined;

const normalizeMode = (value?: string | null): OperatingMode | null => {
  if (value === 'SEASON' || value === 'OFF_SEASON' || value === 'BOTH') return value;

  // Keep the previous environment override values working during rollout.
  if (value === 'WINTER') return 'SEASON';
  if (value === 'TRANSITION') return 'BOTH';
  return null;
};

export const getOperatingMode = (date = new Date()): OperatingMode => {
  if (!SEASON_HOUSE_RESERVATIONS_ENABLED) return 'OFF_SEASON';
  if (import.meta.env.DEV) {
    const devOverride = normalizeMode(localStorage.getItem(DEV_OPERATING_MODE_KEY));
    if (devOverride) return devOverride;
  }

  const configuredMode = normalizeMode(envOverride);
  if (configuredMode) return configuredMode;

  const month = date.getMonth() + 1;
  // Season-house features follow the October–March reservation season.
  return month >= 10 || month <= 3 ? 'BOTH' : 'OFF_SEASON';
};

export const getOperatingFeatures = (mode: OperatingMode) => ({
  season: SEASON_HOUSE_RESERVATIONS_ENABLED && (mode === 'SEASON' || mode === 'BOTH'),
  // "offSeason" is the event feature set; it stays off until events launch.
  offSeason: eventsEnabled() && (!SEASON_HOUSE_RESERVATIONS_ENABLED || mode === 'OFF_SEASON' || mode === 'BOTH'),
});

export const operatingModeCopy: Record<OperatingMode, { label: string; description: string }> = {
  SEASON: {
    label: '시즌 운영',
    description: '시즌방과 예약 기능만 운영 중입니다.',
  },
  OFF_SEASON: {
    label: '오프시즌 운영',
    description: '이벤트 기능만 운영 중입니다.',
  },
  BOTH: {
    label: '시즌 · 오프시즌 동시 운영',
    description: '시즌방 예약과 이벤트를 함께 운영 중입니다.',
  },
};
