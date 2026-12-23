import { describe, expect, it } from 'vitest';
import {
    LEGAL_CONTACT_EMAIL,
    LEGAL_DOCUMENT_VERSION,
    LEGAL_EFFECTIVE_DATE,
    PRIVACY_CONSENT,
    PRIVACY_POLICY,
    TERMS_OF_SERVICE,
    THIRD_PARTY_PROVISION_CONSENT,
} from './legalDocuments';

describe('finalized legal documents', () => {
    const allDocs = [
        TERMS_OF_SERVICE,
        PRIVACY_POLICY,
        PRIVACY_CONSENT,
        THIRD_PARTY_PROVISION_CONSENT,
    ];

    it('contains zero unresolved placeholders across all legal documents', () => {
        expect(LEGAL_EFFECTIVE_DATE).toBe('2026년 12월 9일');
        const [year, month, day] = LEGAL_DOCUMENT_VERSION.split('-').map(Number);
        expect(`${year}년 ${month}월 ${day}일`).toBe(LEGAL_EFFECTIVE_DATE);
        expect(LEGAL_CONTACT_EMAIL).toBe('privacy@boardbuddy.kr');
        for (const doc of allDocs) {
            expect(doc.content).not.toContain('확인 필요');
            expect(doc.content).not.toContain('【');
        }
    });

    it('states how long season-house guest data and one-time phone sharing last', () => {
        const text = PRIVACY_POLICY.content;
        // Matches the backend retention job: guests are redacted two years after their last stay.
        expect(text).toContain('시즌방 게스트 정보: 게스트의 이름과 휴대전화번호는 마지막 숙박일로부터 2년 후');
        // Matches the backend: a one-time share ends once the stay is over and nothing is owed.
        expect(text).toContain('숙박일이 지나고 이용금 정산이 끝나면 더 이상 제공하지 않습니다');
    });

    it('includes mandatory PIPA disclosures, processors, overseas transfer basis, and contacts', () => {
        const text = PRIVACY_POLICY.content;
        expect(text).toContain('김정빈');
        expect(text).toContain('개발·운영 총책임자');
        expect(text).toContain('privacy@boardbuddy.kr');
        expect(text).toContain('만 14세 미만');
        expect(text).toContain('회원 탈퇴 후 1년');
        expect(text).toContain('발급·만료 후 7일');
        expect(text).toContain('3개월');
        expect(text).toContain('Cloudflare R2');
        expect(text).toContain('90일');
        expect(text).toContain('30일');
        expect(text).toContain('제28조의8 제1항 제3호');
        expect(text).toContain('privacy@digitalocean.com');
        expect(text).toContain('dpo@cloudflare.com');
        expect(text).toContain('privacy@vercel.com');
        expect(text).toContain('legal@resend.com');
        expect(text).toContain('support@glitchtip.com');
        expect(text).toContain('내 개인정보 다운로드');
        expect(text).toContain('User-Agent');
        expect(text).not.toContain('크루 가입 PIN');
    });

    it('keeps third-party provision separated from optional phone sharing consent', () => {
        expect(THIRD_PARTY_PROVISION_CONSENT.content).toContain('제공받는 자');
        expect(THIRD_PARTY_PROVISION_CONSENT.content).toContain('보유 및 이용 기간');
        expect(THIRD_PARTY_PROVISION_CONSENT.content).toContain('휴대전화번호는 이 동의에 포함되지 않으며');
        expect(THIRD_PARTY_PROVISION_CONSENT.content).toContain('주최 크루·연합');
        expect(PRIVACY_POLICY.content).toContain('[제3자 제공받는 자의 의무 및 제한]');
        expect(PRIVACY_POLICY.content).toContain('내려받은 명단 파일');
    });
});
