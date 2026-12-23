import { describe, expect, it } from 'vitest';
import type { ConsentItem, Event, ParticipantConsentState } from '../types/api';
import { attending, eventLabel, prepareAnswers, restoreAnswers } from './memberEvents';

const item: ConsentItem = { id: 1, category: 'OTHER', title: '확인', content: '내용', contentHash: 'current',
    responseType: 'CHECKBOX', required: true, displayOrder: 0, documentVersion: 2 };
const state: ParticipantConsentState = {
    participantStatus: 'CONSENT_PENDING', consentDueAt: null, consentCompletedAt: null, responses: [],
    items: [item, { ...item, id: 2, title: '연락처', responseType: 'EMAIL', required: false }],
    drafts: [{ consentItemId: 1, contentHash: 'old', agreed: true, documentVersion: 2, responseText: null, updatedAt: null }],
};

describe('member events', () => {
    it('never reuses consent across document revisions', () => {
        expect(restoreAnswers(state)).toEqual({});
        expect(restoreAnswers({ ...state, drafts: [{ ...state.drafts[0], contentHash: 'current', documentVersion: 1 }] })).toEqual({});
        expect(restoreAnswers({ ...state, drafts: [{ ...state.drafts[0], contentHash: 'current' }] })[1].agreed).toBe(true);
    });
    it('requires explicit consent and validates optional answers when filled', () => {
        expect(prepareAnswers(state, {}).error).toContain('확인');
        expect(prepareAnswers(state, { 1: { agreed: true }, 2: { responseText: 'x' } }).error).toContain('이메일');
        const ready = prepareAnswers(state, { 1: { agreed: true, responseText: 'discard' }, 2: { responseText: ' mail@example.org ' } });
        expect(ready.error).toBeNull();
        expect(ready.responses).toEqual([
            { consentItemId: 1, documentVersion: 2, contentHash: 'current', agreed: true, responseText: null },
            { consentItemId: 2, documentVersion: 2, contentHash: 'current', agreed: null, responseText: 'mail@example.org' },
        ]);
    });
    it.each(['MEDICATION_INFORMATION', 'DIETARY_ACCESSIBILITY'] as const)(
        'keeps %s out of requests and drafts without separate current consent', category => {
            const form: ParticipantConsentState = { ...state, items: [
                { ...item, id: 1, category: 'SENSITIVE_INFORMATION', required: false },
                { ...item, id: 2, category, responseType: 'TEXT', required: false },
            ] };
            const answers = { 2: { responseText: 'example' } };
            expect(prepareAnswers(form, answers)).toMatchObject({ responses: [], draftBlocked: true });
            expect(prepareAnswers(form, { ...answers, 1: { agreed: false } }).error).toContain('민감정보');
            const ok = prepareAnswers(form, { ...answers, 1: { agreed: true } });
            expect(ok.draftBlocked).toBe(false);
            expect(ok.responses[1].responseText).toBe('example');
            expect(prepareAnswers(form, {}).draftBlocked).toBe(false);
        });
    it('distinguishes invitations, pending approval and cancellations', () => {
        const event = { currentUserStatus: 'PENDING', status: 'OPEN' } as Event;
        expect(attending(event)).toBe(true);
        expect(eventLabel(event)).toBe('승인 대기');
        expect(eventLabel({ ...event, joinPolicy: 'INVITE_ONLY' })).toBe('초대받음');
        expect(attending({ ...event, currentUserStatus: 'CANCELLED' })).toBe(false);
        expect(eventLabel({ ...event, status: 'CANCELLED' })).toBe('모임 취소');
    });
});
