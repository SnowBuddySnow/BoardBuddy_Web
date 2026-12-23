// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as houseApi from '../services/seasonHouse';
import * as matrixApi from '@boardbuddy/shared/services/seasonHouseMatrix';
import * as crewApi from '../services/crew';
import * as cleaningApi from '@boardbuddy/shared/services/cleaningDraw';
import SeasonHouseMatrix from './SeasonHouseMatrix';
import { addStayDays } from '@boardbuddy/shared/lib/stayDate';

vi.mock('@boardbuddy/shared/services/seasonHouseMatrix', async () => {
  const actual = await vi.importActual<typeof import('@boardbuddy/shared/services/seasonHouseMatrix')>('@boardbuddy/shared/services/seasonHouseMatrix');
  return {
    ...actual,
    getSeasonHouseMatrix: vi.fn(),
    listMemberManagerNotes: vi.fn(),
    addMemberManagerNote: vi.fn(),
    deleteMemberManagerNote: vi.fn(),
    updateMemberManagerNote: vi.fn(),
    upsertStayCharge: vi.fn(),
    updateSeasonHousePolicy: vi.fn(),
    reviewReservation: vi.fn(),
  };
});

const flagState = vi.hoisted(() => ({ flags: {} as Record<string, boolean> }));
vi.mock('../hooks/useFeatureFlags', () => ({ useFeatureFlags: () => flagState.flags }));

vi.mock('@boardbuddy/shared/services/cleaningDraw', () => ({
  getCleaningDay: vi.fn(async () => ({ date: '2026-12-10', eligibleMembers: [], draws: [] })),
  previewCleaningDraw: vi.fn(),
  confirmCleaningDraw: vi.fn(),
}));

vi.mock('../services/crew', async () => ({
  ...await vi.importActual<typeof import('../services/crew')>('../services/crew'),
  deleteReservation: vi.fn(),
  getReservationDetail: vi.fn(async () => ({ reservations: [] })),
}));

vi.mock('../services/seasonHouse', async () => ({
  ...await vi.importActual<typeof import('../services/seasonHouse')>('../services/seasonHouse'),
  approveWaitlistByCrew: vi.fn(),
}));
const showModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
const closeDialog = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');

const sampleMatrix: matrixApi.SeasonHouseMatrixView = {
  crewId: 10,
  crewName: 'Alpine',
  from: '2026-12-01',
  to: '2026-12-14',
  serverNowKst: '2026-12-10T12:00:00',
  policy: {
    active: true,
    dailyCapacity: 12,
    capacityLimited: true,
    teachingEnabled: false,
    openDayOfWeek: 'WEDNESDAY',
    openTimeKst: '20:00:00',
    openOffsetDays: 7,
    bookingWindowDays: 7,
    cancelCutoffDayOffset: 0,
    cancelCutoffTimeKst: '04:00:00',
    guestEnabled: true,
    guestApprovalMode: 'INVITE_REQUIRED',
    guestDailyCapacity: 3,
    guestPerNightFeeKrw: 25000,
  },
  passPlans: [],
  days: Array.from({ length: 14 }, (_, idx) => {
    const day = String(idx + 1).padStart(2, '0');
    return {
      date: `2026-12-${day}`,
      pastCutoff: idx + 1 <= 10,
      cancelCutoffAtKst: `2026-12-${day}T04:00:00`,
      confirmedCount: idx === 11 ? 2 : 0,
      confirmedGuestCount: idx === 11 ? 1 : 0,
      waitingCount: 0,
      pendingApprovalCount: 0,
    };
  }),
  internalEvents: [
    {
      eventId: 90,
      publicCode: 'EV001',
      title: '대청소',
      activityType: 'CLEANING',
      startsAt: '2026-12-12T18:00:00',
      endsAt: '2026-12-12T20:00:00',
    },
  ],
  members: [
    {
      membershipId: 2,
      accountId: 20,
      name: '한지우',
      studentNumber: '24001',
      role: 'CREW_MEMBER',
      pass: {
        passId: 101,
        planId: null,
        name: '예약금형 10박권',
        startsOn: '2026-11-01',
        endsOn: '2027-04-30',
        totalNights: 10,
        usedNights: 1,
        reservedNights: 0,
        remainingNights: 9,
        perNightFeeKrw: 10000,
        passCharge: {
          id: 500,
          chargeKind: 'PASS_FEE',
          memberSeasonPassId: 101,
          reservationId: null,
          amountKrw: 100000,
          paymentStatus: 'PAID',
          depositorName: '한지우',
          paidAt: '2026-11-02T10:00:00',
          note: null,
        },
      },
      penaltyPoints: 1,
      noteCount: 1,
      latestNotePreview: '청소 미흡',
      cells: {
        '2026-12-12': {
          reservationId: 700,
          status: 'CONFIRMED',
          stayCompleted: true,
          waitlistPosition: null,
          teachingRequested: false,
          managerMemo: null,
          usageCharge: {
            id: 501,
            chargeKind: 'STAY_USAGE_FEE',
            memberSeasonPassId: null,
            reservationId: 700,
            amountKrw: 10000,
            paymentStatus: 'UNPAID',
            depositorName: null,
            paidAt: null,
            note: null,
          },
        },
      },
    },
    {
      membershipId: 1,
      accountId: 10,
      name: '강민준',
      studentNumber: '22001',
      role: 'CREW_CAPTAIN',
      pass: null,
      penaltyPoints: 0,
      noteCount: 0,
      latestNotePreview: null,
      cells: {},
    },
  ],
  guests: [
    {
      guestId: 300,
      guestCode: 'GU001',
      name: '서게스트',
      maskedPhone: '010-****-4821',
      phoneVerifiedAt: '2026-12-09T10:00:00',
      invitedByName: '강민준',
      cells: {
        '2026-12-12': {
          reservationId: 701,
          status: 'CONFIRMED',
          stayCompleted: false,
          waitlistPosition: null,
          teachingRequested: false,
          managerMemo: null,
          usageCharge: {
            id: 502,
            chargeKind: 'STAY_USAGE_FEE',
            memberSeasonPassId: null,
            reservationId: 701,
            amountKrw: 25000,
            paymentStatus: 'UNPAID',
            depositorName: null,
            paidAt: null,
            note: null,
          },
        },
      },
    },
  ],
};

describe('SeasonHouseMatrix', () => {
  let root: ReturnType<typeof createRoot>;
  let container: HTMLDivElement;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); } });
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue(sampleMatrix);
    flagState.flags = {};
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    if (showModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', showModal); else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    if (closeDialog) Object.defineProperty(HTMLDialogElement.prototype, 'close', closeDialog); else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const typeInto = (selector: string, value: string) => act(async () => {
    const field = container.querySelector<HTMLTextAreaElement>(selector)!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });

  it('renders Korean alphabetical member rows, weekly headers, internal events, and verified guests', async () => {
    await act(async () => {
      root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />);
    });

    const rowHeaders = Array.from(container.querySelectorAll('tbody th[scope="row"]')).map((el) => el.textContent || '');
    const gangIdx = rowHeaders.findIndex((text) => text.includes('강민준'));
    const hanIdx = rowHeaders.findIndex((text) => text.includes('한지우'));
    expect(gangIdx).toBeGreaterThanOrEqual(0);
    expect(hanIdx).toBeGreaterThan(gangIdx);

    const text = container.textContent || '';
    expect(text).toContain('11-30 ~ 12-06');
    expect(text).toContain('12-07 ~ 12-13');
    expect(text).toContain('대청소');
    expect(text).toContain('서게스트');
    expect(text).toContain('게스트 · 강민준');
    expect(text).toContain('벌1');
    expect(text).toContain('9/10');
    expect(text).not.toContain('잔여 9/10');
    expect(text).toContain('10박 중 9박 남음');
  });
  it('waits for the crew instead of requesting crew 0, then loads without an error banner (#93)', async () => {
    await act(async () => root.render(<SeasonHouseMatrix crewId={null} crewResolved={false} onBack={() => {}} />));
    expect(matrixApi.getSeasonHouseMatrix).not.toHaveBeenCalled();
    expect(container.querySelector('[role="status"]')?.textContent).toContain('크루 정보를 불러오는 중이에요');

    await act(async () => root.render(<SeasonHouseMatrix crewId={10} crewResolved onBack={() => {}} />));
    expect(vi.mocked(matrixApi.getSeasonHouseMatrix).mock.calls.every(([crewId]) => crewId === 10)).toBe(true);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('explains a missing crew once the lookup has finished', async () => {
    const back = vi.fn();
    await act(async () => root.render(<SeasonHouseMatrix crewId={null} crewResolved onBack={back} />));
    expect(matrixApi.getSeasonHouseMatrix).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('운영 중인 크루를 찾지 못했어요');
  });

  it('offers one canonical settings action', async () => {
    const open = vi.fn();
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} onOpenSettings={open} />));
    const actions = Array.from(container.querySelectorAll('button')).filter(button => button.textContent?.includes('시즌방 설정'));
    expect(actions).toHaveLength(1);
    await act(async () => actions[0].click());
    expect(open).toHaveBeenCalledOnce();
  });

  it('moves within the continuous range using month labels without a separate input or another fetch', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-30T03:00:00Z'));
    const days = Array.from({ length: 42 }, (_, index) => ({ ...sampleMatrix.days[0], date: addStayDays('2026-12-28', index) }));
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue({ ...sampleMatrix, from: days[0].date, to: days[days.length - 1].date, days });
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={vi.fn()} />));
    expect(container.querySelector('input[type="month"]')).toBeNull();
    const dates = () => [...container.querySelectorAll<HTMLElement>('th[data-day-col]')].map(head => head.dataset.dayCol);
    expect(dates()).toEqual(days.map(day => day.date));
    const january = container.querySelector<HTMLElement>('th[data-day-col="2027-01-01"]')!;
    const december = container.querySelector<HTMLElement>('th[data-day-col="2026-12-28"]')!;
    Object.defineProperty(january, 'offsetLeft', { value: 1500 });
    Object.defineProperty(december, 'offsetLeft', { value: 240 });
    const scroller = january.closest<HTMLElement>('.sh-matrix-scroller')!;
    const monthButton = (name: string) => [...container.querySelectorAll('[role="group"][aria-label="월"] button')].find(button => button.textContent === name) as HTMLButtonElement;
    await act(async () => monthButton('2027년 01월').click());
    expect(scroller.scrollLeft).toBe(1270);
    await act(async () => monthButton('2026년 12월').click());
    expect(scroller.scrollLeft).toBe(10);
    expect(matrixApi.getSeasonHouseMatrix).toHaveBeenCalledOnce();
    expect(dates()).toEqual(days.map(day => day.date));
  });

  const renderPartnerCell = async (status: matrixApi.MatrixReservationStatus, guest: boolean, rowCrewId = 20) => {
    const cell = { ...sampleMatrix.members[0].cells['2026-12-12'], reservationId: 902, bookingCrewId: 20, status, stayCompleted: false, usageCharge: null, waitlistReason: 'HOUSE_FULL' as const };
    const matrix = { ...sampleMatrix, shared: true, members: [],
      partnerMembers: guest ? [] : [{ accountId: 90, crewId: 20, crewName: '다른 크루', crewShortName: '상대', crewColor: 'BLUE', name: '파트너', cells: { '2026-12-12': cell } }],
      guests: guest ? [{ ...sampleMatrix.guests[0], name: '상대게스트', crewId: rowCrewId, maskedPhone: null, phoneVerifiedAt: null, cells: { '2026-12-12': cell } }] : [],
    };
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue(matrix);
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const name = guest ? '상대게스트' : '파트너';
    const cellButton = Array.from(container.querySelectorAll('button')).find(b => b.getAttribute('aria-label')?.includes(name) && b.getAttribute('aria-label')?.includes('2026-12-12'))!;
    await act(async () => cellButton.click());
    return container.querySelector<HTMLDialogElement>('dialog[aria-labelledby="stay-detail-title"]')!;
  };

  it.each(['PENDING_APPROVAL', 'CONFIRMED', 'WAITING'] as const)('keeps partner member %s modal read-only except shared waitlist approval', async status => {
    const dialog = await renderPartnerCell(status, false);
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).not.toMatch(/운영진 예외 취소|예약 취소|관리 정보 저장|이용금 입력/);
    const actions = Array.from(dialog.querySelectorAll('button')).map(b => b.textContent?.trim());
    expect(actions).not.toContain('승인'); expect(actions).not.toContain('반려');
    expect(actions.includes('대기자 직접 승인')).toBe(status === 'WAITING');
  });
  it.each(['PENDING_APPROVAL', 'CONFIRMED', 'WAITING'] as const)('treats partner guest %s cells as partner cells too', async status => {
    const dialog = await renderPartnerCell(status, true);
    expect(dialog.textContent).not.toMatch(/운영진 예외 취소|예약 취소|관리 정보 저장|이용금 입력/);
    const actions = Array.from(dialog.querySelectorAll('button')).map(b => b.textContent?.trim());
    expect(actions).not.toContain('승인'); expect(actions).not.toContain('반려');
    expect(actions.includes('대기자 직접 승인')).toBe(status === 'WAITING');
    expect(container.querySelector('[title*="연락처 비공개"]')).not.toBeNull();
  });
  it('approves a late member application into a full house only after an explicit override', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(matrixApi.reviewReservation)
      .mockRejectedValueOnce({ isAxiosError: true, response: { status: 409, data: { message: '방 총 정원(12명)이 가득 차 있습니다.', data: { errorCode: 'CAPACITY_OVERRIDE_REQUIRED' } } } })
      .mockResolvedValueOnce(undefined);
    const base = sampleMatrix.members[0];
    const member = { ...base, cells: { '2026-12-12': { ...base.cells['2026-12-12'], status: 'PENDING_APPROVAL' as const, stayCompleted: false, lateApplication: true } } };
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue({ ...sampleMatrix, members: [member, sampleMatrix.members[1]] });
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const cellButton = Array.from(container.querySelectorAll('button')).find(b => b.getAttribute('aria-label')?.includes('한지우') && b.getAttribute('aria-label')?.includes('2026-12-12'))!;
    await act(async () => cellButton.click());
    const dialog = container.querySelector<HTMLDialogElement>('dialog[aria-labelledby="stay-detail-title"]')!;
    expect(dialog.textContent).toContain('마감 후 신청 · 승인 대기 중');
    const approve = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.trim() === '승인')!;
    await act(async () => approve.click());
    expect(confirm).toHaveBeenCalledExactlyOnceWith('이 날은 이미 정원이 가득 찼어요.\n정원을 넘겨서 승인할까요?');
    expect(matrixApi.reviewReservation).toHaveBeenNthCalledWith(1, 10, 700, true, false);
    expect(matrixApi.reviewReservation).toHaveBeenNthCalledWith(2, 10, 700, true, true);
    expect(container.textContent).toContain('추가 신청을 정원 초과로 승인했습니다.');
  });

  it('asks the same single capacity question before force-approving a waitlisted stay', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(houseApi.approveWaitlistByCrew)
      .mockRejectedValueOnce({ isAxiosError: true, response: { status: 409, data: { message: '방 총 정원(12명)이 가득 차 있습니다.', data: { errorCode: 'CAPACITY_OVERRIDE_REQUIRED' } } } })
      .mockResolvedValueOnce(undefined as never);
    const dialog = await renderPartnerCell('WAITING', false);
    const approve = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.trim() === '대기자 직접 승인')!;
    await act(async () => approve.click());
    expect(confirm).toHaveBeenCalledExactlyOnceWith('이 날은 이미 정원이 가득 찼어요.\n정원을 넘겨서 승인할까요?');
    expect(houseApi.approveWaitlistByCrew).toHaveBeenNthCalledWith(1, 10, 902, false);
    expect(houseApi.approveWaitlistByCrew).toHaveBeenNthCalledWith(2, 10, 902, true);
  });

  it('does not reinterpret an unrelated 409 as permission to override capacity', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.mocked(houseApi.approveWaitlistByCrew).mockRejectedValue({ isAxiosError: true, response: { status: 409, data: { message: '설정 충돌', data: { errorCode: 'VERSION_CONFLICT' } } } });
    const dialog = await renderPartnerCell('WAITING', false);
    const approve = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.trim() === '대기자 직접 승인')!;
    await act(async () => approve.click());
    expect(houseApi.approveWaitlistByCrew).toHaveBeenCalledOnce();
    expect(houseApi.approveWaitlistByCrew).toHaveBeenCalledWith(10, 902, false);
    expect(confirm).not.toHaveBeenCalled();
    expect(container.textContent).toContain('설정 충돌');
  });

  it('opens a stay with the same header as the crew calendar and folds the exception cancel away', async () => {
    vi.mocked(crewApi.getReservationDetail).mockResolvedValue({ reservations: [
      { reservationId: 700, participantGender: 'FEMALE', memberRole: 'CREW_MANAGER', participantPhoneNumber: '+821012345678' },
    ] } as unknown as Awaited<ReturnType<typeof crewApi.getReservationDetail>>);
    // 12/5 is past its cancellation deadline in the sample.
    const member = { ...sampleMatrix.members[0], cells: { '2026-12-05': sampleMatrix.members[0].cells['2026-12-12'] } };
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue({ ...sampleMatrix, members: [member, sampleMatrix.members[1]] });
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const cellButton = Array.from(container.querySelectorAll('button')).find(b => b.getAttribute('aria-label')?.includes('한지우') && b.getAttribute('aria-label')?.includes('2026-12-05'))!;
    await act(async () => cellButton.click());
    expect(crewApi.getReservationDetail).toHaveBeenCalledWith(10, '2026-12-05');
    const dialog = container.querySelector<HTMLDialogElement>('dialog[aria-labelledby="stay-detail-title"]')!;
    const title = dialog.querySelector('#stay-detail-title')!;
    expect(title.querySelector('[data-role="CREW_MANAGER"]')).not.toBeNull();
    expect(title.querySelector('[data-gender="FEMALE"]')).not.toBeNull();
    expect(dialog.textContent).toContain('2026.12.05 · 운영진 · 이용 완료');
    expect(dialog.textContent).not.toContain('크루원 ·');
    expect(dialog.querySelector('a[href="tel:+821012345678"]')).not.toBeNull();
    // Past the deadline: the exception cancel and its notice stay folded until asked for.
    expect(dialog.textContent).not.toContain('운영진 예외 취소');
    expect(dialog.textContent).not.toContain('마감이 지나');
    const more = Array.from(dialog.querySelectorAll('button')).find(b => b.textContent?.includes('더보기'))!;
    expect(more.getAttribute('aria-expanded')).toBe('false');
    await act(async () => more.click());
    expect(dialog.textContent).toContain('마감이 지나 크루원은 직접 취소할 수 없어요');
  });

  it('uses booking crew for a shared guest identity whose latest row belongs to our crew', async () => {
    const dialog = await renderPartnerCell('CONFIRMED', true, 10);
    expect(dialog.textContent).not.toMatch(/운영진 예외 취소|예약 취소|관리 정보 저장|이용금 입력/);
  });

  it('shows the guide marks in a fixed legend, shades today and keeps names to four characters', async () => {
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const legend = container.querySelector('[aria-label="표 기호"]')!;
    expect(legend.textContent).toMatch(/●.*숙박.*△.*대기.*◇.*승인 대기.*!.*미입금.*오늘/);
    const origin = container.querySelector('thead .sh-origin-cell')!;
    expect(origin.textContent).toBe('일자이름');
    expect(container.querySelector('thead .sh-sticky-pass')?.textContent).toBe('잔여이용권');
    expect(container.textContent).not.toContain('크루원(가나다)');
    const names = Array.from(container.querySelectorAll('tbody th[scope="row"] button > span:first-child')).map(el => el.textContent ?? '');
    expect(names.every(name => Array.from(name).length <= 4)).toBe(true);
  });

  it('names the applied filter on the button and offers a way back when nothing is unpaid', async () => {
    const clean = { ...sampleMatrix, members: sampleMatrix.members.map(m => ({ ...m, pass: m.pass ? { ...m.pass, passCharge: null } : m.pass,
      cells: Object.fromEntries(Object.entries(m.cells).map(([k, c]) => [k, { ...c, usageCharge: null }])) })),
      guests: sampleMatrix.guests.map(g => ({ ...g, cells: Object.fromEntries(Object.entries(g.cells).map(([k, c]) => [k, { ...c, usageCharge: null }])) })) };
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue(clean);
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} initialScope="unpaid" onBack={() => {}} />));
    const toggle = container.querySelector<HTMLButtonElement>('[aria-controls="season-house-matrix-filters"]')!;
    expect(toggle.textContent).toBe('필터 · 미입금');
    expect(toggle.className).toContain('border-2');
    expect(container.textContent).toContain('미입금 숙박이 없어요');
    const all = Array.from(container.querySelectorAll('button')).find(b => b.textContent === '전체 보기')!;
    await act(async () => all.click());
    expect(container.textContent).not.toContain('미입금 숙박이 없어요');
    expect(toggle.textContent).toBe('필터');
    expect(container.querySelectorAll('tbody th[scope="row"]').length).toBeGreaterThan(0);
  });

  it('marks an unpaid pass with a red number and the legend mark', async () => {
    const unpaid = { ...sampleMatrix, members: sampleMatrix.members.map((m, i) => i === 0 && m.pass
      ? { ...m, pass: { ...m.pass, passCharge: { ...(m.pass.passCharge ?? { amountKrw: 50000 }), paymentStatus: 'UNPAID' as const } } } : m) };
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue(unpaid as typeof sampleMatrix);
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const cell = container.querySelector('tbody .sh-sticky-pass:has(.sh-pass-unpaid)');
    expect(cell).not.toBeNull();
    expect(cell!.querySelector('.sh-pass-value')!.className).toContain('text-rose-700');
    expect(cell!.textContent).toContain('이용권 미입금');
  });

  it('highlights the unpaid count only when something is unpaid', async () => {
    const clean = { ...sampleMatrix, members: sampleMatrix.members.map(m => ({ ...m, pass: m.pass ? { ...m.pass, passCharge: null } : m.pass,
      cells: Object.fromEntries(Object.entries(m.cells).map(([k, c]) => [k, { ...c, usageCharge: null }])) })),
      guests: sampleMatrix.guests.map(g => ({ ...g, cells: Object.fromEntries(Object.entries(g.cells).map(([k, c]) => [k, { ...c, usageCharge: null }])) })) };
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue(clean);
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const count = Array.from(container.querySelectorAll('strong')).find(el => el.textContent === '0건' && el.parentElement?.textContent?.startsWith('미입금'))!;
    expect(count.className).not.toContain('text-rose-600');
  });

  it('keeps notes and penalties out of the summary and drops the note lock, leaving the penalty badge', async () => {
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const summaries = Array.from(container.querySelectorAll('section[aria-label="조회한 표의 이용 요약"]'));
    expect(summaries).toHaveLength(2);
    summaries.forEach(section => {
      expect(section.textContent).toContain('미입금');
      expect(section.textContent).not.toMatch(/메모|벌점/);
    });
    expect(container.querySelector('[aria-label="비공개 메모 있음"]')).toBeNull();
    expect(container.textContent).toContain('벌1');
  });

  it('discards a late private note response when another member is selected', async () => {
    let finish!: (notes: matrixApi.ManagerNoteView[]) => void;
    const note: matrixApi.ManagerNoteView = { id: 7, membershipId: 2, category: 'GENERAL', occurredOn: null, penaltyDelta: 0, content: '첫 회원의 메모', authorName: '운영진', createdAt: null };
    vi.mocked(matrixApi.listMemberManagerNotes)
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce([{ ...note, membershipId: 1, content: '두 번째 회원의 메모' }]);
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="한지우 이용권과 메모 관리"]')!.click());
    await act(async () => container.querySelector<HTMLDialogElement>('dialog[open]')!.close());
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="강민준 이용권과 메모 관리"]')!.click());
    await act(async () => finish([note]));
    expect(container.querySelector('dialog[open]')!.textContent).toContain('두 번째 회원의 메모');
    expect(container.textContent).not.toContain('첫 회원의 메모');
  });

  it('refreshes the table when a pass payment finishes saving after its dialog closed', async () => {
    let finish!: (charge: matrixApi.StayChargeView) => void;
    vi.mocked(matrixApi.listMemberManagerNotes).mockResolvedValue([]);
    vi.mocked(matrixApi.upsertStayCharge).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="한지우 이용권과 메모 관리"]')!.click());
    await act(async () => Array.from(container.querySelectorAll<HTMLButtonElement>('dialog[open] button')).find(b => b.textContent?.includes('저장'))!.click());
    await act(async () => container.querySelector<HTMLDialogElement>('dialog[open]')!.close());
    const loads = vi.mocked(matrixApi.getSeasonHouseMatrix).mock.calls.length;
    await act(async () => finish(sampleMatrix.members[0].pass!.passCharge!));
    expect(vi.mocked(matrixApi.getSeasonHouseMatrix).mock.calls.length).toBeGreaterThan(loads);
    expect(container.textContent).toContain('한지우님의 이용권/예약금 입금 상태를 저장했습니다.');
    expect(container.querySelector('dialog[open]')).toBeNull();
  });

  it('names the member when a save fails after another dialog opened', async () => {
    let fail!: (error: Error) => void;
    vi.mocked(matrixApi.listMemberManagerNotes).mockResolvedValue([]);
    vi.mocked(matrixApi.upsertStayCharge).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="한지우 이용권과 메모 관리"]')!.click());
    await act(async () => Array.from(container.querySelectorAll<HTMLButtonElement>('dialog[open] button')).find(b => b.textContent?.includes('저장'))!.click());
    await act(async () => container.querySelector<HTMLDialogElement>('dialog[open]')!.close());
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="강민준 이용권과 메모 관리"]')!.click());
    await act(async () => fail(new Error('synthetic')));
    expect(container.textContent).toContain('한지우님: ');
    expect(container.querySelector('dialog[open]')!.textContent).toContain('강민준');

    // Saving for the second member refreshes the table; the first member's failure must survive it.
    vi.mocked(matrixApi.addMemberManagerNote).mockResolvedValueOnce({ id: 8, membershipId: 1, category: 'GENERAL', occurredOn: null, penaltyDelta: 0, content: '메모', authorName: '운영진', createdAt: null });
    await typeInto('textarea[placeholder^="벌점 사유"]', '메모');
    await act(async () => Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('메모 추가'))!.click());
    expect(container.textContent).toContain('운영진 비공개 메모를 기록했습니다.');
    expect(container.textContent).toContain('한지우님: ');
    await act(async () => Array.from(container.querySelectorAll('button')).find(b => b.textContent === '확인')!.click());
    expect(container.textContent).not.toContain('한지우님: ');
  });

  it('reports a note edit that fails after its dialog closed', async () => {
    let fail!: (error: Error) => void;
    vi.mocked(matrixApi.listMemberManagerNotes).mockResolvedValue([{ id: 7, membershipId: 2, category: 'GENERAL', occurredOn: null, penaltyDelta: 0, content: '원래 메모', authorName: '운영진', createdAt: null }]);
    vi.mocked(matrixApi.updateMemberManagerNote).mockImplementationOnce(() => new Promise((_, reject) => { fail = reject; }));
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="한지우 이용권과 메모 관리"]')!.click());
    const button = (label: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent === label)!;
    await act(async () => button('메모 수정').click());
    await typeInto('textarea[aria-label="수정할 관리 메모"]', '고친 메모');
    await act(async () => button('메모 저장').click());
    await act(async () => container.querySelector<HTMLDialogElement>('dialog[open]')!.close());
    await act(async () => fail(new Error('synthetic')));
    expect(container.textContent).toContain('한지우님: ');
  });

  it('keeps the dates on screen when a note edit finishes after its dialog closed and the dates moved', async () => {
    let finish!: (note: matrixApi.ManagerNoteView) => void;
    const note: matrixApi.ManagerNoteView = { id: 7, membershipId: 2, category: 'GENERAL', occurredOn: null, penaltyDelta: 0, content: '원래 메모', authorName: '운영진', createdAt: null };
    vi.mocked(matrixApi.listMemberManagerNotes).mockResolvedValue([note]);
    vi.mocked(matrixApi.updateMemberManagerNote).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="한지우 이용권과 메모 관리"]')!.click());
    const button = (label: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent === label)!;
    await act(async () => button('메모 수정').click());
    await typeInto('textarea[aria-label="수정할 관리 메모"]', '고친 메모');
    await act(async () => button('메모 저장').click());
    await act(async () => container.querySelector<HTMLDialogElement>('dialog[open]')!.close());
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="다음 6주 불러오기"]')!.click());
    const requested = () => vi.mocked(matrixApi.getSeasonHouseMatrix).mock.calls.map(call => call[2]);
    const latest = requested().sort().pop();
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockClear();
    await act(async () => finish({ ...note, content: '고친 메모' }));
    expect(requested()).toContain(latest);
  });

  it('does not reuse an answer from before the save', async () => {
    const unpaid = structuredClone(sampleMatrix);
    unpaid.members[0].pass!.passCharge!.paymentStatus = 'UNPAID';
    let finishSave!: (charge: matrixApi.StayChargeView) => void;
    let finishOld!: (matrix: matrixApi.SeasonHouseMatrixView) => void;
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue(unpaid);
    vi.mocked(matrixApi.listMemberManagerNotes).mockResolvedValue([]);
    vi.mocked(matrixApi.upsertStayCharge).mockImplementationOnce(() => new Promise(resolve => { finishSave = resolve; }));
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="한지우 이용권과 메모 관리"]')!.click());
    await act(async () => Array.from(container.querySelectorAll<HTMLButtonElement>('dialog[open] button')).find(b => b.textContent?.includes('저장'))!.click());
    await act(async () => container.querySelector<HTMLDialogElement>('dialog[open]')!.close());
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; }));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="다음 6주 불러오기"]')!.click());
    const slow = vi.mocked(matrixApi.getSeasonHouseMatrix).mock.calls.slice(-1)[0];
    let finishNew!: (matrix: matrixApi.SeasonHouseMatrixView) => void;
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockResolvedValue(sampleMatrix)
      .mockImplementationOnce(() => new Promise(resolve => { finishNew = resolve; }));
    await act(async () => finishSave(sampleMatrix.members[0].pass!.passCharge!));
    await act(async () => finishOld(unpaid));
    vi.mocked(matrixApi.getSeasonHouseMatrix).mockClear();
    await act(async () => finishNew(sampleMatrix));
    expect(vi.mocked(matrixApi.getSeasonHouseMatrix).mock.calls).toContainEqual(slow);
  });

  it('replaces the "recorded" banner after a private note is deleted', async () => {
    const note: matrixApi.ManagerNoteView = { id: 7, membershipId: 2, category: 'GENERAL', occurredOn: null, penaltyDelta: 0, content: '테스트 메모', authorName: '운영진', createdAt: '2026-12-10T11:10:00' };
    vi.mocked(matrixApi.listMemberManagerNotes).mockResolvedValue([]);
    vi.mocked(matrixApi.addMemberManagerNote).mockResolvedValue(note);
    vi.mocked(matrixApi.deleteMemberManagerNote).mockResolvedValue(undefined);
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="한지우 이용권과 메모 관리"]')!.click());
    const textarea = container.querySelector<HTMLTextAreaElement>('textarea[placeholder^="벌점 사유"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, '테스트 메모');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => Array.from(container.querySelectorAll('button')).find(b => b.textContent?.includes('메모 추가'))!.click());
    expect(container.textContent).toContain('운영진 비공개 메모를 기록했습니다.');

    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="메모 삭제"]')!.click());

    expect(matrixApi.deleteMemberManagerNote).toHaveBeenCalledWith(10, 2, 7);
    expect(container.textContent).toContain('운영진 비공개 메모를 삭제했습니다.');
    expect(container.textContent).not.toContain('운영진 비공개 메모를 기록했습니다.');
  });

  it('hides the cleaning draw while its release flag is off or missing', async () => {
    flagState.flags = { 'cleaning-draw': false };
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    expect(Array.from(container.querySelectorAll('button')).some(b => b.textContent === '청소 뽑기')).toBe(false);
    flagState.flags = {};
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    expect(Array.from(container.querySelectorAll('button')).some(b => b.textContent === '청소 뽑기')).toBe(false);
    expect(cleaningApi.getCleaningDay).not.toHaveBeenCalled();
  });

  it('closes an open draw when the flag turns off and does not reopen it when the flag returns', async () => {
    const render = () => act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const drawButton = () => Array.from(container.querySelectorAll('button')).find(b => b.textContent === '청소 뽑기');
    flagState.flags = { 'cleaning-draw': true };
    await render();
    await act(async () => drawButton()!.click());
    expect(container.querySelector('dialog[open]')).not.toBeNull();
    expect(cleaningApi.getCleaningDay).toHaveBeenCalledTimes(1);

    flagState.flags = { 'cleaning-draw': false };
    await render();
    expect(container.querySelector('dialog[open]')).toBeNull();
    expect(drawButton()).toBeUndefined();

    flagState.flags = { 'cleaning-draw': true };
    await render();
    expect(drawButton()).toBeDefined();
    expect(container.querySelector('dialog[open]')).toBeNull();
    expect(cleaningApi.getCleaningDay).toHaveBeenCalledTimes(1);
  });

  it('offers the cleaning draw when its release flag is on', async () => {
    flagState.flags = { 'cleaning-draw': true };
    await act(async () => root.render(<SeasonHouseMatrix crewId={10} onBack={() => {}} />));
    const open = Array.from(container.querySelectorAll('button')).find(b => b.textContent === '청소 뽑기');
    expect(open).toBeDefined();
    await act(async () => open!.click());
    expect(container.querySelector('dialog[open]')).not.toBeNull();
  });
});
