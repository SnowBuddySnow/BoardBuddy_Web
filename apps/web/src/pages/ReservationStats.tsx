import { useReservationAdmission, ReservationDateFailed } from '../hooks/useReservationAdmission';
import ApplicationQueueNotice from '../components/ApplicationQueueNotice';
import { ParticipantGenderMark } from '../components/reservation/participantGender';
import RosterViewMenu from '../components/reservation/RosterViewMenu';
import { useShowParticipantGender } from '../components/reservation/useShowParticipantGender';
import { canConfirmUnpaid, effectiveSettlement } from '@boardbuddy/shared/lib/settlement';
import { hasGenderData, compareRoster, leadRole, matchesGender, visibleRosterFilters, visibleToViewer, type RosterFilter, type RosterSort } from '@boardbuddy/shared/lib/rosterOrder';
import { RoleCrown } from '../components/reservation/RoleCrown';
import { managerCancelOverride, reviewReservation, upsertStayCharge, type StayChargeView } from '@boardbuddy/shared/services/seasonHouseMatrix';
import { parseStayDate, validStayKey, stayKey } from '@boardbuddy/shared/lib/stayDate';
import StayPolicyConsent from '../components/reservation/StayPolicyConsent';
import StayDetailSheet, { type StaySheetSaved } from '../components/reservation/StayDetailSheet';
import { approveWaitlistByCrew, getBadgeColorStyle, CAPACITY_OVERRIDE_CONFIRM, getSeasonHouseErrorCode } from '../services/seasonHouse';
import { getApiErrorMessage, getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import ReservationWindowNotice from '../components/ReservationWindowNotice';
import BuddyNote from '../components/BuddyNote';
import '../components/reservation/crew-calendar.css';
import { getReservationSeason } from '@boardbuddy/shared/lib/reservationSeason';
import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronRightIcon, Smile, ChevronDown, RefreshCw } from 'lucide-react';
import ConfirmDialog from '../components/ConfirmDialog';
import { SkeletonCard } from '../components/Skeleton';
import { useFeedback } from '../components/feedback/feedbackContext';
import { Button } from '../components/Button';
import { Calendar } from '../components/Calendar';
import { getCrewInfo, getReservationDetail, getCrewCalendar, cancelReservation, deleteReservation, applyForTeaching, withdrawFromTeaching } from '../services/crew';
import { reservationState } from '@boardbuddy/shared/lib/personalCalendar';
import { getUserInfo } from '../services/user';
import { readBookingDraft, saveBookingDraft } from '../lib/bookingDraft';
import { ReservationDayResponse, CrewCalendarResponse, PaymentStatus, ReservationBookingResponse } from '@boardbuddy/shared/types/api';


interface ReservationStatsProps {
    onBack: () => void;
    readOnly?: boolean;
    title?: string;
    initialDate?: string | null;
    onDateChange?: (date: string) => void;
    onMyCalendarClick?: (date?: string) => void;
    onReservationClick?: (date?: string) => void;
}


export default function ReservationStats({ onBack, onMyCalendarClick, onReservationClick, readOnly = false, title, initialDate, onDateChange }: ReservationStatsProps) {
    const admission = useReservationAdmission();
    const todayDate = new Date();

    // Resume an in-progress booking if this screen was remounted mid-way (Web #73); otherwise start at today.
    const [showGender, setShowGender] = useShowParticipantGender();
    const [draft] = useState(() => {
        if (readOnly) return null;
        const saved = readBookingDraft();
        // Only an actual pick (a selected day) is an in-progress booking; just browsing a month is not.
        if (!saved || saved.day <= 0) return null;
        const [y, m] = saved.month.split('-').map(Number);
        const { start, end } = getReservationSeason();
        const month = new Date(y, m - 1, 1);
        return month >= new Date(start.getFullYear(), start.getMonth(), 1) && month <= end ? { ...saved, monthDate: month } : null;
    });
    const [viewDate, setViewDate] = useState(() => validStayKey(initialDate) ? parseStayDate(initialDate) : draft?.monthDate ?? getReservationSeason().initialDate);
    const currentYear = viewDate.getFullYear();
    const currentMonthIndex = viewDate.getMonth(); // 0-11

    // Check if "Today" is in the currently viewed month/year to highlight it
    const isCurrentMonthView = todayDate.getFullYear() === currentYear && todayDate.getMonth() === currentMonthIndex;
    const todayDay = todayDate.getDate();

    const currentMonthName = `${currentMonthIndex + 1}월`;

    // Calculate days in current month
    const daysInMonth = new Date(currentYear, currentMonthIndex + 1, 0).getDate();

    // Calculate start day of week (0=Sun, 1=Mon, etc.)
    const firstDayOfMonth = new Date(currentYear, currentMonthIndex, 1).getDay();

    const [selectedDay, setSelectedDay] = useState<number>(validStayKey(initialDate) ? parseStayDate(initialDate).getDate() : readOnly ? 0 : draft ? draft.day : isCurrentMonthView ? todayDay : 0);
    const [isExpanded, setIsExpanded] = useState(Boolean(initialDate) || (!readOnly && (draft ? draft.day > 0 : isCurrentMonthView)));
    useEffect(() => { if (validStayKey(initialDate)) { setViewDate(parseStayDate(initialDate)); setSelectedDay(parseStayDate(initialDate).getDate()); setIsExpanded(true); } }, [initialDate]);
    const [crewOpen, setCrewOpen] = useState(false);
    const [confirmCancel, setConfirmCancel] = useState(false);
    const { showResult, toast } = useFeedback();
    const [submitting, setSubmitting] = useState(false);
    const [showProcessing, setShowProcessing] = useState(false);
    useEffect(() => {
        if (!submitting) return;
        const timer = window.setTimeout(() => setShowProcessing(true), 700);
        return () => window.clearTimeout(timer);
    }, [submitting]);
    const [policyDate, setPolicyDate] = useState(() => draft?.day && draft.policyDate === `${draft.month.slice(0, 8)}${String(draft.day).padStart(2, '0')}` ? draft.policyDate : '');
    useEffect(() => {
        if (readOnly) return;
        saveBookingDraft({ month: `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-01`, day: selectedDay, policyDate });
    }, [readOnly, currentYear, currentMonthIndex, selectedDay, policyDate]);
    const [approvingWaitlistId, setApprovingWaitlistId] = useState<number | null>(null);
    const [crewFilter, setCrewFilter] = useState<'ALL' | number>('ALL');
    const mutationBusy = useRef(false);
    const detailRequests = useRef(new Map<string, Promise<void>>());
    const detailFetchedAt = useRef(new Map<string, number>());
    const [showMySchedule, setShowMySchedule] = useState(false);
    const includeMine = showMySchedule || !readOnly;
    const [crewCapacity, setCrewCapacity] = useState<number | null>(null);
    const [crewId, setCrewId] = useState<number | null>(null);
    const [teachingEnabled, setTeachingEnabled] = useState(false);
    const [myAccountId, setMyAccountId] = useState<number | null>(null);

    // Store fetched reservation details
    const [detailsCache, setDetailsCache] = useState<Partial<Record<string, ReservationDayResponse | null>>>({});

    // Store monthly calendar data (occupancy statuses)
    const [calendarData, setCalendarData] = useState<CrewCalendarResponse | null>(null);

    const [selectedMember, setSelectedMember] = useState<ReservationBookingResponse | null>(null);

    // 기본 groups by crew (운영진 first, 가나다, pending last), 예약순 follows booking order, 이름순 is 가나다 (Web #136).
    const [sortOrder, setSortOrder] = useState<RosterSort>('default');
    const [loadError, setLoadError] = useState('');

    const formatDate = useCallback((day: number) => {
        return `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }, [currentYear, currentMonthIndex]);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const user = await getUserInfo();
                if (!user.crew) throw new Error('membership');
                const crew = await getCrewInfo(user.crew.crewId);
                if (cancelled) return;
                setCrewId(user.crew.crewId);
                setMyAccountId(user.userId ?? null);
                setCrewOpen(crew.seasonHouseActive !== false);
                setTeachingEnabled(crew.teachingEnabled === true);
                if (crew.dailyCapacity) setCrewCapacity(crew.dailyCapacity);
            } catch { if (!cancelled) setLoadError('크루 정보를 불러오지 못했습니다. 승인된 소속과 연결 상태를 확인해 주세요.'); }
        };
        void load(); return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        if (!crewId) return;
        let cancelled = false;
        setLoadError(''); setCalendarData(null);
        getCrewCalendar(crewId, `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-15`, includeMine)
            .then(data => { if (!cancelled) setCalendarData(data); })
            .catch(() => { if (!cancelled) setLoadError('달력 현황을 불러오지 못했습니다. 새로고침 후 다시 확인해 주세요.'); });
        return () => { cancelled = true; };
    }, [crewId, currentYear, currentMonthIndex, includeMine]);

    const fetchDetailForDay = useCallback(async (day: number, refresh = false) => {
        if (!crewId) return; // Wait for crewId

        const dateStr = formatDate(day);
        if (!refresh && Date.now() - (detailFetchedAt.current.get(dateStr) ?? 0) < 15_000) return;
        const pending = detailRequests.current.get(dateStr);
        if (pending) {
            await pending;
            if (!refresh) return;
        }
        // undefined = loading, null = unavailable. A failed refresh must retire all old actions.
        setDetailsCache(prev => ({ ...prev, [dateStr]: undefined }));
        const request = (async () => {
            try {
                const data = await getReservationDetail(crewId, dateStr);
                if ((data?.reservationDate && data.reservationDate !== dateStr) || (data?.crewId && data.crewId !== crewId)) throw new Error('Reservation date mismatch');
                setDetailsCache(prev => ({ ...prev, [dateStr]: data ?? null }));
                detailFetchedAt.current.set(dateStr, Date.now());
            } catch {
                detailFetchedAt.current.delete(dateStr);
                setDetailsCache(prev => ({ ...prev, [dateStr]: null }));
            }
        })().finally(() => detailRequests.current.delete(dateStr));
        detailRequests.current.set(dateStr, request);
        return request;
    }, [crewId, formatDate]);

    // Effect to fetch detail when selectedDay changes
    useEffect(() => {
        if (selectedDay > 0 && crewId) {
            fetchDetailForDay(selectedDay);
        }
    }, [selectedDay, crewId, fetchDetailForDay]);


    // Parse My Schedule Data
    const confirmedDays = calendarData?.my_reservations
        ?.filter(r => r.status === 'confirmed')
        .map(r => parseInt(r.date.split('-')[2], 10)) || [];

    const pendingDays = calendarData?.my_reservations
        ?.filter(r => ['pending', 'waiting', 'pending_approval'].includes(r.status.toLowerCase()))
        .map(r => parseInt(r.date.split('-')[2], 10)) || [];

    /** A late application still under review can be withdrawn after cancellation has closed. */
    const reviewPendingDay = (day: number) =>
        reservationState(calendarData?.my_reservations?.find(r => r.date === formatDate(day))?.status) === 'pending_approval';

    /** What a screen reader hears after the date: how full the day is and whether I have a stay there. */
    const describeDay = (day: number) => {
        const confirmed = calendarData?.calendar?.find(item => item.date === formatDate(day))?.confirmed_count;
        return [
            confirmed !== undefined && `확정 ${confirmed}명`,
            ({ LOW: '여유', MEDIUM: '보통', HIGH: '혼잡' } as Record<string, string>)[getOccupancyStatus(day) ?? ''] ?? '현황 없음',
            confirmedDays.includes(day) ? '내 예약 있음' : pendingDays.includes(day) ? '내 대기 있음' : null,
        ].filter(Boolean).join(', ');
    };

    const handleCreateReservation = async () => {
        if (policyDate !== formatDate(selectedDay)) return;
        if (readOnly || (currentMonthIndex >= 3 && currentMonthIndex <= 8) || !crewOpen || mutationBusy.current || !detailsCache[formatDate(selectedDay)]?.bookable) return;
        if (!crewId) {
            alert("크루 정보를 불러오는 중입니다. 잠시 후 다시 시도해주세요.");
            return;
        }

        const dateStr = formatDate(selectedDay);

        try {
            mutationBusy.current = true; setShowProcessing(false); setSubmitting(true);
            const booking = await admission.reserveDate(crewId, dateStr);
            setPolicyDate('');
            showResult(booking.status === 'PENDING_APPROVAL'
                ? { tone: 'waiting', title: `${currentMonthIndex + 1}/${selectedDay} 추가 신청을 접수했어요`, body: '운영진이 승인하면 확정되고 알림으로 알려드려요.' }
                : booking.status === 'WAITING'
                ? { tone: 'waiting', title: `${currentMonthIndex + 1}/${selectedDay} 대기 ${booking.waitlistPosition ?? '-'}번으로 신청했어요`, body: '자리가 나면 자동으로 확정되고 알림으로 알려드려요.', actions: onMyCalendarClick ? [{ label: '닫기' }, { label: '내 일정 보기', primary: true, onClick: onMyCalendarClick }] : undefined }
                : { tone: 'success', title: `${currentMonthIndex + 1}/${selectedDay} 예약이 확정됐어요`, body: teachingEnabled ? '강습이 필요하면 아래에서 바로 신청할 수 있어요.' : '즐거운 시즌방 되세요!' });
            // Refresh data
            const calDateStr = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-15`;
            const data = await getCrewCalendar(crewId, calDateStr, includeMine);
            setCalendarData(data);
            await fetchDetailForDay(selectedDay, true);
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') return;
            if (error instanceof ReservationDateFailed) {
                showResult({ tone: 'error', title: '예약하지 못했어요', body: error.message }); return;
            }
            console.error("Reservation creation failed:", error);
            showResult({ tone: 'error', title: '예약 신청에 실패했어요', body: getApiErrorMessage(error) || '연결 상태를 확인한 뒤 다시 시도해 주세요.' });
        } finally { mutationBusy.current = false; setSubmitting(false); }
    };

    const handleCancelReservation = async () => {
        const withdrawing = reviewPendingDay(selectedDay);
        if (readOnly || mutationBusy.current || (currentDetail?.cancellable === false && !withdrawing)) return;
        if (!crewId) return;

        const dateStr = formatDate(selectedDay);
        const reservation = calendarData?.my_reservations?.find(r => r.date === dateStr);
        
        if (!reservation) {
            alert("예약 정보를 찾을 수 없습니다.");
            return;
        }

        try {
            mutationBusy.current = true; setShowProcessing(false); setSubmitting(true);
            const result = await cancelReservation(crewId, reservation.reservation_id);
            if (!result.success) { showResult({ tone: 'error', title: withdrawing ? '신청을 취소하지 못했어요' : '예약을 취소하지 못했어요', body: result.message || '다시 확인해 주세요.' }); return; }
            toast({ message: `${currentMonthIndex + 1}/${selectedDay} ${withdrawing ? '추가 신청을 취소했어요.' : '예약을 취소했어요.'}` });

            // Refresh data
            const calDateStr = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-15`;
            const data = await getCrewCalendar(crewId, calDateStr, includeMine);
            setCalendarData(data);
            await fetchDetailForDay(selectedDay, true);
        } catch (error) {
            console.error("Cancellation failed:", error);
            toast({ message: '예약 취소에 실패했어요. 다시 시도해 주세요.', tone: 'error' });
        } finally { mutationBusy.current = false; setSubmitting(false); }
    };

    // Same rule as 나의 달력: a crew with teaching enabled lets a confirmed booking opt in,
    // and an existing request can always be withdrawn.
    const handleToggleTeaching = async () => {
        if (readOnly || mutationBusy.current || !crewId || !selectedDay) return;
        const mine = calendarData?.my_reservations?.find(r => r.date === formatDate(selectedDay));
        if (!mine) return;
        try {
            mutationBusy.current = true; setSubmitting(true);
            await (mine.teaching ? withdrawFromTeaching : applyForTeaching)(crewId, mine.reservation_id);
            const data = await getCrewCalendar(crewId, `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-15`, includeMine);
            setCalendarData(data);
            await fetchDetailForDay(selectedDay, true);
        } catch {
            toast({ message: '강습 신청 상태를 바꾸지 못했어요. 다시 시도해 주세요.', tone: 'error' });
        } finally { mutationBusy.current = false; setSubmitting(false); }
    };

    const updateReservationDraft = (reservationId: number, updates: StaySheetSaved & { paymentStatus?: PaymentStatus | null }) => {
        if (!selectedDay) return;
        const dateKey = formatDate(selectedDay);
        setDetailsCache(current => {
            const detail = current[dateKey];
            if (!detail) return current;
            return {
                ...current,
                [dateKey]: {
                    ...detail,
                    reservations: detail.reservations.map(reservation => (
                        reservation.reservationId === reservationId ? { ...reservation, ...updates } : reservation
                    )),
                },
            };
        });
    };

    // Manager bulk handling for the selected day.
    type MemberFilter = RosterFilter;
    const [memberFilter, setMemberFilter] = useState<MemberFilter>('all');
    const [checkedIds, setCheckedIds] = useState<number[]>([]);
    const [bulkBusy, setBulkBusy] = useState(false);
    const selectedDate = formatDate(selectedDay);
    const [bulkDay, setBulkDay] = useState(selectedDate);
    // Managers see the roster first; their own booking for the day folds into one line (#9).
    const [myBookingOpen, setMyBookingOpen] = useState(false);
    if (bulkDay !== selectedDate) {
        setBulkDay(selectedDate);
        setCheckedIds([]);
        setMemberFilter('all');
        setMyBookingOpen(false);
        setSelectedMember(null);
        setCrewFilter('ALL');
    }
    const memberMatches = (member: ReservationBookingResponse, filter: MemberFilter) =>
        filter === 'unpaid' ? canConfirmUnpaid(member)
        : filter === 'teaching' ? member.teachingRequested === true
        : matchesGender(member, filter);

    const runBulk = async () => {
        if (!crewId || bulkBusy) return;
        const members = (currentDetail?.reservations ?? []).filter(member => checkedIds.includes(member.reservationId) && memberMatches(member, 'unpaid'));
        if (!members.length) return;
        setBulkBusy(true);
        const done: { member: ReservationBookingResponse; written?: StayChargeView }[] = [];
        try {
            for (const member of members) {
                const written: StayChargeView = await upsertStayCharge(crewId, { chargeKind: 'STAY_USAGE_FEE', reservationId: member.reservationId, paymentStatus: 'PAID', preserveDetails: true, checkExpectedPaymentStatus: true, expectedPaymentStatus: member.settlementStatus, expectedUpdatedAt: member.settlementUpdatedAt });
                done.push({ member, written });
            }
        } catch {
            toast({ message: `${done.length}명까지 처리하고 멈췄어요. 다시 시도해 주세요.`, tone: 'error' });
        } finally {
            setBulkBusy(false);
            setCheckedIds([]);
            await fetchDetailForDay(selectedDay, true);
        }
        if (!done.length) return;
        const day = selectedDay;
        toast({
            message: `${done.length}/${members.length}명 입금 확인 처리했어요.${done.length < members.length ? ' 나머지는 현재 상태를 확인해 주세요.' : ''}`,
            actionLabel: '되돌리기',
            onAction: () => {
                void (async () => {
                    try {
                        for (const { member, written } of done) {
                            if (written) await upsertStayCharge(crewId, { chargeKind: 'STAY_USAGE_FEE', reservationId: member.reservationId, paymentStatus: member.settlementStatus!, preserveDetails: true, checkExpectedPaymentStatus: true, expectedPaymentStatus: written.paymentStatus, expectedUpdatedAt: written.updatedAt });
                        }
                        toast({ message: '되돌렸어요.' });
                    } catch { toast({ message: '되돌리지 못했어요. 명단에서 직접 확인해 주세요.', tone: 'error' }); }
                    finally { await fetchDetailForDay(day, true); }
                })();
            },
        });
    };

    const [refreshing, setRefreshing] = useState(false);
    const handleRefresh = async () => {
        if (!crewId || refreshing) return;
        setRefreshing(true);
        try {
            const data = await getCrewCalendar(crewId, formatDate(1), includeMine);
            setCalendarData(data);
            if (selectedDay) await fetchDetailForDay(selectedDay, true);
        } catch { setLoadError('현황을 새로고침하지 못했습니다. 다시 시도해 주세요.'); }
        finally { setRefreshing(false); }
    };

    const handleDayClick = (day: number) => {
        setSelectedDay(day);
        onDateChange?.(stayKey(new Date(currentYear, currentMonthIndex, day)));
        setIsExpanded(true);
    };

    // Navigation Bounds
    const { start: minDate, end: maxDate } = getReservationSeason(todayDate);

    const handlePrevMonth = () => {
        const newDate = new Date(currentYear, currentMonthIndex - 1, 1);
        if (newDate >= minDate) {
            setViewDate(newDate);
            setSelectedDay(0);
            setIsExpanded(false);
        }
    };

    const handleNextMonth = () => {
        const newDate = new Date(currentYear, currentMonthIndex + 1, 1);
        if (newDate <= maxDate) {
            setViewDate(newDate);
            setSelectedDay(0);
            setIsExpanded(false);
        }
    };

    const canGoPrev = new Date(currentYear, currentMonthIndex - 1, 1) >= minDate;
    const canGoNext = new Date(currentYear, currentMonthIndex + 1, 1) <= maxDate;

    // Get Occupancy Status from Calendar Data
    const getOccupancyStatus = (day: number) => {
        if (!calendarData?.calendar) return null;
        const dateStr = formatDate(day);
        const dayData = calendarData.calendar.find(item => item.date === dateStr);
        return dayData?.occupancy_status ?? null;
    };

    const getCrewDayColor = (day: number) => {
        const status = getOccupancyStatus(day);

        switch (status) {
            case 'LOW': return 'reservation-dot-low';
            case 'MEDIUM': return 'reservation-dot-medium';
            case 'HIGH': return 'reservation-dot-high';
            default: return 'reservation-dot-none';
        }
    };

    const currentDetail = selectedDay ? detailsCache[formatDate(selectedDay)] : null;
    const currentMemberCount = currentDetail?.confirmedCount ?? 0;

    const handleReview = async (member: ReservationBookingResponse, participantName: string, approve: boolean) => {
        if (!crewId || approvingWaitlistId != null) return;
        setApprovingWaitlistId(member.reservationId);
        const refresh = async () => {
            setCalendarData(await getCrewCalendar(crewId, `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-15`, includeMine));
            await fetchDetailForDay(selectedDay, true);
        };
        try {
            await reviewReservation(crewId, member.reservationId, approve);
            toast({ message: approve ? `${participantName}님의 신청을 승인했어요.` : `${participantName}님의 신청을 반려했어요.` });
            await refresh();
        } catch (err) {
            if (approve && getApiErrorStatus(err) === 409 && getSeasonHouseErrorCode(err) === 'CAPACITY_OVERRIDE_REQUIRED'
                && window.confirm(CAPACITY_OVERRIDE_CONFIRM)) {
                try {
                    await reviewReservation(crewId, member.reservationId, true, true);
                    toast({ message: `${participantName}님의 신청을 정원 초과로 승인했어요.` });
                    await refresh();
                } catch (retryErr) {
                    toast({ message: getApiErrorMessage(retryErr) || '승인하지 못했어요.', tone: 'error' });
                }
            } else if (!(getApiErrorStatus(err) === 409 && getSeasonHouseErrorCode(err) === 'CAPACITY_OVERRIDE_REQUIRED')) {
                toast({ message: getApiErrorMessage(err) || (approve ? '승인하지 못했어요.' : '반려하지 못했어요.'), tone: 'error' });
            }
        } finally {
            setApprovingWaitlistId(null);
        }
    };

    const handleApproveWaitlist = async (member: ReservationBookingResponse, participantName: string) => {
        if (!crewId || approvingWaitlistId != null) return;
        if (
            currentDetail?.shared &&
            member.waitlistReason === 'CREW_QUOTA_FULL' &&
            !window.confirm(
                `${participantName}님의 크루 보장석 초과 대기를 직접 승인할까요?\n승인 시 상대 크루의 미사용 보장석이 1자리 줄어들며, 상대 크루 운영진에게 알림이 전송됩니다.`
            )
        ) {
            return;
        }
        setApprovingWaitlistId(member.reservationId);
        try {
            const res = await approveWaitlistByCrew(crewId, member.reservationId, false);
            const note = res.encroachedOtherCrewQuota ? ' (상대 크루 미사용 보장석 활용)' : '';
            toast({ message: `${participantName}님의 대기 예약을 직접 승인했어요.${note}` });
            const data = await getCrewCalendar(crewId, `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-15`, includeMine);
            setCalendarData(data);
            await fetchDetailForDay(selectedDay, true);
        } catch (err) {
            if (getApiErrorStatus(err) === 409 && getSeasonHouseErrorCode(err) === 'CAPACITY_OVERRIDE_REQUIRED') {
                if (window.confirm(CAPACITY_OVERRIDE_CONFIRM)) {
                    try {
                        await approveWaitlistByCrew(crewId, member.reservationId, true);
                        toast({ message: `${participantName}님의 대기 예약을 정원 초과로 승인했어요.` });
                        const data = await getCrewCalendar(crewId, `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-15`, includeMine);
                        setCalendarData(data);
                        await fetchDetailForDay(selectedDay, true);
                    } catch (retryErr) {
                        toast({ message: getApiErrorMessage(retryErr) || '대기자 승인에 실패했어요.', tone: 'error' });
                    }
                }
            } else {
                toast({ message: getApiErrorMessage(err) || '대기자 승인에 실패했어요.', tone: 'error' });
            }
        } finally {
            setApprovingWaitlistId(null);
        }
    };

    const canManageRoster = !readOnly && currentDetail?.canManageReservations === true;
    const myReservationIds = new Set((calendarData?.my_reservations ?? []).map(r => r.reservation_id));
    // Fix: Ensure we fallback to empty array if reservations is undefined
    const currentMemberList = [...(currentDetail?.reservations || [])]
        .filter(member => member.status !== 'CANCELED' && member.status !== 'REJECTED')
        .filter(member => crewFilter === 'ALL' || member.crewId === crewFilter)
        // Members only see their own 대기/승인 대기; managers see every pending booking (Web #136).
        .filter(member => visibleToViewer(member, { canManage: canManageRoster, myAccountId, myReservationIds }))
        .sort(compareRoster(sortOrder, { myCrewId: crewId }));
    const rosterFilters = visibleRosterFilters({ canManage: canManageRoster, teachingEnabled, members: currentMemberList });
    const activeFilter: MemberFilter = rosterFilters.some(([key]) => key === memberFilter) ? memberFilter : 'all';
    const genderAvailable = hasGenderData(currentMemberList);

    return (
        <ReservationLayout className="crew-calendar-screen" title={title ?? "크루 달력"} onBack={onBack} action={onMyCalendarClick && <button type="button" onClick={() => onMyCalendarClick?.(selectedDay ? formatDate(selectedDay) : undefined)}>나의 달력 →</button>}>
            <ApplicationQueueNotice view={admission.view} onCancel={admission.cancel} />

            {submitting && showProcessing && <div role="status" aria-live="polite" className="absolute inset-0 z-50 flex items-center justify-center bg-slate-900/30 p-5 backdrop-blur-sm">
                <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl">
                    <span aria-hidden="true" className="mx-auto mb-4 block h-8 w-8 animate-spin rounded-full border-4 border-blue-100 border-t-[#162660]" />
                    <BuddyNote><h2 className="text-lg font-bold text-[#162660]">예약 요청을 처리하고 있어요</h2></BuddyNote>
                    <p className="mt-2 text-sm leading-6 text-slate-600"><span className="block">서버의 응답을 기다리고 있어요.</span><span className="block">다시 누르지 않아도 결과를 알려드려요.</span></p>
                </div>
            </div>}
            <div data-page-main className="reservation-content" aria-busy={submitting}>

                {readOnly && <p className="mb-4 text-xs leading-6 text-zinc-600"><span className="block">현재는 이용 현황만 조회할 수 있어요.</span></p>}
                {loadError && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{loadError}</p>}
                <div className="reservation-workspace">
                    <Calendar
                        variant="crew-classic"
                        className="mb-3"
                        dayDescription={describeDay}
                        footer={<><div className="crew-calendar-legend" aria-label="혼잡도 안내">
                            {(['LOW', 'MEDIUM', 'HIGH'] as const).map(status => <span key={status}>
                                <i aria-hidden="true" className={`crew-occupancy-dot ${{ LOW: 'reservation-dot-low', MEDIUM: 'reservation-dot-medium', HIGH: 'reservation-dot-high', NONE: 'reservation-dot-none' }[status]}`} />
                                {{ LOW: '여유', MEDIUM: '보통', HIGH: '혼잡', NONE: '현황 없음' }[status]}
                            </span>)}
                        </div></>}
                        month={currentMonthName}
                        year={currentYear}
                        startDayOfWeek={firstDayOfMonth}
                        totalDays={daysInMonth}
                        expandable={false}
                        hideHeader={false}
                        selectedDays={[selectedDay]}
                        isCollapsed={false}
                        onDayClick={handleDayClick}
                        onPrevMonth={canGoPrev ? handlePrevMonth : undefined}
                        onNextMonth={canGoNext ? handleNextMonth : undefined}
                        headerRight={
                            <div className="flex items-center gap-2">
                                <button type="button" onClick={() => void handleRefresh()} disabled={refreshing} aria-label="새로고침" title="새로고침"
                                    className="flex h-8 w-8 items-center justify-center rounded-full text-zinc-600 transition-colors hover:bg-white hover:text-zinc-800 disabled:opacity-60">
                                    <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                                </button>
                                <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">내 일정</span>
                                <div
                                    onClick={() => setShowMySchedule(current => !current)}
                                    role="switch" aria-checked={showMySchedule} aria-label="내 일정 표시" tabIndex={0}
                                    onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setShowMySchedule(current => !current); } }}
                                    className={`reservation-toggle w-10 h-6 rounded-full p-1 relative cursor-pointer ${showMySchedule ? 'is-on' : ''}`}
                                >
                                    <div className={`w-4 h-4 bg-white dark:bg-zinc-300 rounded-full shadow-sm transition-transform duration-200 ${showMySchedule ? 'translate-x-4' : 'translate-x-0'}`} />
                                </div>
                            </div>
                        }
                        renderDay={(day) => {
                            const isSelected = selectedDay === day;
                            const isToday = day === todayDay && isCurrentMonthView;
                            const colorClass = getCrewDayColor(day);

                            const isConfirmed = showMySchedule && confirmedDays.includes(day);
                            const isPending = showMySchedule && pendingDays.includes(day);

                            // Base classes
                            let containerClasses = `reservation-date-cell${isConfirmed || isPending ? ' has-personal-reservation' : ''}`;

                            if (isSelected) {
                                containerClasses += " is-selected";
                            } else if (isToday) {
                                containerClasses += " is-today";
                            } else {
                                containerClasses += " text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/50 dark:hover:bg-zinc-800/50";
                            }

                            // Number Element (Circle if reserved)
                            let numberElement = <span className="text-sm font-bold">{day}</span>;
                            if (isConfirmed || isPending) {
                                const bg = isConfirmed ? 'reservation-confirmed' : 'reservation-pending';
                                numberElement = (
                                    <div className={`w-8 h-8 -mt-1 rounded-full ${bg} flex items-center justify-center text-sm font-bold shadow-sm`}>
                                        {day}
                                    </div>
                                );
                            }

                            const dayCalData = calendarData?.calendar?.find(item => item.date === formatDate(day));
                            const crewCounts = dayCalData?.crew_counts ?? [];

                            return (
                                <div className={containerClasses}>
                                    {numberElement}
                                    {calendarData?.shared && crewCounts.length > 0 ? (
                                        <span aria-hidden="true" className="mt-0.5 flex items-center justify-center gap-0.5">
                                            {crewCounts.slice(0, 3).map(cc => (
                                                <i key={cc.crew_id} className={`h-1.5 w-1.5 rounded-full ${getBadgeColorStyle(cc.color).dot}`} />
                                            ))}
                                        </span>
                                    ) : (
                                        getOccupancyStatus(day) && <span aria-hidden="true" className={`crew-occupancy-dot ${colorClass}`} />
                                    )}
                                </div>
                            );
                        }}
                    />

                    <aside className="reservation-detail-column">
                        {/* Bottom Section: Legend or Expanded View */}
                        {isExpanded && !currentDetail ? (currentDetail === null || loadError ? (
                            <div role="status" className="p-4 text-sm text-zinc-600">
                                이용 현황을 확인할 수 없습니다.
                                {crewId && <button type="button" className="ml-2 underline" onClick={() => void fetchDetailForDay(selectedDay, true)}>다시 시도</button>}
                            </div>
                        ) : <SkeletonCard label="날짜별 현황을 확인하는 중" lines={3} className="mb-3" />) : isExpanded ? (
                            <div className="w-full">
                                {/* Expanded User List Card */}
                                <div className="reservation-panel w-full mb-3">
                                    {/* Card Header */}
                                    <div className="flex flex-wrap items-center gap-2 mb-3">
                                        <div className="w-7 h-7 bg-[#1E3A8A] rounded-[8px] flex items-center justify-center shadow-sm">
                                            <Smile className="w-4 h-4 text-white" strokeWidth={2.5} />
                                        </div>
                                        <span className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">{currentMonthIndex + 1}월 {selectedDay}일</span>
                                        <span className="text-xs text-zinc-600 dark:text-zinc-500 mt-0.5">확정 {currentMemberCount}{currentDetail?.capacityLimited === false ? ' · 정원 제한 없음' : `/${currentDetail?.capacity ?? crewCapacity ?? '—'}`} · 대기 {currentDetail?.waitingCount ?? 0}</span>

                                        <div className="flex-1" /> {/* Spacer */}

                                        <RosterViewMenu sort={sortOrder} onSortChange={setSortOrder}
                                            genderAvailable={genderAvailable} showGender={showGender} onShowGenderChange={setShowGender} />
                                    </div>

                                    {currentDetail?.shared && (currentDetail.crewSummaries?.length ?? 0) > 1 && (
                                        <div role="group" aria-label="공동 시즌방 크루 필터" className="mb-3 flex flex-wrap items-center gap-1.5">
                                            <button
                                                type="button"
                                                aria-pressed={crewFilter === 'ALL'}
                                                onClick={() => setCrewFilter('ALL')}
                                                className={`rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${crewFilter === 'ALL' ? 'border-[#162660] bg-[#162660] text-white' : 'border-zinc-200 bg-white text-zinc-600'}`}
                                            >
                                                전체 {currentDetail.confirmedCount}
                                            </button>
                                            {currentDetail.crewSummaries!.map(summary => {
                                                const style = getBadgeColorStyle(summary.badgeColor);
                                                const selected = crewFilter === summary.crewId;
                                                return (
                                                    <button
                                                        key={summary.crewId}
                                                        type="button"
                                                        aria-pressed={selected}
                                                        title={summary.crewName}
                                                        onClick={() => setCrewFilter(selected ? 'ALL' : summary.crewId)}
                                                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors ${selected ? 'border-[#162660] bg-[#162660] text-white' : style.pill}`}
                                                    >
                                                        <span className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white' : style.dot}`} />
                                                        {summary.shortName} {summary.confirmedCount}/{summary.guaranteedCapacity > 0 ? `보장 ${summary.guaranteedCapacity}` : '공용'}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}

                                    {!readOnly && currentDetail?.canManageReservations && (
                                        <p className="mb-3 text-xs text-slate-600">이름을 누르면 상세 정보를 관리할 수 있어요. 고르면 입금을 한 번에 확인할 수 있어요.</p>
                                    )}
                                    {currentMemberList.length > 0 && rosterFilters.length > 1 && (
                                        <div role="group" aria-label="명단 필터" className="mb-3 flex flex-wrap gap-1.5">
                                            {rosterFilters.map(([key, label]) => {
                                                const count = currentMemberList.filter(member => memberMatches(member, key)).length;
                                                return <button key={key} type="button" aria-pressed={activeFilter === key} onClick={() => { setMemberFilter(key); setCheckedIds([]); }}
                                                    className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-bold ${activeFilter === key ? 'bg-[#28384e] text-white' : 'bg-white text-zinc-600'}`}>{label} {count}</button>;
                                            })}
                                        </div>
                                    )}
                                    {/* Users Grid */}
                                    <div className={`grid gap-y-0.5 gap-x-4 md:gap-y-3 ${currentDetail?.canManageReservations ? 'grid-cols-1' : 'grid-cols-2'}`}>
                                        {currentMemberList.length > 0 ? (
                                            currentMemberList.filter(member => memberMatches(member, activeFilter)).map((member) => {
                                                const displayName = member.participantName || (member.guestId ? `게스트 #${member.guestId}` : `회원 #${member.participantAccountId}`);
                                                const isPartnerCrew = Boolean(currentDetail?.shared && member.crewId != null && crewId != null && member.crewId !== crewId);
                                                const crewStyle = getBadgeColorStyle(member.crewColor);
                                                return (
                                                <div key={member.reservationId} className="reservation-member-row">
                                                    {!readOnly && currentDetail?.canManageReservations && !isPartnerCrew && (
                                                        <label className="flex h-8 w-6 shrink-0 cursor-pointer items-center justify-center">
                                                            <input type="checkbox" aria-label={`${displayName} 선택`} className="h-[18px] w-[18px] shrink-0 accent-[#28384e]"
                                                                checked={checkedIds.includes(member.reservationId)}
                                                                onChange={event => setCheckedIds(ids => event.target.checked ? [...ids, member.reservationId] : ids.filter(id => id !== member.reservationId))} />
                                                        </label>
                                                    )}
                                                    {/* The reservation API has no profile photo yet, so show the name's initial. */}
                                                    <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-navy/10 text-xs font-black text-brand-navy">
                                                        {(member.participantName || (member.guestId ? '게' : '회')).trim().charAt(0)}
                                                    </span>
                                                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                                                        {currentDetail?.shared && member.crewShortName && (
                                                            <span
                                                                title={member.crewName ?? member.crewShortName}
                                                                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-bold ${crewStyle.pill}`}
                                                            >
                                                                <span className={`h-1.5 w-1.5 rounded-full ${crewStyle.dot}`} />
                                                                {member.crewShortName}
                                                            </span>
                                                        )}
                                                        <RoleCrown role={leadRole(member)} />
                                                        <button type="button" onClick={() => setSelectedMember(member)} className="inline-flex min-h-10 min-w-0 items-center gap-1.5 text-left text-sm font-bold text-zinc-800 dark:text-zinc-300">
                                                            <span className="truncate">{displayName}</span><ParticipantGenderMark gender={member.participantGender} visible={showGender} />
                                                        </button>
                                                        {member.status === 'WAITING' && <span className="shrink-0 text-xs text-zinc-600">대기 {member.waitlistPosition ?? '-'}번</span>}
                                                        {member.status === 'WAITING' && member.waitlistReason === 'CREW_QUOTA_FULL' && (
                                                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800">보장석 초과</span>
                                                        )}
                                                        {member.status === 'WAITING' && member.waitlistReason === 'HOUSE_FULL' && (
                                                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-xs font-bold text-rose-700">만석 대기</span>
                                                        )}
                                                        {member.status === 'PENDING_APPROVAL' && (
                                                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold text-slate-700">{member.lateApplication ? '마감 후 신청 · 승인 대기' : '승인 대기'}</span>
                                                        )}
                                                        {member.quotaOverridden && (
                                                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-xs font-bold text-indigo-800">직접 승인</span>
                                                        )}
                                                    </div>
                                                    {!readOnly && currentDetail?.canManageReservations && member.status === 'WAITING' && (
                                                        <button
                                                            type="button"
                                                            disabled={approvingWaitlistId != null}
                                                            onClick={() => void handleApproveWaitlist(member, displayName)}
                                                            className="min-h-9 shrink-0 rounded-lg bg-[#162660] px-2.5 text-xs font-bold text-white hover:bg-[#243878] disabled:opacity-50"
                                                        >
                                                            {approvingWaitlistId === member.reservationId ? '승인 중…' : '직접 승인'}
                                                        </button>
                                                    )}
                                                    {!readOnly && currentDetail?.canManageReservations && member.status === 'PENDING_APPROVAL' && member.crewId === crewId && (
                                                        <span className="flex shrink-0 gap-1">
                                                            <button type="button" disabled={approvingWaitlistId != null} onClick={() => void handleReview(member, displayName, false)}
                                                                className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 disabled:opacity-50">반려</button>
                                                            <button type="button" disabled={approvingWaitlistId != null} onClick={() => void handleReview(member, displayName, true)}
                                                                className="min-h-9 rounded-lg bg-[#162660] px-2.5 text-xs font-bold text-white hover:bg-[#243878] disabled:opacity-50">{approvingWaitlistId === member.reservationId ? '처리 중…' : '승인'}</button>
                                                        </span>
                                                    )}
                                                    

                                                </div>
                                                );
                                            })
                                        ) : (
                                            <div className="col-span-2 text-center text-zinc-600 dark:text-zinc-500 text-sm py-4">
                                                예약자가 없습니다.
                                            </div>
                                        )}
                                    </div>
                                    {!readOnly && currentDetail?.canManageReservations && checkedIds.length > 0 && (() => {
                                        const checked = currentMemberList.filter(member => checkedIds.includes(member.reservationId));
                                        const payable = checked.filter(member => memberMatches(member, 'unpaid')).length;
                                        return (
                                            <div role="toolbar" aria-label="선택한 예약 일괄 처리" className="sticky bottom-0 mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#28384e] px-3 py-2.5 text-white">
                                                <span className="mr-auto text-xs font-bold">{checked.length}명 선택</span>
                                                <button type="button" disabled={bulkBusy || !payable} aria-describedby={payable ? undefined : 'bulk-pay-reason'} onClick={() => void runBulk()} className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-bold disabled:opacity-40">입금 확인{payable ? ` ${payable}` : ''}</button>
                                                {!payable && <span id="bulk-pay-reason" className="basis-full text-xs text-white/80">선택한 숙박에는 확인할 입금이 없어요.</span>}
                                                <button type="button" disabled={bulkBusy} onClick={() => setCheckedIds([])} className="rounded-lg px-2 py-1.5 text-xs font-bold text-white/80">선택 해제</button>
                                            </div>
                                        );
                                    })()}
                                </div>

                                {!readOnly && (() => {
                                    const mineToday = confirmedDays.includes(selectedDay) ? '예약 있음' : reviewPendingDay(selectedDay) ? '승인 대기' : pendingDays.includes(selectedDay) ? '대기 중' : '예약 없음';
                                    const ownBooking = <>
                                {/* Change Link */}
                                {onReservationClick && <div className="-mt-1 -mb-1 flex w-full justify-end">
                                    <button
                                        disabled={!onReservationClick}
                                        onClick={() => onReservationClick?.(selectedDay ? formatDate(selectedDay) : undefined)}
                                        className="min-h-6 px-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 flex items-center gap-1 hover:text-zinc-800 dark:hover:text-zinc-300 transition-colors"
                                    >
                                        예약 변경하러 가기 <ChevronRightIcon className="w-3 h-3" />
                                    </button>
                                </div>}

                                {(() => {
                                    const mine = calendarData?.my_reservations?.find(r => r.date === formatDate(selectedDay));
                                    if (!mine || !(mine.teaching || (teachingEnabled && reservationState(mine.status) === 'confirmed'))) return null;
                                    return <label className="mb-3 flex min-h-12 items-center justify-between rounded-xl border border-[#ebe7dd] bg-white px-3 text-sm font-bold text-zinc-800">강습 신청<input type="checkbox" role="switch" aria-label="강습 신청" checked={mine.teaching === true} disabled={submitting} onChange={() => void handleToggleTeaching()} /></label>;
                                })()}
                                <ReservationWindowNotice key={formatDate(selectedDay)} value={currentDetail ?? undefined} stayDate={formatDate(selectedDay)} onOpened={() => { void fetchDetailForDay(selectedDay, true); }} />
                                {!confirmedDays.includes(selectedDay) && !pendingDays.includes(selectedDay) && <StayPolicyConsent dates={[formatDate(selectedDay)]} checked={policyDate === formatDate(selectedDay)} onChange={checked => setPolicyDate(checked ? formatDate(selectedDay) : '')} disabled={submitting} />}
                                {/* Action Button */}
                                {currentDetail?.unavailableReason === 'PAST_DATE' && currentDetail?.cancellable === false && !reviewPendingDay(selectedDay) && (confirmedDays.includes(selectedDay) || pendingDays.includes(selectedDay)) ? null : confirmedDays.includes(selectedDay) || pendingDays.includes(selectedDay) ? (
                                    <Button
                                        variant="outline"
                                        disabled={submitting || (currentDetail?.cancellable === false && !reviewPendingDay(selectedDay))}
                                        onClick={() => setConfirmCancel(true)}
                                        className="reservation-secondary w-full h-12 text-sm"
                                    >
                                        {reviewPendingDay(selectedDay) ? '신청 취소' : currentDetail?.cancellable === false ? '취소 불가' : '예약 취소하기'}
                                    </Button>
                                ) : (
                                    <Button
                                        disabled={submitting || (currentMonthIndex >= 3 && currentMonthIndex <= 8) || !crewOpen || currentDetail?.bookable !== true || policyDate !== formatDate(selectedDay)}
                                        onClick={handleCreateReservation}
                                        className="reservation-primary w-full h-14 text-base"
                                    >
                                        {submitting ? '신청 중…' : !crewOpen ? '크루 예약 접수 전' : currentDetail?.unavailableReason === 'BOOKING_CLOSED' ? '신청 마감' : currentDetail?.unavailableReason === 'LATE_CAPACITY_FULL' ? '남은 자리 없음' : currentDetail?.unavailableReason === 'SAME_DAY_BOOKING_CLOSED' ? '당일 신청 마감' : currentDetail?.bookable !== true ? '예약 오픈 전' : currentDetail?.bookingMode === 'LATE_REVIEW' ? '추가 신청하기' : '예약하기'}
                                    </Button>
                                )}
                                    </>;
                                    if (!canManageRoster) return ownBooking;
                                    return <>
                                        <button type="button" aria-expanded={myBookingOpen} aria-controls="my-booking-for-day" onClick={() => setMyBookingOpen(value => !value)}
                                            className="mb-3 flex min-h-11 w-full items-center justify-between rounded-xl border border-[#ebe7dd] bg-white px-3 text-sm font-bold text-zinc-800">
                                            <span>내 예약 <span className="font-semibold text-zinc-600">· {mineToday}</span></span>
                                            <ChevronDown aria-hidden="true" className={`h-4 w-4 text-zinc-600 transition-transform ${myBookingOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                        <div id="my-booking-for-day" hidden={!myBookingOpen}>{ownBooking}</div>
                                    </>;
                                })()}
                            </div>
                        ) : (
                            /* Default Legend Section - Simplified for LOW/MEDIUM/HIGH */
                            <div className="reservation-legend w-full">
                                <div className="flex items-center gap-2">
                                    <span className="font-bold text-xs text-zinc-900 dark:text-zinc-100 ml-4">혼잡도</span>
                                </div>

                                <div className="flex items-center gap-4 mr-2">
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2 h-2 rounded-full reservation-dot-low" />
                                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                                            여유
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2 h-2 rounded-full reservation-dot-medium" />
                                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                                            보통
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <div className="w-2 h-2 rounded-full reservation-dot-high" />
                                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                                            혼잡
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </aside>
                </div>
            {/* Stay announcements are on hold, so the panel is not offered here for now. */}
            </div>

            {selectedMember && crewId && currentDetail?.reservations?.some(r => r.reservationId === selectedMember.reservationId) && (() => {
                const status = effectiveSettlement(selectedMember);
                const ownCrew = !(currentDetail?.shared && selectedMember.crewId != null && selectedMember.crewId !== crewId);
                return <StayDetailSheet key={selectedMember.reservationId} crewId={crewId} reservationId={selectedMember.reservationId}
                    participantGender={selectedMember.participantGender} showGender={showGender} memberRole={leadRole(selectedMember)}
                    name={selectedMember.participantName || (selectedMember.guestId != null ? '게스트' : '크루원')}
                    date={formatDate(selectedDay)} status={selectedMember.status} waitlistPosition={selectedMember.waitlistPosition}
                    stayCompleted={selectedMember.stayCompleted} guest={selectedMember.guestId != null} managerMemo={selectedMember.managerMemo}
                    phoneNumber={selectedMember.participantPhoneNumber}
                    settlement={status ? { paymentStatus: status, amountKrw: selectedMember.settlementAmountKrw, depositorName: selectedMember.settlementDepositorName, note: selectedMember.settlementNote, updatedAt: selectedMember.settlementUpdatedAt } : null}
                    canManage={!readOnly && currentDetail?.canManageReservations === true && ownCrew}
                    cancelMode={currentDetail?.cancellable === false ? 'override' : 'cancel'}
                    onSaved={updated => { updateReservationDraft(selectedMember.reservationId, updated); setSelectedMember(current => current?.reservationId === selectedMember.reservationId ? { ...current, ...updated } : current); }}
                    onCancel={async reason => {
                        if (reason !== undefined || currentDetail?.cancellable === false) await managerCancelOverride(crewId, selectedMember.reservationId, reason);
                        else await deleteReservation(crewId, selectedMember.reservationId);
                        setSelectedMember(null);
                        const data = await getCrewCalendar(crewId, `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-15`, includeMine);
                        setCalendarData(data); await fetchDetailForDay(selectedDay, true);
                    }}
                    onClose={() => { setSelectedMember(null); void fetchDetailForDay(selectedDay, true); }} />;
            })()}

            <ConfirmDialog
                open={confirmCancel}
                title={reviewPendingDay(selectedDay) ? '추가 신청을 취소할까요?' : pendingDays.includes(selectedDay) ? '예약 대기를 취소할까요?' : '예약을 취소할까요?'}
                confirmLabel={reviewPendingDay(selectedDay) ? '취소하기' : '취소하기'}
                busy={submitting}
                onConfirm={() => { void handleCancelReservation().finally(() => setConfirmCancel(false)); }}
                onCancel={() => setConfirmCancel(false)}
            >
                <strong className="text-zinc-900">{currentMonthIndex + 1}월 {selectedDay}일</strong> {reviewPendingDay(selectedDay) ? '운영진 검토 중인 신청을 취소해요. 다시 신청하려면 남은 자리가 있어야 해요.' : pendingDays.includes(selectedDay) ? '대기를 취소하면 순번이 사라져요.' : '예약을 취소하면 되돌릴 수 없어요.'}
            </ConfirmDialog>
        </ReservationLayout>
    );
}
