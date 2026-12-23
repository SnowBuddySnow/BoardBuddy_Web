import { getApiErrorMessage, getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import { useReservationAdmission } from '../hooks/useReservationAdmission';
import { PRE_OPEN_WAIT_MS } from '@boardbuddy/shared/lib/eventDateTime';
import { kstToDate } from '../lib/calendarReminder';
import ApplicationQueueNotice from '../components/ApplicationQueueNotice';
import { parseStayDate, validStayKey, stayKey } from '@boardbuddy/shared/lib/stayDate';
import { phoneSharingNotice, type PhoneSharingChoice } from '@boardbuddy/shared/lib/phoneSharingNotice';
import { cachedPhoneSharing, savePhoneSharing, syncPhoneSharing } from '../lib/phoneSharing';
import '../components/reservation/crew-calendar.css';
import { overlayMotion, dialogMotion } from '../lib/motion';
import { m, AnimatePresence } from 'motion/react';
import StayPolicyConsent from '../components/reservation/StayPolicyConsent';
import ReservationWindowNotice from '../components/ReservationWindowNotice';
import SeasonPassCard from '../components/reservation/SeasonPassCard';
import { getReservationSeason } from '@boardbuddy/shared/lib/reservationSeason';
import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { useRef, useState, useEffect, useCallback } from 'react';
import { Button } from '../components/Button';
import { Calendar } from '../components/Calendar';
import { cancelReservation, getCrewInfo, getDayAvailability, getMyCrewCalendar, getReservationDetail } from '../services/crew';
import { getUserInfo } from '../services/user';
import { reservationState } from '@boardbuddy/shared/lib/personalCalendar';
import { bookingOutcome, retryDates } from '@boardbuddy/shared/lib/stayBooking';
import ConfirmDialog from '../components/ConfirmDialog';
import { useFeedback } from '../components/feedback/feedbackContext';
import { registerGuest, GuestDetail } from '@boardbuddy/shared/services/guest';
import { CrewDetail, MyReservation, ReservationDayAvailability } from '@boardbuddy/shared/types/api';


const NO_AVAILABILITY: Record<string, ReservationDayAvailability> = {};

interface ReservationProps {
    onBack: () => void;
    initialDate?: string | null;
    onDateChange?: (date: string | null) => void;
    isGuest?: boolean;
    guestCrewId?: number;
}

const CheckIcon = ({ className }: { className?: string }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className={className}>
        <polyline points="20 6 9 17 4 12" />
    </svg>
);

export default function Reservation({ onBack, isGuest = false, guestCrewId, initialDate, onDateChange }: ReservationProps) {
    const todayDate = new Date();

    // Dynamic View Date State
    const [viewDate, setViewDate] = useState(() => validStayKey(initialDate) ? parseStayDate(initialDate) : getReservationSeason().initialDate);
    const currentYear = viewDate.getFullYear();
    const currentMonthIndex = viewDate.getMonth(); // 0-11

    // Check if "Today" is in the currently viewed month/year to highlight it
    const isCurrentMonthView = todayDate.getFullYear() === currentYear && todayDate.getMonth() === currentMonthIndex;
    const todayDay = todayDate.getDate();

    const outsideSeason = currentMonthIndex >= 3 && currentMonthIndex <= 8;
    const currentMonthName = `${currentMonthIndex + 1}월`;

    // Calculate days in current month
    const daysInMonth = new Date(currentYear, currentMonthIndex + 1, 0).getDate();

    // Calculate start day of week (0=Sun, 1=Mon, etc.)
    const firstDayOfMonth = new Date(currentYear, currentMonthIndex, 1).getDay();

    // Selected days for NEW reservation
    const [selectedDays, setSelectedDays] = useState<number[]>(() => validStayKey(initialDate) ? [parseStayDate(initialDate).getDate()] : []);
    const externalDate = useRef(initialDate);
    useEffect(() => { if (initialDate === externalDate.current) return; externalDate.current = initialDate; if (validStayKey(initialDate)) { const date = parseStayDate(initialDate); if (date.getFullYear() !== currentYear || date.getMonth() !== currentMonthIndex || !selectedDays.includes(date.getDate())) { setViewDate(date); setSelectedDays([date.getDate()]); } } }, [initialDate, currentYear, currentMonthIndex, selectedDays]);
    const [policyDates, setPolicyDates] = useState('');
    const selectionKey = `${currentYear}-${currentMonthIndex}-${[...selectedDays].sort((a,b)=>a-b).join(',')}`;
    const [submittingStay, setSubmittingStay] = useState(false);
    const admission = useReservationAdmission();
    const stayLock = useRef(false);

    // Guest State
    const [guestName, setGuestName] = useState('');
    const [guestPhone, setGuestPhone] = useState('');
    const [guestDetail, setGuestDetail] = useState<GuestDetail | null>(null);
    const [isGuestModalOpen, setIsGuestModalOpen] = useState(isGuest); // Open modal on mount if isGuest is true

    // Existing Reservations (Fetched from API)
    const [myReservations, setMyReservations] = useState<MyReservation[]>([]);

    // User's Crew ID
    const [crewId, setCrewId] = useState<number | null>(null);
    const [passRevision, setPassRevision] = useState(0);

    // Phone Sharing Consent State
    const [showPhoneConsentModal, setShowPhoneConsentModal] = useState(false);

    // Fetch Reservations on Mount


    // Crew Details for Reservation Settings
    // Fetch Reservations Helper
    // Fetch Reservations Helper
    // Same source as 나의 달력 (per crew, per month), so both screens show the same bookings,
    // waiting ones included.
    const monthKey = `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}`;
    const fetchReservations = useCallback(async () => {
        if (isGuest || !crewId) {
            setMyReservations([]);
            return;
        }
        try {
            const data = await getMyCrewCalendar(crewId, `${monthKey}-01`);
            setMyReservations(data.my_reservations ?? []);
        } catch (error) {
            console.error("Failed to fetch my reservations:", error);
        }
    }, [crewId, isGuest, monthKey]);

    useEffect(() => { void fetchReservations(); }, [fetchReservations]);

    // Crew Details for Reservation Settings
    const [crew, setCrew] = useState<CrewDetail | null>(null);

    // Fetch User Info -> Crew ID -> Crew Detail
    const fetchAllData = useCallback(async () => {
        try {
            if (isGuest && guestCrewId) {
                setCrewId(guestCrewId);
                setCrew(await getCrewInfo(guestCrewId));
                return;
            }
            const userData = await getUserInfo();
            // The booking question is skipped only while the server still holds 항상 동의.
            void syncPhoneSharing(userData.phoneSharingAlways);
            if (userData.crew && userData.crew.crewId) {
                const cId = userData.crew.crewId;
                setCrewId(cId);

                // Fetch full crew info
                // Fetch full crew info
                // Dynamically import or use existing import if added
                // const { getCrewInfo } = await import('../services/crew');
                const crewData = await getCrewInfo(cId);
                setCrew(crewData);
            }

        } catch (error) {
            console.error("Failed to load data:", error);
        }
    }, [guestCrewId, isGuest]);

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    // Derived state: reserved days for the current month view
    const monthReservations = myReservations.filter(r => r.date.slice(0, 7) === monthKey && reservationState(r.status));
    const reservedDays = monthReservations.map(r => Number(r.date.slice(8, 10)));
    const waitingDays = monthReservations.filter(r => reservationState(r.status) !== 'confirmed').map(r => Number(r.date.slice(8, 10)));

    const [withdrawDay, setWithdrawDay] = useState<number | null>(null);
    const [withdrawing, setWithdrawing] = useState(false);
    const [consentSheetOpen, setConsentSheetOpen] = useState(false);
    const { showResult, toast } = useFeedback();
    // Keeps the date in the dialog text while it animates out after closing.
    const shownWithdrawDay = useRef<number | null>(null);
    if (withdrawDay !== null) shownWithdrawDay.current = withdrawDay;
    const withdrawingReview = reservationState(myReservations.find(r => r.date.slice(0, 10) === `${monthKey}-${String(shownWithdrawDay.current).padStart(2, '0')}`)?.status) === 'pending_approval';

    // Which nights can be booked comes from the server, which applies the season house's own opening
    // policy (weekly, always open, rolling window, closing cutoff). The crew's legacy weekly fields do not
    // describe that policy, so nothing here re-derives it.
    const [availabilityByCrew, setAvailabilityByCrew] = useState<{ crewId: number | null; days: Record<string, ReservationDayAvailability> }>({ crewId: null, days: {} });
    const [availabilityFailed, setAvailabilityFailed] = useState(false);
    const [availabilityReload, setAvailabilityReload] = useState(0);
    const availability = availabilityByCrew.crewId === crewId ? availabilityByCrew.days : NO_AVAILABILITY;
    useEffect(() => {
        if (!crewId) return;
        let cancelled = false;
        void getDayAvailability(crewId, `${monthKey}-01`, `${monthKey}-${String(daysInMonth).padStart(2, '0')}`)
            .then(list => {
                if (cancelled) return;
                setAvailabilityFailed(false);
                setAvailabilityByCrew(previous => ({
                    crewId,
                    days: { ...(previous.crewId === crewId ? previous.days : {}), ...Object.fromEntries(list.map(item => [item.date, item])) },
                }));
            })
            .catch(error => { console.error('Failed to load day availability:', error); if (!cancelled) setAvailabilityFailed(true); });
        return () => { cancelled = true; };
    }, [crewId, monthKey, daysInMonth, availabilityReload]);

    const dayKey = (day: number) => `${monthKey}-${String(day).padStart(2, '0')}`;
    const availabilityOf = (day: number) => availability[dayKey(day)];
    /** When `day` opens (epoch ms), or null when it is open, closed for good, or not known yet. */
    const opensAtMs = (day: number) => {
        const known = availabilityOf(day);
        return known && !known.bookable && known.opensAt ? kstToDate(known.opensAt).getTime() : null;
    };
    const isDayAvailable = (day: number) => availabilityOf(day)?.bookable === true;

    // Shortly before opening a date can be chosen to wait in the waiting room; the server shuffles
    // everyone who waits before opening at the opening instant.
    const opensSoon = (day: number) => {
        const at = opensAtMs(day);
        if (at == null) return false;
        const remaining = at - Date.now();
        return remaining > 0 && remaining <= PRE_OPEN_WAIT_MS;
    };
    const canSelectDay = (day: number) => isDayAvailable(day) || opensSoon(day);
    // The opening instant has passed but the answer on screen is still "not open yet": the server's
    // newer answer is on its way, so the date is neither droppable nor submittable until it arrives.
    const awaitsFreshAnswer = (day: number) => {
        const at = opensAtMs(day);
        return at != null && at <= Date.now();
    };
    // A date carried over from another screen (crew calendar, my calendar, an old link) may not be
    // bookable here; drop it once the server has said so instead of offering to submit it.
    const unselectableDays = selectedDays.filter(day => availabilityOf(day) && !canSelectDay(day) && !awaitsFreshAnswer(day)).join(',');
    useEffect(() => {
        if (!unselectableDays) return;
        const drop = unselectableDays.split(',').map(Number);
        setSelectedDays(days => days.filter(day => !drop.includes(day)));
    }, [unselectableDays]);
    // Until the server has answered for a selected night, submitting it would only be a guess.
    const selectionUnconfirmed = selectedDays.some(day => !availabilityOf(day) || awaitsFreshAnswer(day));
    // Ask again right after the earliest selected night opens, instead of waiting for the banner.
    const nextSelectedOpenMs = selectedDays.reduce<number | null>((soonest, day) => {
        const at = opensAtMs(day);
        return at != null && (soonest == null || at < soonest) ? at : soonest;
    }, null);
    useEffect(() => {
        if (nextSelectedOpenMs == null) return;
        const timer = window.setTimeout(() => setAvailabilityReload(value => value + 1), Math.max(nextSelectedOpenMs - Date.now(), 0) + 1000);
        return () => window.clearTimeout(timer);
    }, [nextSelectedOpenMs, availabilityByCrew]);
    const waitsForOpening = selectedDays.some(opensSoon);

    // The earliest not-yet-open date in view and when it opens, for the countdown banner.
    const [, setOpenTick] = useState(0);
    const nextOpening = (() => {
        const today = new Date(); today.setHours(0, 0, 0, 0);
        for (let day = 1; day <= daysInMonth; day++) {
            if (new Date(currentYear, currentMonthIndex, day) < today) continue;
            const opensAt = availabilityOf(day) && !availabilityOf(day)!.bookable ? availabilityOf(day)!.opensAt : null;
            if (!opensAt || kstToDate(opensAt).getTime() <= Date.now()) continue;
            return { day, stayDate: dayKey(day), opensAt };
        }
        return null;
    })();

    // Re-render when the next opening's waiting room opens, so its dates become selectable.
    const nextOpeningAt = nextOpening?.opensAt;
    useEffect(() => {
        if (!nextOpeningAt) return;
        const enter = kstToDate(nextOpeningAt).getTime() - PRE_OPEN_WAIT_MS - Date.now();
        if (enter <= 0) return;
        const id = window.setTimeout(() => setOpenTick(value => value + 1), Math.min(enter + 100, 2_147_483_647));
        return () => window.clearTimeout(id);
    }, [nextOpeningAt]);

    const isPastDay = (day: number) => {
        const now = new Date();
        return new Date(currentYear, currentMonthIndex, day) < new Date(now.getFullYear(), now.getMonth(), now.getDate());
    };

    const toggleDay = (day: number) => {
        // An upcoming booking of mine opens the cancel confirmation; past stays stay read-only.
        if (reservedDays.includes(day)) {
            if (isPastDay(day)) return;
            setWithdrawDay(day);
            return;
        }

        // Selection logic for NEW reservation
        if (!canSelectDay(day)) return;

        const next = selectedDays.includes(day) ? selectedDays.filter(d => d !== day) : [...selectedDays, day];
        setSelectedDays(next);
        // The parent echoes this date through initialDate. A removed night must never be reselected.
        const anchor = next[next.length - 1];
        onDateChange?.(anchor ? stayKey(new Date(currentYear, currentMonthIndex, anchor)) : null);
    };

    const confirmWithdraw = async () => {
        if (withdrawDay !== null && crewId && !withdrawing) {
            setWithdrawing(true);
            try {
                const dateStr = `${monthKey}-${String(withdrawDay).padStart(2, '0')}`;
                const reservation = myReservations.find(r => r.date.slice(0, 10) === dateStr);
                if (!reservation) {
                    alert("예약 정보를 찾을 수 없습니다.");
                    return;
                }
                const reviewPending = reservationState(reservation.status) === 'pending_approval';
                const detail = await getReservationDetail(crewId, dateStr);
                if (detail.cancellable === false && !reviewPending) {
                    toast({ message: '취소 가능 기간이 아니에요. 운영진에게 문의해 주세요.', tone: 'error' });
                    return;
                }
                await cancelReservation(crewId, reservation.reservation_id);
                setPassRevision(value => value + 1);
                toast({ message: `${currentMonthIndex + 1}/${withdrawDay} ${reviewPending ? '추가 신청을 취소했어요.' : '예약을 취소했어요.'}` });

                // Refresh list
                await fetchReservations();
            } catch (error) {
                console.error("Cancellation failed:", error);
                toast({ message: '예약 취소에 실패했어요. 다시 시도해 주세요.', tone: 'error' });
            } finally {
                setWithdrawing(false);
                setWithdrawDay(null);
            }
        }
    };

    // Navigation Bounds
    const { start: minDate, end: maxDate } = getReservationSeason(todayDate);

    const handlePrevMonth = () => {
        const newDate = new Date(currentYear, currentMonthIndex - 1, 1);
        if (newDate >= minDate) {
            setViewDate(newDate);
            setSelectedDays([]); // Reset selection on month change
        }
    };

    const handleNextMonth = () => {
        const newDate = new Date(currentYear, currentMonthIndex + 1, 1);
        if (newDate <= maxDate) {
            setViewDate(newDate);
            setSelectedDays([]); // Reset selection
        }
    };

    const canGoPrev = new Date(currentYear, currentMonthIndex - 1, 1) >= minDate;
    const canGoNext = new Date(currentYear, currentMonthIndex + 1, 1) <= maxDate;

    // Submit Reservation
    const handleSubmit = async () => {
        if (outsideSeason || selectedDays.length === 0 || selectionUnconfirmed || policyDates !== selectionKey || stayLock.current) return;

        if (!crewId) {
            alert("크루 정보를 불러오는 중입니다. 잠시 후 다시 시도해주세요.");
            return;
        }
        if (isGuest && crew?.seasonHouseGuestEnabled === false) {
            alert("이 크루는 현재 시즌방 게스트 예약을 사용하지 않습니다.");
            return;
        }

        // Check phone sharing consent preference if NOT guest
        if (!isGuest) {
            if (cachedPhoneSharing() !== 'always') {
                setShowPhoneConsentModal(true);
                return;
            }
        }

        // 항상 동의 already covers this stay on the server; 이번만 동의 is sent only when it was chosen.
        await executeSubmitReservation(false);
    };

    const executeSubmitReservation = async (sharePhone: boolean) => {
        if (stayLock.current || policyDates !== selectionKey) return;
        if (crewId == null) {
            alert("크루 정보를 불러오는 중입니다. 잠시 후 다시 시도해주세요.");
            return;
        }

        // Format dates
        const formattedDates = selectedDays.map(day => {
            return `${currentYear}-${String(currentMonthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        });

        const guestId = isGuest && guestDetail ? guestDetail.id : undefined;
        // The date that opens last decides whether the member waits before opening.
        const lastOpening = [...selectedDays].sort((a, b) => (opensAtMs(b) ?? 0) - (opensAtMs(a) ?? 0))[0];
        const waitDate = formattedDates[selectedDays.indexOf(lastOpening)] ?? formattedDates[0];

        try {
            stayLock.current = true; setSubmittingStay(true);
            // One waiting-room admission covers every selected date and preserves this booking's consent.
            const result = await admission.reserveDates(crewId, formattedDates, guestId, waitDate, sharePhone && guestId === undefined);
            // Every requested night must be answered exactly once; anything else is checked, not trusted.
            const outcome = bookingOutcome(result, formattedDates);
            let reserved: Set<string> | null = null;
            // The member's own calendar can settle unknown nights; a guest's nights are not on it.
            if (outcome.unknownDates.length && guestId === undefined) {
                try {
                    const calendar = await getMyCrewCalendar(crewId, `${monthKey}-01`);
                    reserved = new Set((calendar.my_reservations ?? [])
                        .filter(item => reservationState(item.status))
                        .map(item => item.date.slice(0, 10)));
                } catch { /* unknown nights are then not offered again */ }
            }
            showResult({ tone: outcome.tone, title: outcome.title, body: outcome.body });
            setPassRevision(value => value + 1);
            setPolicyDates('');
            // Booked nights leave the selection; failed ones (and unknown ones not on the calendar) stay.
            setSelectedDays(retryDates(outcome, reserved).map(date => Number(date.slice(8))));
            // Refresh list so the new reservation appears as "reserved" immediately
            await fetchReservations();
        } catch (error) {
            await fetchReservations();
            if (error instanceof Error && error.name === 'AbortError') return;
            console.error("Reservation creation failed:", error);
            const reason = getApiErrorMessage(error) || (getApiErrorStatus(error)
                ? '선택한 날짜를 지금은 신청할 수 없어요. 날짜를 확인한 뒤 다시 시도해 주세요.'
                : '연결 상태를 확인한 뒤 다시 시도해 주세요.');
            showResult({ tone: 'error', title: '예약 신청을 마치지 못했어요', body: reason });
        } finally { stayLock.current = false; setSubmittingStay(false); }
    };

    const savingConsent = useRef(false);
    // Mirrors the ref so the dialog cannot be closed or answered twice while the choice is saved.
    const [consentBusy, setConsentBusy] = useState(false);
    const closeConsent = () => { if (!savingConsent.current) setShowPhoneConsentModal(false); };
    const consentNotice = phoneSharingNotice(crew?.name);
    const handleConfirmConsent = async (choice: PhoneSharingChoice) => {
        if (savingConsent.current || stayLock.current) return;
        savingConsent.current = true;
        setConsentBusy(true);
        try {
            let shareOnce = choice === 'once';
            if (choice === 'always') {
                const saved = await savePhoneSharing('always').then(value => value === 'always', () => false);
                // Not booked silently on a choice that was not saved: the member decides how to go on.
                if (!saved && !window.confirm('항상 동의를 저장하지 못했어요. 이번 예약에만 동의하고 진행할까요?')) return;
                shareOnce = !saved;
            }
            setShowPhoneConsentModal(false);
            await executeSubmitReservation(shareOnce);
        } finally {
            savingConsent.current = false;
            setConsentBusy(false);
        }
    };

    return (
        <ReservationLayout className="crew-calendar-screen reservation-picker" title="예약하기" onBack={onBack} action={isGuest && guestDetail ? <span className="reservation-chip px-3 py-2">{guestDetail.name} · 게스트</span> : undefined}>

            {/* Content */}
            <div data-page-main className="reservation-content">
                <ApplicationQueueNotice view={admission.view} onCancel={admission.cancel} />

                <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-xs leading-5 text-slate-500">{isGuest ? '게스트로 이용할 날짜를 선택하세요.' : '예약 가능한 날짜를 여러 개 선택할 수 있어요.'}</p>
                    {crew?.name && <span className="shrink-0 text-xs font-bold text-brand-navy">{crew.name}</span>}
                </div>
                {!isGuest && crewId && <SeasonPassCard crewId={crewId} refreshKey={passRevision} compact />}
                {availabilityFailed && (
                    <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-900">
                        <span>예약 가능한 날짜를 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.</span>
                        <button type="button" onClick={() => setAvailabilityReload(value => value + 1)} className="shrink-0 rounded-lg border border-amber-700 px-2.5 py-1 font-bold">다시 시도</button>
                    </div>
                )}
                {nextOpening && (
                    <div className="mb-3">
                        <p className="mb-1 px-1 text-xs font-black text-brand-navy">{currentMonthIndex + 1}월 {nextOpening.day}일부터 다음 예약 오픈</p>
                        <ReservationWindowNotice key={nextOpening.opensAt} value={{ bookable: false, opensAt: nextOpening.opensAt }} stayDate={nextOpening.stayDate} crewName={crew?.name} onOpened={() => setAvailabilityReload(value => value + 1)} />
                    </div>
                )}
                {(() => {
                    // Post-deadline seats: say how the selection will be handled before submitting.
                    const modes = selectedDays.map(day => availabilityOf(day)?.bookingMode);
                    const late = modes.includes('LATE_REVIEW') ? 'LATE_REVIEW' : modes.includes('LATE_AUTO') ? 'LATE_AUTO' : null;
                    return late ? <ReservationWindowNotice value={{ bookable: true, bookingMode: late }} /> : null;
                })()}
                <div className="reservation-workspace">
                    <Calendar
                        variant="crew-classic"
                        className="mb-3"
                        footer={<div className="crew-calendar-legend" aria-label="날짜 표시 안내">
                            <span><i aria-hidden="true" className="reservation-legend-swatch is-selected" />선택</span>
                            <span><i aria-hidden="true" className="reservation-legend-swatch is-reserved" />내 예약</span>
                            <span><i aria-hidden="true" className="reservation-legend-swatch is-unavailable" />예약 불가</span>
                        </div>}
                        month={currentMonthName}
                        year={currentYear}
                        startDayOfWeek={firstDayOfMonth}
                        totalDays={daysInMonth}
                        selectedDays={selectedDays}
                        hideHeader={false}
                        onPrevMonth={canGoPrev ? handlePrevMonth : undefined}
                        onNextMonth={canGoNext ? handleNextMonth : undefined}
                        renderDay={(day) => {
                            const isReserved = reservedDays.includes(day);
                            const isSelected = selectedDays.includes(day);
                            // Recalculate availability here or pass it in. Check if day is valid.
                            // Ideally we compute full availability in logic above to keep render clean,
                            // but local logic 'isDayAvailable' calls are fine if not too heavy.
                            const isAvailable = canSelectDay(day);

                            // "Today" check
                            // We highlight today specifically if needed, but for availability:
                            const isToday = day === todayDay && isCurrentMonthView;

                            if (isReserved) {
                                return (
                                    <button
                                        onClick={() => toggleDay(day)}
                                        disabled={isPastDay(day)}
                                        aria-label={`${currentYear}년 ${currentMonthName} ${day}일 내 예약${waitingDays.includes(day) ? '(대기)' : ''}${isPastDay(day) ? ' · 지난 날짜' : ' · 취소하려면 누르세요'}`}
                                        className={`reservation-day is-reserved${waitingDays.includes(day) ? ' is-waiting' : ''}`}
                                    >
                                        {day}
                                        <div className="absolute -top-1 -right-1 bg-white rounded-full p-0.5 shadow-sm">
                                            <CheckIcon className="w-3 h-3 text-[#162660]" />
                                        </div>
                                    </button>
                                );
                            }

                            const buttonClasses = `reservation-day ${isSelected ? 'is-selected' : ''} ${isToday ? 'is-today' : ''}`;

                            return (
                                <button
                                    onClick={() => toggleDay(day)}
                                    disabled={!isAvailable}
                                    aria-label={`${currentYear}년 ${currentMonthName} ${day}일`}
                                    aria-pressed={isSelected}
                                    className={buttonClasses}
                                >
                                    {day}
                                </button>
                            );
                        }}
                    />

                    <aside className="reservation-detail-column">
                        <section className="reservation-panel mb-3" role="status" aria-label="선택한 날짜">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-sm font-bold text-zinc-900">선택한 날짜</h2>
                                {selectedDays.length > 0 && <span className="text-xs font-bold text-brand-navy">{selectedDays.length}일</span>}
                            </div>
                            {selectedDays.length ? (
                                <ul className="mt-2 flex flex-wrap gap-1.5">
                                    {[...selectedDays].sort((a, b) => a - b).map(day => <li key={day} className="rounded-full bg-brand-navy/5 px-2.5 py-1 text-xs font-bold text-brand-navy">{currentMonthIndex + 1}월 {day}일</li>)}
                                </ul>
                            ) : <p className="mt-1.5 text-xs text-slate-500">달력에서 예약할 날짜를 골라 주세요.</p>}
                        </section>
                        <div className="hidden lg:block">
                        {outsideSeason && <p role="alert" className="text-sm text-amber-800">시즌방 신규 예약은 10월부터 3월까지 가능합니다.</p>}
                        <StayPolicyConsent dates={selectedDays.map(day => `${currentYear}-${String(currentMonthIndex+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`)} checked={policyDates === selectionKey} onChange={checked => setPolicyDates(checked ? selectionKey : '')} disabled={submittingStay} />
                        <div className="w-full flex justify-center">
                            <Button
                                disabled={outsideSeason || submittingStay || policyDates !== selectionKey || selectedDays.length === 0 || selectionUnconfirmed || (isGuest && (!guestName || !guestPhone))}
                                onClick={handleSubmit}
                                className="reservation-primary w-full h-14 text-base"
                            >
                                {selectedDays.length ? (waitsForOpening ? `오픈 대기 · ${selectedDays.length}일 예약 신청` : `${selectedDays.length}일 예약 신청`) : '날짜를 선택해주세요'}
                            </Button>
                        </div>
                        </div>

                    </aside>
                </div>

                {/* Mobile: the decision stays under the thumb while the calendar scrolls. */}
                <div className="sticky bottom-0 z-20 -mx-4 mt-3 border-t border-zinc-200 bg-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
                    <div className="flex items-center gap-3">
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-black text-zinc-900">{selectedDays.length ? `${selectedDays.length}일 선택` : '날짜를 선택해 주세요'}</p>
                            <p className="truncate text-xs text-zinc-500">{selectedDays.length ? [...selectedDays].sort((a, b) => a - b).map(day => `${currentMonthIndex + 1}/${day}`).join(', ') : '예약 가능한 날짜를 눌러 고를 수 있어요'}</p>
                        </div>
                        <Button
                            disabled={outsideSeason || submittingStay || selectedDays.length === 0 || selectionUnconfirmed || (isGuest && (!guestName || !guestPhone))}
                            onClick={() => { if (policyDates === selectionKey) void handleSubmit(); else setConsentSheetOpen(true); }}
                            className="reservation-primary h-12 shrink-0 px-5 text-sm"
                        >
                            {selectedDays.length ? (waitsForOpening ? `오픈 대기 · ${selectedDays.length}일` : `${selectedDays.length}일 예약 신청`) : '예약 신청'}
                        </Button>
                    </div>
                </div>
            </div>

            {/* Mobile consent step, opened from the sticky bar. */}
            <AnimatePresence>{consentSheetOpen && (
                <m.div {...overlayMotion} className="fixed inset-0 z-[2000] flex items-end justify-center bg-zinc-950/45 p-3 lg:hidden"
                    onClick={event => { if (event.target === event.currentTarget) setConsentSheetOpen(false); }}>
                    <m.div {...dialogMotion} role="dialog" aria-modal="true" aria-label="숙박일 기준 확인" className="w-full max-w-md rounded-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl">
                        <StayPolicyConsent dates={selectedDays.map(day => `${monthKey}-${String(day).padStart(2,'0')}`)} checked={policyDates === selectionKey} onChange={checked => setPolicyDates(checked ? selectionKey : '')} disabled={submittingStay} />
                        <div className="mt-3 flex gap-2">
                            <button type="button" onClick={() => setConsentSheetOpen(false)} className="min-h-12 flex-1 rounded-xl border border-zinc-200 text-sm font-bold text-zinc-700">닫기</button>
                            <button type="button" disabled={outsideSeason || submittingStay || policyDates !== selectionKey} onClick={() => { setConsentSheetOpen(false); void handleSubmit(); }}
                                className="min-h-12 flex-[2] rounded-xl bg-brand-navy text-sm font-bold text-white disabled:opacity-50">동의하고 {selectedDays.length}일 예약 신청</button>
                        </div>
                    </m.div>
                </m.div>
            )}</AnimatePresence>

            {/* Withdrawal confirmation */}
            <ConfirmDialog
                open={withdrawDay !== null}
                title={withdrawingReview ? '추가 신청을 취소할까요?' : '예약을 취소할까요?'}
                confirmLabel={withdrawingReview ? '취소하기' : '취소하기'}
                busy={withdrawing}
                onConfirm={() => void confirmWithdraw()}
                onCancel={() => setWithdrawDay(null)}
            >
                <strong className="text-zinc-900">{currentMonthIndex + 1}월 {shownWithdrawDay.current}일</strong> {withdrawingReview ? '운영진 검토 중인 신청을 취소해요. 다시 신청하려면 남은 자리가 있어야 해요.' : '예약을 취소하면 되돌릴 수 없어요. 다시 이용하려면 새로 예약해야 해요.'}
            </ConfirmDialog>

            {/* Guest Info Modal */}
            <AnimatePresence>{isGuestModalOpen && (
                <m.div {...overlayMotion}
                    className="absolute inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4 sm:p-6"
                    onClick={onBack}
                >
                    <m.div {...dialogMotion}
                        role="dialog" aria-modal="true" aria-label="게스트 정보" className="reservation-modal w-full max-w-sm min-w-0 flex flex-col items-center"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <h3 className="text-xl font-bold text-[#1E3A8A] mb-1">게스트 정보</h3>
                        <p className="text-xs text-zinc-500 mb-6 text-center leading-tight">
                            게스트로 이용할 사용자의 정보를 입력해주세요.
                        </p>

                        <div className="w-full space-y-4 mb-6 min-w-0">
                            <div className="space-y-2 min-w-0">
                                <label htmlFor="reservation-guest-name" className="text-sm font-bold text-zinc-900 block">이름</label>
                                <input
                                    id="reservation-guest-name"
                                    type="text"
                                    autoComplete="name"
                                    value={guestName}
                                    onChange={(e) => setGuestName(e.target.value)}
                                    className="reservation-input w-full"
                                />
                            </div>
                            <div className="space-y-2 min-w-0">
                                <label htmlFor="reservation-guest-phone" className="text-sm font-bold text-zinc-900 block">전화번호</label>
                                <input
                                    id="reservation-guest-phone"
                                    type="tel"
                                    autoComplete="tel"
                                    value={guestPhone}
                                    onChange={(e) => setGuestPhone(e.target.value)}
                                    className="reservation-input w-full"
                                />
                            </div>
                        </div>

                        <Button
                            className="reservation-primary w-full text-sm"
                            disabled={!guestName || !guestPhone}
                            onClick={async () => {
                                try {
                                    const guest = await registerGuest(guestName, guestPhone);
                                    setGuestDetail(guest);
                                    setIsGuestModalOpen(false);
                                } catch (e) {
                                    console.error("Failed to register guest", e);
                                    alert("게스트 조회/등록에 실패했습니다.");
                                }
                            }}
                        >
                            예약하기
                        </Button>
                    </m.div>
                </m.div>
            )}</AnimatePresence>

            {/* Phone Sharing Consent Modal */}
            <AnimatePresence>{showPhoneConsentModal && (
                <m.div {...overlayMotion} className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={closeConsent} />
                    <m.div {...dialogMotion} role="dialog" aria-modal="true" aria-label="전화번호 제공 동의" className="reservation-modal w-full max-w-sm relative z-10">
                        <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mb-3 text-center">
                            {consentNotice.title}
                        </h3>
                        <dl className="mb-3 space-y-2 text-sm leading-6">
                            {consentNotice.rows.map(row => (
                                <div key={row.label} className="flex gap-3">
                                    <dt className="w-16 shrink-0 text-zinc-500">{row.label}</dt>
                                    <dd className="whitespace-pre-line text-zinc-800 dark:text-zinc-200">{row.value}</dd>
                                </div>
                            ))}
                        </dl>
                        <p className="mb-5 text-xs leading-5 text-zinc-600 dark:text-zinc-400">{consentNotice.refusal}</p>
                        <div className="flex flex-col gap-2">
                            {(['once', 'always', 'none'] as const).map(choice => (
                                <Button
                                    key={choice}
                                    variant="outline"
                                    onClick={() => handleConfirmConsent(choice)}
                                    disabled={consentBusy}
                                    className="reservation-secondary w-full h-11 text-sm"
                                >
                                    {consentNotice.labels[choice]}
                                </Button>
                            ))}
                            <button
                                onClick={closeConsent}
                                disabled={consentBusy}
                                className="w-full h-10 text-xs text-zinc-500 hover:text-zinc-600 font-semibold"
                            >
                                취소
                            </button>
                        </div>
                    </m.div>
                </m.div>
            )}</AnimatePresence>
        </ReservationLayout>
    );
}
