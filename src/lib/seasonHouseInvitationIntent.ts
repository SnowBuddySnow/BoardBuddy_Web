import type { SeasonHouseBadgeColor } from '../services/seasonHouse';

/** Tab-scoped season house invitation continuation intent (survives OAuth redirects, signup, reload, and retry). */
const KEY = 'bb.season-house-invitation.v1';
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
export const SEASON_HOUSE_INVITATION_CHANGED = 'boardbuddy:season-house-invitation-changed';

const VALID_COLORS = new Set<SeasonHouseBadgeColor>(['BLUE', 'EMERALD', 'AMBER', 'VIOLET', 'ROSE', 'SLATE']);

export interface SeasonHouseInvitationIntent {
  token: string;
  receivedAt: number;
  displayLabel?: string;
  badgeColor?: SeasonHouseBadgeColor;
}

let fallback: SeasonHouseInvitationIntent | null = null;

const validToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

const save = (value: SeasonHouseInvitationIntent | null) => {
  fallback = value;
  try {
    if (value) sessionStorage.setItem(KEY, JSON.stringify(value));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Per-tab in-memory continuation still works when storage is restricted.
  }
};

const validate = (value: SeasonHouseInvitationIntent | null): SeasonHouseInvitationIntent | null => {
  if (
    !value ||
    !validToken(value.token) ||
    !Number.isFinite(value.receivedAt) ||
    Date.now() - value.receivedAt > MAX_AGE ||
    value.receivedAt > Date.now()
  ) {
    return null;
  }
  const displayLabel = typeof value.displayLabel === 'string' ? value.displayLabel.slice(0, 12) : undefined;
  const badgeColor = value.badgeColor && VALID_COLORS.has(value.badgeColor) ? value.badgeColor : undefined;
  return { token: value.token, receivedAt: value.receivedAt, displayLabel, badgeColor };
};

export const getSeasonHouseInvitationIntent = (): SeasonHouseInvitationIntent | null => {
  let raw: string | null;
  try {
    raw = sessionStorage.getItem(KEY);
  } catch {
    return validate(fallback);
  }
  try {
    return validate(raw ? (JSON.parse(raw) as SeasonHouseInvitationIntent) : null);
  } catch {
    return null;
  }
};

/** Capture #seasonHouseInvite= (preferred) or ?seasonHouseInvite= from the URL and scrub the token from history. */
export const captureSeasonHouseInvitation = (): boolean => {
  const url = new URL(window.location.href);
  const fragment = new URLSearchParams(url.hash.slice(1));
  const hasFragment = fragment.has('seasonHouseInvite');
  const hasQuery = url.searchParams.has('seasonHouseInvite');
  if (!hasFragment && !hasQuery) return false;

  const rawToken = (hasFragment ? fragment.get('seasonHouseInvite') : url.searchParams.get('seasonHouseInvite'))?.trim();
  const previous = getSeasonHouseInvitationIntent();
  if (validToken(rawToken)) {
    const keepDraft = previous && previous.token === rawToken;
    save({
      token: rawToken,
      receivedAt: Date.now(),
      displayLabel: keepDraft ? previous.displayLabel : undefined,
      badgeColor: keepDraft ? previous.badgeColor : undefined,
    });
  } else {
    save(null);
  }

  fragment.delete('seasonHouseInvite');
  url.hash = fragment.toString();
  url.searchParams.delete('seasonHouseInvite');
  url.searchParams.set('view', 'season_house_invite');
  window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  window.dispatchEvent(new Event(SEASON_HOUSE_INVITATION_CHANGED));
  return true;
};

export const updateSeasonHouseInvitationDraft = (draft: {
  displayLabel?: string;
  badgeColor?: SeasonHouseBadgeColor;
}) => {
  const current = getSeasonHouseInvitationIntent();
  if (!current) return;
  save({
    ...current,
    displayLabel: draft.displayLabel !== undefined ? draft.displayLabel.slice(0, 12) : current.displayLabel,
    badgeColor: draft.badgeColor !== undefined ? draft.badgeColor : current.badgeColor,
  });
};

export const clearSeasonHouseInvitationIntent = () => save(null);

export const seasonHouseInvitationUrl = (token: string): string => {
  if (!validToken(token)) throw new Error('Invalid season house invitation token');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const pathname = typeof window !== 'undefined' ? window.location.pathname : '/';
  const url = new URL(origin + pathname);
  url.searchParams.set('view', 'season_house_invite');
  url.hash = new URLSearchParams({ seasonHouseInvite: token }).toString();
  return url.toString();
};
