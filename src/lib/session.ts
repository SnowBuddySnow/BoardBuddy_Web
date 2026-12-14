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

export const getAccessToken = () => localStorage.getItem(SESSION_KEYS.accessToken);

export const getRefreshToken = () => localStorage.getItem(SESSION_KEYS.refreshToken);

export const getSignupToken = () => getAccessToken() || localStorage.getItem(SESSION_KEYS.tempAccessToken);

export const isAutoLoginEnabled = () => localStorage.getItem(SESSION_KEYS.autoLogin) === 'true';

export const setAutoLoginPreference = (enabled: boolean) => {
    if (enabled) {
        localStorage.setItem(SESSION_KEYS.autoLogin, 'true');
    } else {
        localStorage.removeItem(SESSION_KEYS.autoLogin);
    }
};

export const getAccountId = () => localStorage.getItem(SESSION_KEYS.accountId);

const PHONE_CONSENT_OWNER = 'phone_sharing_consent_account_id';

/** Unbound legacy opt-ins cannot be attributed to the current person. Ask again once. */
export const initializePhoneConsentPreference = () => {
    const accountId = getAccountId();
    if (!accountId || localStorage.getItem(PHONE_CONSENT_OWNER) !== accountId) {
        localStorage.removeItem('phone_sharing_consent_preference');
    }
    if (accountId) localStorage.setItem(PHONE_CONSENT_OWNER, accountId);
    else localStorage.removeItem(PHONE_CONSENT_OWNER);
};

export const saveAccountId = (accountId: number | string) => {
    if (getAccountId() !== String(accountId)) {
        localStorage.removeItem('phone_sharing_consent_preference');
    }
    localStorage.setItem(SESSION_KEYS.accountId, String(accountId));
    initializePhoneConsentPreference();
};

export const clearAccountId = () => {
    localStorage.removeItem(SESSION_KEYS.accountId);
};

export const saveAuthTokens = (accessToken?: string, refreshToken?: string) => {
    localStorage.removeItem(SESSION_KEYS.signInNotice);
    authSessionRevision += 1;
    localStorage.removeItem(SESSION_KEYS.tempAccessToken);
    if (accessToken) {
        localStorage.setItem(SESSION_KEYS.accessToken, accessToken);
    }
    if (refreshToken) {
        localStorage.setItem(SESSION_KEYS.refreshToken, refreshToken);
    }
};

export const saveTempAccessToken = (tempAccessToken?: string) => {
    authSessionRevision += 1;
    localStorage.removeItem(SESSION_KEYS.accessToken);
    localStorage.removeItem(SESSION_KEYS.refreshToken);
    if (tempAccessToken) {
        localStorage.setItem(SESSION_KEYS.tempAccessToken, tempAccessToken);
    }
};

export const clearTempAccessToken = () => {
    authSessionRevision += 1;
    localStorage.removeItem(SESSION_KEYS.tempAccessToken);
};

export const clearAuthSession = () => {
    localStorage.removeItem(SESSION_KEYS.signInNotice);
    authSessionRevision += 1;
    localStorage.removeItem(SESSION_KEYS.accessToken);
    localStorage.removeItem(SESSION_KEYS.refreshToken);
    localStorage.removeItem(SESSION_KEYS.tempAccessToken);
    localStorage.removeItem(SESSION_KEYS.autoLogin);
    localStorage.removeItem(SESSION_KEYS.accountId);
    localStorage.removeItem('phone_sharing_consent_preference');
    localStorage.removeItem(PHONE_CONSENT_OWNER);
};

/** Expiration removes credentials, while retaining the user's login preference. */
export const expireAuthSession = () => {
    const autoLogin = isAutoLoginEnabled();
    clearAuthSession();
    setAutoLoginPreference(autoLogin);
    localStorage.setItem(SESSION_KEYS.signInNotice, 'expired');
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_SESSION_EXPIRED));
};

export const getSignInNotice = () => localStorage.getItem(SESSION_KEYS.signInNotice) === 'expired'
    ? '로그인 시간이 만료되었어요. 다시 로그인해 주세요.' : null;

export const getDevCrewOverride = () => localStorage.getItem(SESSION_KEYS.devCrewOverride);

export const getDevSchoolOverride = () => localStorage.getItem(SESSION_KEYS.devSchoolOverride);

export const getDevRoleOverride = () => localStorage.getItem(SESSION_KEYS.devRoleOverride);

export const getDevEventDataMode = () => localStorage.getItem(SESSION_KEYS.devEventDataMode);

export const hasDevOverride = () => {
    if (!import.meta.env.DEV) return false;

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
