import apiClient from '../lib/axios';
import { getAccountId, getAuthSessionLineage, getSignupToken, saveAccountId, saveAuthTokens, saveTempAccessToken } from '../lib/session';
import type { ApiResponse } from '../types/api';
import type { PhoneVerificationResult } from './phoneVerification';

export interface School { id: number; name: string; aliases: string[]; emailDomains: string[] }
export interface Profile {
    userType: 'KUSBF' | 'REGULAR';
    displayName: string;
    schoolId?: number;
    studentNumber?: string;
    email?: string;
}
export interface NewProfile extends Profile {
    gender: 'MALE' | 'FEMALE';
    phoneNumber: string;
    schoolEmailChallengeId?: string;
}

export async function schools() {
    return (await apiClient.get<ApiResponse<School[]>>('/schools')).data.data;
}

export function verifiedSession(result: PhoneVerificationResult, owner: number) {
    if (owner !== getAuthSessionLineage() || !result.accessToken || !result.accountId) throw new Error('Invalid session');
    if (result.status === 'ACTIVE' && result.resolution === 'LINKED_EXISTING_ACCOUNT' && result.refreshToken) {
        saveAccountId(result.accountId);
        saveAuthTokens(result.accessToken, result.refreshToken);
        return result.userType === 'GENERAL' ? 'profile-type-needed' : 'signed-in';
    }
    if (result.status !== 'PENDING_PROFILE') throw new Error('Unavailable account');
    saveAccountId(result.accountId);
    saveTempAccessToken(result.accessToken);
    return 'signup-needed';
}

export const consentKinds = ['TERMS_OF_SERVICE', 'PRIVACY_COLLECTION', 'THIRD_PARTY_PROVISION', 'AGE_OVER_14'] as const;
export const policyVersion = '2026-12-09';
export async function completeSignup(profile: NewProfile) {
    const accountId = getAccountId();
    const owner = getAuthSessionLineage();
    if (!accountId || !/^\d+$/.test(accountId) || !getSignupToken()) throw new Error('Login required');
    const response = await apiClient.put<ApiResponse<{ accessToken: string; refreshToken: string }>>(
        `/accounts/${accountId}/profile`, { ...profile, consents: consentKinds.map(kind => ({ kind, version: policyVersion })) });
    const { accessToken, refreshToken } = response.data.data;
    if (owner !== getAuthSessionLineage() || !accessToken || !refreshToken) throw new Error('Invalid session');
    saveAuthTokens(accessToken, refreshToken);
}
export async function confirmType(profile: Profile) {
    await apiClient.put('/accounts/profile-type', profile);
}
export async function setPhoneConsent(always: boolean) {
    return (await apiClient.put<ApiResponse<{ always: boolean }>>('/users/me/phone-sharing', { always, version: policyVersion })).data.data.always;
}
export async function exportAccount() {
    return (await apiClient.get<ApiResponse<unknown>>('/users/me/personal-data')).data.data;
}
export async function leaveCrew(crewId: number) {
    await apiClient.delete(`/crews/${crewId}/membership`);
}
export async function deleteAccount() {
    await apiClient.delete('/users/me');
}
