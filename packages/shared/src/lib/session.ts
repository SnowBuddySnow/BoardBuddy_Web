import { platform } from '../platform';

const storage = () => platform().storage;

/** Event name the web app dispatches on `window` when the session expires. */
export const AUTH_SESSION_EXPIRED = 'boardbuddy:session-expired';
export const SESSION_KEYS = {
    accessToken: 'accessToken',
    refreshToken: 'refreshToken',
    tempAccessToken: 'tempAccessToken',
    autoLogin: 'autoLogin',
    signInNotice: 'boardbuddy_sign_in_notice',
    accountId: 'accountId',
    devCrewOverride: 'dev_crew_override',
    devSchoolOverride: 'dev_school_override',
    devRoleOverride: 'dev_role_override',
    devEventDataMode: 'dev_event_data_mode',
} as const;

// Distinguish local login/logout transitions even if a provider returns the same
// token pair again. In-flight requests must never revive an earlier session.
let authSessionRevision = 0;
export const getAuthSessionRevision = () => authSessionRevision;

// The lineage changes on sign-in, sign-out and signup transitions but not when a refresh rotates the
// tokens of the same sign-in. A request that raced a rotation may be replayed; one from an earlier
// sign-in may not.
let authSessionLineage = 0;
export const getAuthSessionLineage = () => authSessionLineage;

export const getAccessToken = () => storage().getItem(SESSION_KEYS.accessToken);

export const getRefreshToken = () => storage().getItem(SESSION_KEYS.refreshToken);

export const getSignupToken = () => getAccessToken() || storage().getItem(SESSION_KEYS.tempAccessToken);

export const isAutoLoginEnabled = () => storage().getItem(SESSION_KEYS.autoLogin) === 'true';

export const setAutoLoginPreference = (enabled: boolean) => {
    if (enabled) {
        storage().setItem(SESSION_KEYS.autoLogin, 'true');
    } else {
        storage().removeItem(SESSION_KEYS.autoLogin);
    }
};

export const getAccountId = () => storage().getItem(SESSION_KEYS.accountId);

const PHONE_CONSENT_OWNER = 'phone_sharing_consent_account_id';

/** Unbound legacy opt-ins cannot be attributed to the current person. Ask again once. */
export const initializePhoneConsentPreference = () => {
    const accountId = getAccountId();
    if (!accountId || storage().getItem(PHONE_CONSENT_OWNER) !== accountId) {
        storage().removeItem('phone_sharing_consent_preference');
    }
    if (accountId) storage().setItem(PHONE_CONSENT_OWNER, accountId);
    else storage().removeItem(PHONE_CONSENT_OWNER);
};

export const saveAccountId = (accountId: number | string) => {
    if (getAccountId() !== String(accountId)) {
        storage().removeItem('phone_sharing_consent_preference');
    }
    storage().setItem(SESSION_KEYS.accountId, String(accountId));
    initializePhoneConsentPreference();
};

export const clearAccountId = () => {
    storage().removeItem(SESSION_KEYS.accountId);
};

/** Stores a session. `rotation` marks a refresh of the current sign-in rather than a new one. */
export const saveAuthTokens = (accessToken?: string, refreshToken?: string, options?: { rotation?: boolean }) => {
    storage().removeItem(SESSION_KEYS.signInNotice);
    authSessionRevision += 1;
    if (!options?.rotation) authSessionLineage += 1;
    storage().removeItem(SESSION_KEYS.tempAccessToken);
    if (accessToken) {
        storage().setItem(SESSION_KEYS.accessToken, accessToken);
    }
    if (refreshToken) {
        storage().setItem(SESSION_KEYS.refreshToken, refreshToken);
    }
};

export const saveTempAccessToken = (tempAccessToken?: string) => {
    authSessionRevision += 1;
    authSessionLineage += 1;
    storage().removeItem(SESSION_KEYS.accessToken);
    storage().removeItem(SESSION_KEYS.refreshToken);
    if (tempAccessToken) {
        storage().setItem(SESSION_KEYS.tempAccessToken, tempAccessToken);
    }
};

export const clearTempAccessToken = () => {
    authSessionRevision += 1;
    authSessionLineage += 1;
    storage().removeItem(SESSION_KEYS.tempAccessToken);
};

export const clearAuthSession = () => {
    storage().removeItem(SESSION_KEYS.signInNotice);
    authSessionRevision += 1;
    authSessionLineage += 1;
    storage().removeItem(SESSION_KEYS.accessToken);
    storage().removeItem(SESSION_KEYS.refreshToken);
    storage().removeItem(SESSION_KEYS.tempAccessToken);
    storage().removeItem(SESSION_KEYS.autoLogin);
    storage().removeItem(SESSION_KEYS.accountId);
    storage().removeItem('phone_sharing_consent_preference');
    storage().removeItem(PHONE_CONSENT_OWNER);
};

/** Expiration removes credentials, while retaining the user's login preference. */
export const expireAuthSession = () => {
    const autoLogin = isAutoLoginEnabled();
    clearAuthSession();
    setAutoLoginPreference(autoLogin);
    storage().setItem(SESSION_KEYS.signInNotice, 'expired');
    platform().onSessionExpired();
};

export const getSignInNotice = () => storage().getItem(SESSION_KEYS.signInNotice) === 'expired'
    ? '로그인 시간이 만료되었어요. 다시 로그인해 주세요.' : null;

export const getDevCrewOverride = () => storage().getItem(SESSION_KEYS.devCrewOverride);

export const getDevSchoolOverride = () => storage().getItem(SESSION_KEYS.devSchoolOverride);

export const getDevRoleOverride = () => storage().getItem(SESSION_KEYS.devRoleOverride);

export const getDevEventDataMode = () => storage().getItem(SESSION_KEYS.devEventDataMode);

export const hasDevOverride = () => {
    if (!platform().isDev()) return false;

    const crewOverride = getDevCrewOverride();
    const schoolOverride = getDevSchoolOverride();
    const roleOverride = getDevRoleOverride();
    const eventDataMode = getDevEventDataMode();
    return Boolean(
        (crewOverride && crewOverride !== 'server')
        || (schoolOverride && schoolOverride !== 'server')
        || (roleOverride && roleOverride !== 'server')
        || (eventDataMode && eventDataMode !== 'server'),
    );
};
