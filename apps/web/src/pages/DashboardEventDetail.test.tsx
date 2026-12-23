// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
    getEventDashboard: vi.fn(),
    listParticipants: vi.fn(),
    getEventChatAccess: vi.fn(),
    updateEvent: vi.fn(),
}));
const nonMemberApi = vi.hoisted(() => ({
    listUnifiedEventRoster: vi.fn(),
    updateNonMemberParticipantStatus: vi.fn(),
    updateNonMemberParticipantManagement: vi.fn(),
}));
vi.mock('../services/event', async importOriginal => ({
    ...await importOriginal<typeof import('../services/event')>(), ...api,
}));
vi.mock('@boardbuddy/shared/services/nonMemberEvent', async importOriginal => ({
    ...await importOriginal<typeof import('@boardbuddy/shared/services/nonMemberEvent')>(), ...nonMemberApi,
}));
import DashboardEventDetail from './DashboardEventDetail';

beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.getEventDashboard.mockResolvedValue({
        id: 10, title: 'Recovery test event', status: 'DRAFT', planningMode: 'MANAGER_PLANNED',
        startsAt: '2026-11-06T09:00:00Z', capacity: 4, joinedCount: 0, joinPolicy: 'INSTANT',
    });
    api.listParticipants.mockResolvedValue([]);
    api.getEventChatAccess.mockResolvedValue({ chatUrl: null, chatPasscode: null, chatInstructions: null });
    nonMemberApi.listUnifiedEventRoster.mockResolvedValue(null);
});
afterEach(() => { vi.restoreAllMocks(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

it.each(['event', 'participants', 'chat'])('recovers after a failed %s request without showing partial management data', async failedRequest => {
    const failed = failedRequest === 'event' ? api.getEventDashboard
        : failedRequest === 'participants' ? api.listParticipants : api.getEventChatAccess;
    failed.mockRejectedValueOnce(new Error('Temporary service outage'));
    const container = document.createElement('div'); document.body.append(container);
    const root = createRoot(container);
    const onBack = vi.fn();
    try {
        await act(async () => root.render(<DashboardEventDetail eventId={10} onBack={onBack} onEditClick={vi.fn()} />));
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('이벤트 관리 정보를 불러오지 못했어요');
        expect(container.textContent).not.toContain('Recovery test event');
        const buttons = Array.from(container.querySelectorAll('button'));
        await act(async () => buttons.find(button => button.textContent === '이벤트 목록으로')!.click());
        expect(onBack).toHaveBeenCalledOnce();
        await act(async () => buttons.find(button => button.textContent === '다시 시도')!.click());
        expect(container.querySelector('[role="alert"]')).toBeNull();
        expect(container.textContent).toContain('Recovery test event');
        expect(container.textContent).toContain('참가자 목록 (0)');
        expect(api.getEventDashboard).toHaveBeenCalledTimes(2);
    } finally {
        await act(async () => root.unmount()); container.remove();
    }
});

it('keeps four cancelled registrations out of the active count and shows their names in history', async () => {
    api.listParticipants.mockResolvedValue(Array.from({ length: 4 }, (_, index) => ({
        id: index + 1, userId: index + 10, userName: `취소 회원 ${index + 1}`,
        status: 'CANCELLED', joinedAt: '2026-11-03T12:00:00',
    })));
    const container = document.createElement('div'); document.body.append(container);
    const root = createRoot(container);
    try {
        await act(async () => root.render(<DashboardEventDetail eventId={10} onBack={vi.fn()} onEditClick={vi.fn()} />));
        expect(container.textContent).toContain('참가자 목록 (0)');
        expect(container.textContent).toContain('참가 확정 0명');
        expect(container.querySelector('tbody')).toBeNull();
        const history = Array.from(container.querySelectorAll('button')).find(button => button.textContent === '취소·내보냄 (4)')!;
        await act(async () => history.click());
        expect(history.getAttribute('aria-pressed')).toBe('true');
        expect(container.querySelectorAll('tbody tr')).toHaveLength(4);
        expect(container.textContent).not.toContain('이름 없음');
        for (let index = 1; index <= 4; index++) expect(container.textContent).toContain(`취소 회원 ${index}`);
    } finally {
        await act(async () => root.unmount()); container.remove();
    }
});

it('counts confirmed and pending registrations separately and preserves removed members in history', async () => {
    api.listParticipants.mockResolvedValue(['JOINED', 'PENDING', 'CONSENT_PENDING', 'CANCELLED', 'REMOVED'].map((status, index) => ({
        id: index + 1, userId: index + 10, userName: `회원 ${index + 1}`,
        status, joinedAt: '2026-11-03T12:00:00',
    })));
    const container = document.createElement('div'); document.body.append(container);
    const root = createRoot(container);
    try {
        await act(async () => root.render(<DashboardEventDetail eventId={10} onBack={vi.fn()} onEditClick={vi.fn()} />));
        expect(container.textContent).toContain('참가자 목록 (3)');
        expect(container.textContent).toContain('참가 확정 1명 · 승인 대기 1명 · 동의 대기 1명');
        expect(container.querySelectorAll('tbody tr')).toHaveLength(3);
        const history = Array.from(container.querySelectorAll('button')).find(button => button.textContent === '취소·내보냄 (2)')!;
        await act(async () => history.click());
        expect(container.querySelectorAll('tbody tr')).toHaveLength(2);
        expect(container.textContent).toContain('회원 4');
        expect(container.textContent).toContain('회원 5');
    } finally {
        await act(async () => root.unmount()); container.remove();
    }
});

it('renders unified member + non-member roster, filters non-members, and approves a non-member application', async () => {
    vi.stubGlobal('alert', vi.fn());
    api.getEventDashboard.mockResolvedValue({
        id: 10,
        eventCode: 'EV-20270001',
        title: '2027 KUSBF 대학 연합 스노보드 대회',
        status: 'OPEN',
        planningMode: 'MANAGER_PLANNED',
        startsAt: '2027-01-18T09:00:00',
        capacity: 50,
        joinedCount: 2,
        joinPolicy: 'APPROVAL_REQUIRED',
        hostCrewName: '연세대 스노보드부',
        coHostCrewName: '한양대 설원',
        allowNonMemberApplications: true,
    });
    nonMemberApi.listUnifiedEventRoster.mockResolvedValue([
        {
            participantType: 'MEMBER',
            participantKey: 'MEMBER-1',
            participantId: 1,
            userId: 101,
            receiptCode: null,
            name: '이회원',
            schoolName: '연세대학교',
            crewName: '연세대 스노보드부',
            studentNumber: '20240001',
            maskedPhone: '010-****-1111',
            convertedFromNonMember: true,
            status: 'JOINED',
            paymentStatus: 'PAID',
            managerMemo: null,
            joinedAt: '2026-12-01T10:00:00',
            consentAnswers: [],
            canApprove: false,
            canRemove: true,
        },
        {
            participantType: 'NON_MEMBER',
            participantKey: 'NON_MEMBER-2',
            participantId: 2,
            userId: null,
            receiptCode: 'EG-00000123',
            name: '박외부',
            schoolName: '고려대학교',
            crewName: '고려대 스노우폭스',
            studentNumber: null,
            maskedPhone: '010-****-2222',
            convertedFromNonMember: false,
            status: 'PENDING',
            paymentStatus: 'UNPAID',
            managerMemo: null,
            joinedAt: '2026-12-01T11:00:00',
            consentAnswers: [{ consentItemId: 1, title: '출전 종목', agreed: null, responseText: '프리스타일' },
                { consentItemId: 2, title: '복용 약물', agreed: null, responseText: null, masked: true }],
            canApprove: true,
            canRemove: false,
        },
    ]);
    nonMemberApi.updateNonMemberParticipantStatus.mockResolvedValue({});
    const container = document.createElement('div');
    document.body.append(container);
    const root = createRoot(container);
    try {
        await act(async () => root.render(<DashboardEventDetail eventId={10} onBack={vi.fn()} onEditClick={vi.fn()} />));
        expect(container.textContent).toContain('연세대 스노보드부 × 한양대 설원');
        expect(container.textContent).toContain('비회원 신청 링크');
        expect(container.textContent).toContain('학생계정 전환');
        expect(container.textContent).toContain('EG-00000123');

        // Filter to non-members only
        const nonMemberFilter = Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('비회원 (1)'))!;
        await act(async () => nonMemberFilter.click());
        expect(container.querySelectorAll('tbody tr')).toHaveLength(1);
        expect(container.textContent).toContain('박외부');
        // A hidden answer is neither shown nor mistaken for a refusal.
        expect(container.textContent).toContain('복용 약물: 비공개');
        expect(container.textContent).toContain('응답 시트에서 권한이 있는 운영진만');
        expect(container.textContent).not.toContain('미동의');

        // Approve the non-member
        const approveBtn = container.querySelector<HTMLButtonElement>('button[aria-label="박외부 승인"]')!;
        await act(async () => approveBtn.click());
        expect(nonMemberApi.updateNonMemberParticipantStatus).toHaveBeenCalledWith(10, 'EG-00000123', 'JOINED');
    } finally {
        await act(async () => root.unmount());
        container.remove();
    }
});
