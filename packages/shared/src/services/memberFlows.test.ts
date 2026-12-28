// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { AxiosAdapter } from 'axios';
import api from '../lib/axios';
import { clearAuthSession, getAccessToken, getAuthSessionLineage, getSignupToken, saveAccountId, saveTempAccessToken } from '../lib/session';
import { completeSignup, consentKinds, verifiedSession } from './memberAccount';
import { eventDetails, registerForEvent } from './memberEvents';
import { joinedCrew, requestMembership, searchCrews, withdrawApplication } from './memberCrew';
import type { PhoneVerificationResult } from './phoneVerification';

const verified: PhoneVerificationResult = { accessToken: 'temporary', refreshToken: 'example', userType: 'GENERAL',
    status: 'PENDING_PROFILE', accountId: 75, resolution: 'VERIFIED' };
const seen: string[] = [];
let result: unknown;
let body: unknown;
let admission: unknown;
beforeEach(() => {
    clearAuthSession();
    saveAccountId(75);
    saveTempAccessToken('signup');
    seen.length = 0;
    result = {};
    api.defaults.adapter = async config => {
        seen.push(config.method + ' ' + config.url);
        body = config.data ? JSON.parse(config.data) : null;
        admission = config.headers.get('X-Admission-Ticket');
        return { data: { data: result }, status: 200, statusText: 'OK', headers: {}, config };
    };
});

describe('mobile signup', () => {
    it('keeps a pending profile outside member access until the server issues credentials', async () => {
        expect(verifiedSession(verified, getAuthSessionLineage())).toBe('signup-needed');
        expect(getAccessToken()).toBeNull();
        expect(getSignupToken()).toBe('temporary');
        result = { accessToken: 'active', refreshToken: 'member' };
        await completeSignup({ userType: 'REGULAR', displayName: '이름', gender: 'FEMALE', phoneNumber: '010-0000-0000' });
        expect(body).toMatchObject({ consents: consentKinds.map(kind => ({ kind, version: '2026-12-09' })) });
        expect(getAccessToken()).toBe('active');
    });
    it('rejects late and inactive confirmations', () => {
        const owner = getAuthSessionLineage();
        clearAuthSession();
        expect(() => verifiedSession(verified, owner)).toThrow();
        expect(() => verifiedSession({ ...verified, status: 'SUSPENDED' }, getAuthSessionLineage())).toThrow();
        expect(getSignupToken()).toBeNull();
    });
    it('recognizes an existing linked member without resubmitting a profile', () => {
        expect(verifiedSession({ ...verified, status: 'ACTIVE', userType: 'KUSBF', resolution: 'LINKED_EXISTING_ACCOUNT' },
            getAuthSessionLineage())).toBe('signed-in');
    });
});

describe('member HTTP boundaries', () => {
    it('only asks for bank details after joining', async () => {
        result = { paymentRequired: true, currentUserStatus: 'CONSENT_PENDING' };
        await eventDetails(2);
        expect(seen).toContain('get /events/2/consents');
        expect(seen).not.toContain('get /events/2/payment-info');
        result = { paymentRequired: true, currentUserStatus: 'JOINED' };
        await eventDetails(2);
        expect(seen).toContain('get /events/2/payment-info');
    });
    it('keeps the event usable when only the bank details fail', async () => {
        result = { paymentRequired: true, currentUserStatus: 'JOINED' };
        const respond = api.defaults.adapter as AxiosAdapter;
        api.defaults.adapter = config => config.url?.endsWith('/payment-info') ? Promise.reject(new Error('offline')) : respond(config);
        expect(await eventDetails(2)).toMatchObject({ event: result, payment: undefined, paymentFailed: true });
        api.defaults.adapter = respond;
        expect(await eventDetails(2)).toMatchObject({ payment: result, paymentFailed: false });
    });
    it('uses the waiting-room ticket on the event join request', async () => {
        await registerForEvent(17, 'ticket');
        expect(admission).toBe('ticket');
        expect(seen).toEqual(['post /events/17/join']);
    });
    it('does not request the private roster of a crew that has no operators yet', async () => {
        result = { crew_id: 12, member_count: 3, unmanaged: true };
        expect(await joinedCrew(12)).toEqual({ detail: result, members: null });
        expect(seen).toEqual(['get /crews/12']);
    });
    it('loads the roster of an operating crew, also from a server without the unmanaged field', async () => {
        result = { crew_id: 12, member_count: 3 };
        await joinedCrew(12);
        expect(seen).toEqual(['get /crews/12', 'get /crews/12/members']);
    });
    it('keeps crew ids separate from application ids', async () => {
        await searchCrews('학교');
        await requestMembership(12);
        await withdrawApplication(36);
        expect(seen).toEqual(['get /crews/discover', 'post /crews/12/applications', 'delete /crews/my-applications/36']);
    });
});
