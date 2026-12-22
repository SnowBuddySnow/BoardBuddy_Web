// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ getSchools: vi.fn(), put: vi.fn(), getSignupPolicy: vi.fn(), requestPhoneVerification: vi.fn(), confirmPhoneVerification: vi.fn(), getOnboardingStatus: vi.fn(), requestSignupSchoolEmail:vi.fn(), confirmSignupSchoolEmail:vi.fn(), getSignupSchoolEmail:vi.fn() }));
vi.mock('@boardbuddy/shared/lib/axios', () => ({ default: { put: mocks.put } }));
vi.mock('../services/schools', () => ({ getSchools: mocks.getSchools }));
vi.mock('@boardbuddy/shared/services/signupPolicy', () => ({ getSignupPolicy: mocks.getSignupPolicy }));
vi.mock('@boardbuddy/shared/services/onboarding', () => ({ getOnboardingStatus: mocks.getOnboardingStatus }));
vi.mock('@boardbuddy/shared/services/schoolEmailVerification',()=>({requestSignupSchoolEmail:mocks.requestSignupSchoolEmail,confirmSignupSchoolEmail:mocks.confirmSignupSchoolEmail,getSignupSchoolEmail:mocks.getSignupSchoolEmail}));
vi.mock('@boardbuddy/shared/services/phoneVerification', () => ({ requestPhoneVerification: mocks.requestPhoneVerification, confirmPhoneVerification: mocks.confirmPhoneVerification }));
import UserInfoInput from './UserInfoInput';
import { setSignupPrefill } from '@boardbuddy/shared/lib/signupPrefill';
import { getAccessToken, getAccountId, getRefreshToken, getSignupToken, saveAccountId, saveTempAccessToken } from '@boardbuddy/shared/lib/session';
const schools = [
    { id: 1, schoolCode: 'MAIN', name: '한국대학교', aliases: ['한국대'], emailDomains: [] },
    { id: 2, schoolCode: 'CAMPUS', name: '한국대학교', aliases: ['제2캠퍼스'], emailDomains: [] },
];
describe('signup school, phone and consent flow', () => {
    let root: Root; let container: HTMLDivElement;
    const success = vi.fn();
    const linkedExisting = vi.fn();
    beforeEach(() => {
        setSignupPrefill('99101'); vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        localStorage.clear(); localStorage.setItem('tempAccessToken', 'synthetic-only'); localStorage.setItem('accountId', '99101');
        mocks.getSignupPolicy.mockResolvedValue({ regularEnabled: true, studentEnabled: true, phone070Enabled: true, version: 1 });
        mocks.getSchools.mockResolvedValue(schools);
        mocks.requestSignupSchoolEmail.mockResolvedValue({challengeId:'school-proof',retryAfterSeconds:0,expiresInSeconds:900,expiresAt:new Date(Date.now()+900_000).toISOString()});
        mocks.confirmSignupSchoolEmail.mockResolvedValue({challengeId:'school-proof',verified:true,maskedEmail:'me***@campus.ac.kr'});
        mocks.getSignupSchoolEmail.mockResolvedValue({challengeId:'school-proof',verified:false});
        mocks.getOnboardingStatus.mockResolvedValue({ verifiedPhoneNumber: null });
        mocks.requestPhoneVerification.mockResolvedValue({ challengeId: 'synthetic-challenge', retryAfterSeconds: 0 });
        mocks.confirmPhoneVerification.mockResolvedValue({ accountId: 99101, accessToken: 'synthetic-verified', resolution: 'VERIFIED', status: 'PENDING_PROFILE' });
        mocks.put.mockResolvedValue({ data: { data: { accessToken: 'synthetic-active', refreshToken: 'synthetic-refresh' } } });
        container = document.createElement('div'); document.body.append(container); root = createRoot(container);
    });
    afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
    const render = async () => { await act(async () => root.render(<UserInfoInput onBack={vi.fn()} onSuccess={success} onLinkedExistingAccount={linkedExisting} />)); };
    const button = (text: string, base: ParentNode = container) => Array.from(base.querySelectorAll('button')).find(el => el.textContent === text)!;
    const click = async (el: HTMLElement) => { expect(el).toBeTruthy(); await act(async () => { el.focus(); el.click(); }); };
    const fill = async (selector: string, text: string) => {
        const el = container.querySelector<HTMLInputElement>(selector)!;
        expect(el).toBeTruthy();
        await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text); el.dispatchEvent(new Event('input', { bubbles: true })); });
    };
    const personal = async () => {
        await fill('input[placeholder="김보드"]', '가상 회원');
        await fill('[role="combobox"]', '제2캠퍼스');
        const school = container.querySelector('[role="combobox"]')!;
        await act(async () => { school.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
        await act(async () => { school.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); });
        await fill('input[placeholder="학교에서 사용하는 학번"]', '20260001');
        await click(container.querySelector<HTMLInputElement>('input[name="gender"]')!);
    };
    const toTerms = async (phone = '01000000000') => {
        await personal();
        await fill('input[type="tel"]', phone);
        await click(button('인증'));
        await fill('input[placeholder="6자리 인증번호"]', '123456');
        await click(button('인증번호 확인')); await click(button('동의 단계로'));
    };
    it.each(['10', '70'])('prefills +82 %s provider phone without treating it as verification', async (prefix) => {
        setSignupPrefill('99101', { name: '가상 실명', phoneNumber: `+82 ${prefix}-0000-0000`, gender:'FEMALE' });
        await render();
        const name = container.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
        expect(name.value).toBe('가상 실명'); expect(name.readOnly).toBe(true);
        expect(container.querySelector<HTMLInputElement>('input[name="gender"]')!.checked).toBe(true);
        await click(button('내 이름이 아니에요 · 수정하기')); expect(name.readOnly).toBe(false);
        await personal(); await click(button('동의 단계로'));
        expect(container.querySelector<HTMLInputElement>('input[type="tel"]')!.value).toBe(`0${prefix}-0000-0000`);
        expect(container.textContent).not.toContain('본인 확인 완료');
        await click(button('동의 단계로')); expect(mocks.put).not.toHaveBeenCalled();
        expect(container.querySelector('[role="alert"]')!.textContent).toContain('전화번호 인증');
    });
    it('does not reuse another account or an earlier login hint', async () => {
        setSignupPrefill('99101', { name: '이전 이름', phoneNumber: '+82 10-0000-0000' });
        saveAccountId('99102');
        await render();
        expect(container.querySelector<HTMLInputElement>('input[autocomplete="name"]')!.value).toBe('');
        await act(async () => root.unmount()); root = createRoot(container);
        saveAccountId('99101'); saveTempAccessToken('new-login');
        await render();
        expect(container.querySelector<HTMLInputElement>('input[autocomplete="name"]')!.value).toBe('');
    });
    it('selects the school domain, supports alternatives and never submits a bare domain', async () => {
        mocks.getSchools.mockResolvedValue(schools.map(item => ({ ...item, emailDomains: item.id === 2 ? ['campus.ac.kr', 'mail.campus.ac.kr'] : ['main.ac.kr'] })));
        await render(); await personal();
        const domain = container.querySelector<HTMLSelectElement>('select')!;
        expect(domain.value).toBe('campus.ac.kr');
        await fill('input[placeholder="이메일 아이디"]', 'member');
        await act(async () => { domain.value = 'mail.campus.ac.kr'; domain.dispatchEvent(new Event('change', { bubbles: true })); });
        await click(button('학교 이메일 인증'));
        await fill('#signup-school-code', '123456'); await click(button('이메일 확인'));
        await fill('input[type="tel"]', '01000000000'); await click(button('인증'));
        await fill('input[placeholder="6자리 인증번호"]', '123456'); await click(button('인증번호 확인')); await click(button('동의 단계로'));
        await click(container.querySelector<HTMLInputElement>('input[type="checkbox"]')!); await click(button('전체 동의 후 가입 완료'));
        expect(mocks.put.mock.calls[0][1]).toMatchObject({ email: 'member@mail.campus.ac.kr', schoolId: 2, schoolEmailChallengeId: 'school-proof' });
    });
    it('shows canonical school names only and keeps abbreviations searchable', async () => {
        await render(); await fill('[role="combobox"]','제2캠퍼스');
        const option = container.querySelector('[role="option"]')!;
        expect(option.textContent).toBe('한국대학교');
        expect(container.textContent).not.toContain('CAMPUS');
    });
    it('keeps verification inline, rejects unverified email, and invalidates a proof after email edits', async () => {
        mocks.getSchools.mockResolvedValue(schools.map(item=>({...item,emailDomains:['campus.ac.kr']})));
        await render(); await personal(); await fill('input[placeholder="이메일 아이디"]','member');
        await fill('input[type="tel"]','01000000000'); await click(button('인증'));
        await fill('#signup-phone-code','123456'); await click(button('인증번호 확인'));
        await click(button('동의 단계로')); expect(container.querySelector('[role="alert"]')!.textContent).toContain('학교 이메일');
        await click(button('학교 이메일 인증')); await fill('#signup-school-code','123456'); await click(button('이메일 확인'));
        await fill('input[placeholder="이메일 아이디"]','changed');
        await click(button('동의 단계로')); expect(container.querySelector('[role="alert"]')!.textContent).toContain('학교 이메일');
        expect(mocks.put).not.toHaveBeenCalled();
    });
    it('invalidates school email proof when the address changes', async () => {
        mocks.getSchools.mockResolvedValue(schools.map(item => ({ ...item, emailDomains: ['campus.ac.kr'] })));
        mocks.getOnboardingStatus.mockResolvedValue({verifiedPhoneNumber:'+821000000000'});
        await render(); await personal(); await fill('input[placeholder="이메일 아이디"]','member');
        await click(button('학교 이메일 인증')); await fill('#signup-school-code','123456'); await click(button('이메일 확인'));
        expect(container.textContent).toContain('학교 이메일 인증 완료');
        await click(button('동의 단계로')); await click(button('이전 단계'));
        expect(container.textContent).toContain('학교 이메일 인증 완료');
        await fill('input[placeholder="이메일 아이디"]','changed');
        expect(container.textContent).not.toContain('학교 이메일 인증 완료');
        await click(button('동의 단계로'));
        expect(container.querySelector('[role="alert"]')!.textContent).toContain('학교 이메일');
        expect(mocks.put).not.toHaveBeenCalled();
    });
    it('allows an optional school email to remain empty despite a preselected domain', async () => {
        mocks.getSchools.mockResolvedValue(schools.map(item => ({ ...item, emailDomains: ['campus.ac.kr'] })));
        await render(); await toTerms();
        await click(container.querySelector<HTMLInputElement>('input[type="checkbox"]')!); await click(button('전체 동의 후 가입 완료'));
        expect(mocks.put.mock.calls[0][1].email).toBeUndefined();
        expect(success).toHaveBeenCalledOnce();
    });
    it.each(['010', '070'])('submits a verified %s number with the selected school and required consent', async (prefix) => {
        await render(); await toTerms(`${prefix}00000000`);
        expect(mocks.requestPhoneVerification).toHaveBeenCalledWith(`${prefix}-0000-0000`);
        expect(button('전체 동의 후 가입 완료').disabled).toBe(true);
        await click(container.querySelector<HTMLInputElement>('input[type="checkbox"]')!);
        expect(container.querySelector<HTMLInputElement>('input[name="phoneConsentPref"]:checked')!.parentElement!.textContent).toContain('제공할 때마다 확인');
        await click(button('전체 동의 후 가입 완료'));
        expect(mocks.put.mock.calls[0][1]).toMatchObject({ schoolId: 2, displayName: '가상 회원', phoneNumber: `${prefix}-0000-0000` });
        expect(success).toHaveBeenCalledOnce();
    });
    it('blocks new 070 signup even with a previously verified phone when the allowance is disabled', async () => {
        mocks.getSignupPolicy.mockResolvedValue({ regularEnabled: true, studentEnabled: true, phone070Enabled: false, version: 2 });
        mocks.getOnboardingStatus.mockResolvedValue({ verifiedPhoneNumber: '+827000000000' });
        await render(); await personal(); await click(button('동의 단계로'));
        expect(container.querySelector('[role="alert"]')!.textContent).toContain('현재 070 번호로 신규 가입할 수 없습니다');
        expect(mocks.put).not.toHaveBeenCalled();
    });
    it('invalidates the chosen school on edits instead of treating a typed name as a selection', async () => {
        await render(); await personal(); await fill('[role="combobox"]', '한국대'); await fill('[role="combobox"]', '한국대학교');
        await click(button('동의 단계로'));
        expect(container.querySelector('[role="alert"]')!.textContent).toContain('검색 결과에서 학교를 선택');
        expect(container.textContent).toContain('1 / 2');
    });
    it('does not consent on read or close, and agrees only to the document explicitly accepted', async () => {
        await render(); await toTerms();
        const open = container.querySelector<HTMLButtonElement>('button[aria-label$="자세히 보기"]')!;
        await click(open);
        const dialog = document.querySelector('[role="dialog"]')!;
        expect(dialog.getAttribute('aria-modal')).toBe('true');
        await click(button('닫기', dialog));
        expect(container.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(0);
        expect(document.activeElement).toBe(open);
        await click(open); await click(button('이 약관에 동의', document.querySelector('[role="dialog"]')!));
        expect(container.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(1);
        expect(container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.indeterminate).toBe(true);
        expect(button('전체 동의 후 가입 완료').disabled).toBe(true);
        await act(async () => { container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
        expect(mocks.put).not.toHaveBeenCalled();
    });
    it('requires separate third-party provision consent and under-14 confirmation before submit', async () => {
        await render(); await toTerms();
        const checkboxes = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
        expect(checkboxes).toHaveLength(5);
        // Check service, privacy, and thirdParty only — missing 만 14세 이상 confirmation
        await click(checkboxes[1]);
        await click(checkboxes[2]);
        await click(checkboxes[3]);
        expect(button('전체 동의 후 가입 완료').disabled).toBe(true);
        expect(checkboxes[0].indeterminate).toBe(true);
        // Check 만 14세 이상 — all required consents complete
        await click(checkboxes[4]);
        expect(checkboxes[0].checked).toBe(true);
        expect(button('전체 동의 후 가입 완료').disabled).toBe(false);
        await click(button('전체 동의 후 가입 완료'));
        expect(success).toHaveBeenCalledOnce();
    });
    describe('전화번호 제공 방식 chosen at signup', () => {
        const tokens = { data: { data: { accessToken: 'synthetic-active', refreshToken: 'synthetic-refresh' } } };
        const finish = async (always: boolean) => {
            await render(); await toTerms();
            await click(container.querySelector<HTMLInputElement>('input[type="checkbox"]')!);
            if (always) await click(container.querySelectorAll<HTMLInputElement>('input[name="phoneConsentPref"]')[1]);
            await click(button('전체 동의 후 가입 완료'));
        };
        it('saves 항상 동의 on the server once the account exists, not only in the browser', async () => {
            mocks.put.mockResolvedValueOnce(tokens).mockResolvedValueOnce({ data: { data: { always: true } } });
            await finish(true);
            expect(mocks.put).toHaveBeenCalledTimes(2);
            expect(mocks.put.mock.calls[0][0]).toBe('/accounts/99101/profile');
            expect(mocks.put.mock.calls[0][1].consents).toEqual(['TERMS_OF_SERVICE', 'PRIVACY_COLLECTION', 'THIRD_PARTY_PROVISION', 'AGE_OVER_14']
                .map(kind => ({ kind, version: '2026-12-09' })));
            expect(mocks.put).toHaveBeenNthCalledWith(2, '/users/me/phone-sharing', { always: true, version: '2026-12-09' });
            expect(getAccessToken()).toBe('synthetic-active');
            expect(localStorage.getItem('phone_sharing_consent_preference')).toBe('always');
            expect(success).toHaveBeenCalledOnce();
        });
        it('sends nothing for 제공할 때마다 확인, which is the server default', async () => {
            await finish(false);
            expect(mocks.put).toHaveBeenCalledTimes(1);
            expect(localStorage.getItem('phone_sharing_consent_preference')).toBe('each_time');
            expect(success).toHaveBeenCalledOnce();
        });
        it('still completes signup but tells the member when 항상 동의 could not be saved', async () => {
            vi.stubGlobal('alert', vi.fn());
            mocks.put.mockResolvedValueOnce(tokens).mockRejectedValueOnce(new Error('offline'));
            await finish(true);
            expect(success).toHaveBeenCalledOnce();
            expect(getAccessToken()).toBe('synthetic-active');
            expect(alert).toHaveBeenCalledWith(expect.stringContaining('항상 동의'));
            expect(alert).not.toHaveBeenCalledWith(expect.stringContaining('가입을 완료하지 못했습니다'));
            // The choice stays in the browser, so the account screen can still carry it over to the server.
            expect(localStorage.getItem('phone_sharing_consent_preference')).toBe('always');
        });
    });
    it('retries a failed school load without substituting fake choices', async () => {
        mocks.getSchools.mockRejectedValueOnce(new Error('offline'));
        await render(); expect(container.textContent).toContain('학교 목록을 불러오지 못했습니다');
        expect(mocks.getSchools).toHaveBeenCalledWith({ allowDevFallback: false });
        await click(button('다시 시도')); await fill('[role="combobox"]', '한국대');
        expect(container.querySelectorAll('[role="option"]')).toHaveLength(2);
    });
    it('keeps personal data and verification while stepping back, and invalidates verification on phone edits', async () => {
        await render(); await toTerms(); await click(button('이전 단계'));
        expect(container.textContent).toContain('본인 확인 완료');
        await fill('input[type="tel"]', '01000000001'); await click(button('동의 단계로'));
        expect(container.querySelector('[role="alert"]')!.textContent).toContain('전화번호 인증');
        expect(container.querySelector<HTMLInputElement>('input[placeholder="김보드"]')!.value).toBe('가상 회원');
        expect(container.textContent).toContain('한국대학교 선택됨');
    });
    it('preserves consent and input after a failed submission', async () => {
        mocks.put.mockRejectedValueOnce(new Error('offline'));
        await render(); await toTerms(); await click(container.querySelector<HTMLInputElement>('input[type="checkbox"]')!);
        await click(button('전체 동의 후 가입 완료'));
        expect(container.querySelectorAll('input[type="checkbox"]:checked')).toHaveLength(5);
        expect(container.querySelector('[role="alert"]')).not.toBeNull();
        await click(button('전체 동의 후 가입 완료')); expect(success).toHaveBeenCalledOnce();
    });
    it('returns to personal review when refreshed signup policy changes the profile type', async () => {
        await render(); await toTerms(); await click(container.querySelector<HTMLInputElement>('input[type="checkbox"]')!);
        mocks.put.mockRejectedValueOnce({ isAxiosError: true, response: { status: 403 } });
        mocks.getSignupPolicy.mockResolvedValue({ regularEnabled: true, studentEnabled: false, version: 2 });
        await click(button('전체 동의 후 가입 완료'));
        expect(container.textContent).toContain('1 / 2');
        expect(container.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')!.textContent).toContain('일반');
        expect(container.querySelector<HTMLInputElement>('input[placeholder="보드버디"]')!.value).toBe('가상 회원');
        expect(mocks.put).toHaveBeenCalledOnce();
        expect(success).not.toHaveBeenCalled();
    });
    it.each(['10', '70'])('reuses server-verified +82 %s identity without sending another SMS', async (prefix) => {
        mocks.getOnboardingStatus.mockResolvedValue({ verifiedPhoneNumber: `+82${prefix}00000000` });
        await render(); await personal();
        expect(container.querySelector<HTMLInputElement>('input[type="tel"]')!.value).toBe(`0${prefix}-0000-0000`);
        expect(container.textContent).toContain('본인 확인 완료');
        await click(button('동의 단계로')); expect(container.textContent).toContain('2 / 2');
        expect(mocks.requestPhoneVerification).not.toHaveBeenCalled();
    });
    it('does not overwrite a phone edited while identity recovery was in flight', async () => {
        let finish!: (value: { verifiedPhoneNumber: string }) => void;
        mocks.getOnboardingStatus.mockReturnValue(new Promise(resolve => { finish = resolve; }));
        await render(); await personal(); await click(button('동의 단계로'));
        await fill('input[type="tel"]', '01011112222');
        await act(async () => finish({ verifiedPhoneNumber: '+821000000000' }));
        expect(container.querySelector<HTMLInputElement>('input[type="tel"]')!.value).toBe('010-1111-2222');
        expect(container.textContent).not.toContain('본인 확인 완료');
    });
    it('merges into an existing active account on phone verification and routes via onLinkedExistingAccount', async () => {
        mocks.confirmPhoneVerification.mockResolvedValue({
            resolution: 'LINKED_EXISTING_ACCOUNT',
            accountId: 44401,
            status: 'ACTIVE',
            userType: 'KUSBF',
            accessToken: 'merged-active-access',
            refreshToken: 'merged-active-refresh',
            linkedProviders: ['KAKAO', 'NAVER'],
        });
        await render();
        await fill('input[type="tel"]', '01077778888');
        await click(button('인증'));
        await fill('#signup-phone-code', '123456');
        await click(button('인증번호 확인'));

        expect(getAccountId()).toBe('44401');
        expect(getAccessToken()).toBe('merged-active-access');
        expect(getRefreshToken()).toBe('merged-active-refresh');
        expect(container.textContent).toContain('기존 계정과 연결되었습니다');
        expect(container.textContent).toContain('카카오 · 네이버');
        expect(success).not.toHaveBeenCalled();

        await click(button('기존 계정으로 계속하기'));
        expect(linkedExisting).toHaveBeenCalledWith('KUSBF');
        expect(success).not.toHaveBeenCalled();
    });
    it('continues profile setup when phone verification merges into an existing pending account', async () => {
        mocks.confirmPhoneVerification.mockResolvedValue({
            resolution: 'LINKED_EXISTING_ACCOUNT',
            accountId: 55502,
            status: 'PENDING_PROFILE',
            userType: 'GENERAL',
            accessToken: 'merged-pending-temp',
            refreshToken: 'merged-pending-refresh',
            linkedProviders: ['KAKAO', 'NAVER'],
        });
        await render();
        await fill('input[type="tel"]', '01077778888');
        await click(button('인증'));
        await fill('#signup-phone-code', '123456');
        await click(button('인증번호 확인'));

        expect(getAccountId()).toBe('55502');
        expect(getSignupToken()).toBe('merged-pending-temp');
        expect(getAccessToken()).toBeNull();
        expect(container.textContent).toContain('이전에 시작한 가입 정보와 연결되었습니다');
        expect(linkedExisting).not.toHaveBeenCalled();
    });
    it('allows linking into an existing active account via phone verification even when new signups are paused', async () => {
        mocks.getSignupPolicy.mockResolvedValue({ regularEnabled: false, studentEnabled: false, version: 3 });
        mocks.confirmPhoneVerification.mockResolvedValue({
            resolution: 'LINKED_EXISTING_ACCOUNT',
            accountId: 77703,
            status: 'ACTIVE',
            userType: 'REGULAR',
            accessToken: 'paused-merged-access',
            refreshToken: 'paused-merged-refresh',
            linkedProviders: ['KAKAO', 'NAVER'],
        });
        await render();
        expect(container.textContent).toContain('현재 신규 회원가입을 일시 중단했습니다');
        await click(button('이미 가입한 계정 연결하기'));
        await fill('#paused-link-phone', '01099990000');
        await click(button('인증'));
        await fill('#paused-link-phone-code', '123456');
        await click(button('인증번호 확인'));

        expect(container.textContent).toContain('기존 계정과 연결되었습니다');
        await click(button('기존 계정으로 계속하기'));
        expect(linkedExisting).toHaveBeenCalledWith('REGULAR');
    });
});
