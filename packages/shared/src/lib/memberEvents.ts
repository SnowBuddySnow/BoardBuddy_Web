import type { ConsentResponseInput, Event, ParticipantConsentState } from '../types/api';
import { getConsentResponseError, getSensitiveConsentError, usesTextResponse, type ConsentDraft } from './consentResponse';
import { getEventRegistrationLabel, getEventRegistrationState } from './eventDateTime';

export function attending(event: Event) {
    return ['JOINED', 'CONSENT_PENDING', 'PENDING'].includes(event.currentUserStatus ?? '');
}
export function eventLabel(event: Event) {
    if (event.status === 'CANCELLED') return '모임 취소';
    if (event.currentUserStatus === 'JOINED') return '참가 확정';
    if (event.currentUserStatus === 'PENDING') return event.joinPolicy === 'INVITE_ONLY' ? '초대받음' : '승인 대기';
    if (event.currentUserStatus === 'CONSENT_PENDING') return '동의서 작성 필요';
    const state = getEventRegistrationState(event);
    return state === 'AVAILABLE' ? '신청 가능' : state === 'NOT_OPEN' ? '신청 시작 전' : getEventRegistrationLabel(state);
}

export type Answers = Record<number, ConsentDraft>;
export function restoreAnswers(state: ParticipantConsentState): Answers {
    const answers: Answers = {};
    for (const item of state.items) {
        const answer = state.drafts.find(d => d.consentItemId === item.id && d.documentVersion === item.documentVersion
            && d.contentHash === item.contentHash);
        if (answer) answers[item.id] = { agreed: answer.agreed ?? false, responseText: answer.responseText ?? '' };
    }
    return answers;
}

export function prepareAnswers(state: ParticipantConsentState, answers: Answers) {
    // A draft may omit required fields, but must never transmit a sensitive answer without consent.
    const privacyError = getSensitiveConsentError(state.items, answers);
    if (privacyError) return { responses: [], error: privacyError, draftBlocked: true };
    const responses: ConsentResponseInput[] = [];
    let error: string | null = null;
    for (const item of state.items) {
        const answer = answers[item.id];
        error ??= getConsentResponseError(item, answer);
        responses.push({ consentItemId: item.id, documentVersion: item.documentVersion, contentHash: item.contentHash,
            agreed: item.responseType === 'CHECKBOX' ? answer?.agreed ?? false : null,
            responseText: usesTextResponse(item.responseType) ? answer?.responseText?.trim() || null : null });
    }
    return { responses, error, draftBlocked: false };
}
