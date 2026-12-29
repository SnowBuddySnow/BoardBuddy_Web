import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getApiErrorMessage, getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import { admissionQueueHint, admissionQueueMessage, isAdmissionCancelled } from '@boardbuddy/shared/lib/applicationAdmission';
import { kstToDate } from '@boardbuddy/shared/lib/kstTime';
import { reservationState } from '@boardbuddy/shared/lib/personalCalendar';
import { phoneSharingNotice, type PhoneSharingChoice } from '@boardbuddy/shared/lib/phoneSharingNotice';
import { getReservationSeason } from '@boardbuddy/shared/lib/reservationSeason';
import {
    availabilityMessage, bookingModeKey, bookingOutcome, canSelectDay, countdownParts, dayBookingState, lateBookingMode, monthGrid,
    nextOpening, retryDates, stayPolicyCopy, waitDateFor, type DayBookingState,
} from '@boardbuddy/shared/lib/stayBooking';
import { kstDateKey, parseStayDate, validStayKey } from '@boardbuddy/shared/lib/stayDate';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { fetchCurrentUser, getMyReservations } from '@boardbuddy/shared/services/member';
import { setPhoneConsent } from '@boardbuddy/shared/services/memberAccount';
import { createReservation, getDayAvailability, reservationAdmissionPath } from '@boardbuddy/shared/services/stayBooking';
import type { MyReservation, ReservationDayAvailability, UserDetail } from '@boardbuddy/shared/types/api';
import { SeasonPassCard } from '../components/SeasonPassCard';
import { colors } from '../lib/theme';
import { useAdmission } from '../lib/useAdmission';
import { Body, Card, ErrorNotice, Muted, PrimaryButton, SecondaryButton, TextButton } from '../lib/ui';

const pad = (n: number) => String(n).padStart(2, '0');
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

type DayCell = { kind: 'mine'; waiting: boolean } | { kind: 'pick'; state: DayBookingState };

export default function BookRoute() {
    return getAccessToken() ? <Book /> : <Redirect href="/sign-in" />;
}

/**
 * Books season-house nights for the member's crew. The server decides which nights are open;
 * the screen only reflects its answer, waits in the waiting room when a night is about to open,
 * and asks for the stay-night agreement and phone sharing consent the way the web does.
 */
function Book() {
    const { date: initialDate } = useLocalSearchParams<{ date?: string }>();
    const [now, setNow] = useState(() => Date.now());
    // Seasons, past nights and booking windows follow the Korean calendar.
    const todayKey = kstDateKey(now);
    const season = useMemo(() => getReservationSeason(parseStayDate(todayKey)), [todayKey]);
    const [month, setMonth] = useState(() => {
        const start = validStayKey(initialDate) ? parseStayDate(initialDate) : season.initialDate;
        return new Date(start.getFullYear(), start.getMonth(), 1);
    });
    const monthKey = `${month.getFullYear()}-${pad(month.getMonth() + 1)}`;
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const outsideSeason = month.getMonth() >= 3 && month.getMonth() <= 8;

    const [user, setUser] = useState<UserDetail>();
    const [loadError, setLoadError] = useState<string | null>(null);
    const [mine, setMine] = useState<MyReservation[]>([]);
    const [availability, setAvailability] = useState<{ month: string; days: Record<string, ReservationDayAvailability> } | null>(null);
    const [availabilityError, setAvailabilityError] = useState(false);
    const [availabilityRevision, setAvailabilityRevision] = useState(0);
    const [selected, setSelected] = useState<string[]>(() => (validStayKey(initialDate) ? [initialDate] : []));
    const [agreedFor, setAgreedFor] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [askingPhone, setAskingPhone] = useState(false);
    const [passRevision, setPassRevision] = useState(0);
    const admission = useAdmission();
    const lock = useRef(false);
    // Alerts and navigation from a booking that finishes after the screen closed are dropped.
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);
    const crewId = user?.crew?.crewId;

    const loadMine = useCallback(async () => {
        try { setMine(await getMyReservations()); } catch { /* the calendar still works without them */ }
    }, []);

    useEffect(() => {
        let active = true;
        fetchCurrentUser()
            .then(next => { if (active) setUser(next); })
            .catch(error => { if (active) setLoadError(getApiErrorMessage(error) ?? '내 정보를 불러오지 못했어요.'); });
        getMyReservations().then(list => { if (active) setMine(list); }).catch(() => {});
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (!crewId) return undefined;
        let active = true;
        getDayAvailability(crewId, `${monthKey}-01`, `${monthKey}-${pad(daysInMonth)}`)
            .then(list => {
                if (!active) return;
                setAvailabilityError(false);
                setAvailability({ month: monthKey, days: Object.fromEntries(list.map(item => [item.date, item])) });
            })
            .catch(() => { if (active) setAvailabilityError(true); });
        return () => { active = false; };
    }, [crewId, monthKey, daysInMonth, availabilityRevision]);

    // A one-second clock drives the countdown and moves nights into their waiting window on time.
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    // Booking windows close at cutoffs the screen cannot see, so ask the server again when the app
    // returns to the foreground, when the Korean date changes and every five minutes.
    const reloadAvailability = useCallback(() => setAvailabilityRevision(value => value + 1), []);
    useEffect(() => {
        const subscription = AppState.addEventListener('change', state => {
            if (state !== 'active') return;
            setNow(Date.now());
            reloadAvailability();
        });
        const timer = setInterval(reloadAvailability, 5 * 60_000);
        return () => { subscription.remove(); clearInterval(timer); };
    }, [reloadAvailability]);
    const firstDay = useRef(todayKey);
    useEffect(() => {
        if (firstDay.current === todayKey) return;
        firstDay.current = todayKey;
        reloadAvailability();
    }, [todayKey, reloadAvailability]);

    const days = availability?.month === monthKey ? availability.days : undefined;
    const dateOf = (day: number) => `${monthKey}-${pad(day)}`;
    const myStay = useMemo(() => {
        const map = new Map<string, MyReservation>();
        for (const item of mine) if (reservationState(item.status)) map.set(item.date.slice(0, 10), item);
        return map;
    }, [mine]);

    const cellOf = (date: string): DayCell => {
        const stay = myStay.get(date);
        if (stay) return { kind: 'mine', waiting: reservationState(stay.status) !== 'confirmed' };
        return { kind: 'pick', state: dayBookingState(days?.[date], now) };
    };

    // Once a shown opening time passes, the answer on screen is stale: ask the server again.
    const awaiting = days ? Object.values(days).some(day => dayBookingState(day, now) === 'awaiting') : false;
    useEffect(() => {
        if (!awaiting) return undefined;
        const timer = setTimeout(() => setAvailabilityRevision(value => value + 1), 1500);
        return () => clearTimeout(timer);
    }, [awaiting, availability]);

    // Nights the server says cannot be booked (a stale link, a night that filled up) drop out of
    // the selection; a night whose opening just passed stays while the fresh answer loads.
    const selection = selected.filter(date => {
        if (!date.startsWith(monthKey)) return false;
        if (!days) return true;
        const state = dayBookingState(days[date], now);
        return canSelectDay(state) || state === 'awaiting';
    }).sort();
    const late = lateBookingMode(selection.map(date => days?.[date]));
    // The agreement covers each night under its booking mode: any night that crosses its deadline and
    // turns into a late (non-cancellable) booking asks again.
    const selectionKey = bookingModeKey(selection, days);
    const selectionStates = selection.map(date => dayBookingState(days?.[date], now));
    // After a failed refresh the nights on screen may be out of date, so nothing can be submitted.
    const selectionReady = selection.length > 0 && !availabilityError && selectionStates.every(canSelectDay);
    const waitsForOpening = selectionStates.includes('opens-soon');
    const agreed = agreedFor === selectionKey && selection.length > 0;
    const opening = days ? nextOpening(Object.keys(days), days, now) : null;
    // A closed season house closes every night alike, so the calendar alone would not say why.
    const crewClosed = days ? Object.values(days).some(day => day.unavailableReason === 'CREW_CLOSED') : false;
    const policy = stayPolicyCopy(selection);

    const toggle = (date: string) => {
        const cell = cellOf(date);
        if (cell.kind === 'mine') {
            router.navigate({ pathname: '/stays', params: { date } });
            return;
        }
        if (!canSelectDay(cell.state) && !selection.includes(date)) return;
        setSelected(current => selection.includes(date) ? current.filter(item => item !== date) : [...current.filter(item => selection.includes(item)), date]);
    };

    const moveMonth = (offset: number) => {
        const next = new Date(month.getFullYear(), month.getMonth() + offset, 1);
        if (next < new Date(season.start.getFullYear(), season.start.getMonth(), 1) || next > season.end) return;
        setMonth(next);
        setSelected([]);
        setAgreedFor('');
    };
    const canPrev = new Date(month.getFullYear(), month.getMonth() - 1, 1) >= new Date(season.start.getFullYear(), season.start.getMonth(), 1);
    const canNext = new Date(month.getFullYear(), month.getMonth() + 1, 1) <= season.end;

    const release = () => {
        lock.current = false;
        if (mounted.current) setSubmitting(false);
    };

    /**
     * Takes the lock before anything else (saving the standing consent included), so the selection and
     * agreement this run captured cannot change or be submitted twice while it is in progress. Before
     * booking, the nights are asked again: if one closed or its booking mode changed since the member
     * agreed, nothing is booked and the member reviews the new terms.
     */
    const startBooking = (choice: PhoneSharingChoice) => {
        if (!crewId || !days || lock.current || !agreed || !selectionReady) return;
        lock.current = true;
        setSubmitting(true);
        const dates = selection;
        const agreedKey = selectionKey;
        void (async () => {
            if (choice === 'always') {
                let always = false;
                try {
                    always = await setPhoneConsent(true);
                } catch { /* handled below */ }
                if (!mounted.current) { release(); return; }
                if (!always) {
                    release();
                    Alert.alert('항상 동의를 저장하지 못했어요', '연결 상태를 확인해 주세요. 이번 예약에만 동의하고 진행할 수도 있어요.', [
                        { text: '취소', style: 'cancel' },
                        { text: '이번만 동의하고 진행', onPress: () => startBooking('once') },
                        { text: '다시 시도', onPress: () => startBooking('always') },
                    ]);
                    return;
                }
                setUser(current => current ? { ...current, phoneSharingAlways: true } : current);
            }
            let fresh: Record<string, ReservationDayAvailability>;
            try {
                const list = await getDayAvailability(crewId, dates[0], dates[dates.length - 1]);
                fresh = Object.fromEntries(list.map(item => [item.date, item]));
            } catch {
                release();
                if (mounted.current) Alert.alert('예약 신청을 마치지 못했어요', '연결 상태를 확인한 뒤 다시 시도해 주세요.');
                return;
            }
            // Left the screen while checking: book nothing the member can no longer see.
            if (!mounted.current) { release(); return; }
            const changed = bookingModeKey(dates, fresh) !== agreedKey
                || dates.some(date => !canSelectDay(dayBookingState(fresh[date], Date.now())));
            if (changed) {
                release();
                if (!mounted.current) return;
                setAgreedFor('');
                reloadAvailability();
                Alert.alert('예약 조건이 바뀌었어요', '선택한 날짜의 예약 가능 여부나 조건이 바뀌었어요. 안내를 다시 확인한 뒤 동의해 주세요.');
                return;
            }
            // 항상 동의 is kept on the server, so only an explicit 이번만 동의 is sent with the booking.
            await book(dates, fresh, choice === 'once');
        })();
    };

    const book = async (dates: string[], fresh: Record<string, ReservationDayAvailability>, shareOnce: boolean) => {
        try {
            const result = await admission.run(
                { path: reservationAdmissionPath(crewId!), payload: { date: waitDateFor(dates, fresh), guestId: undefined } },
                ticket => createReservation(crewId!, dates, undefined, 1, ticket, shareOnce),
            );
            const outcome = bookingOutcome(result, dates);
            // Nights whose outcome the answer left open are checked against the member's reservations.
            let reserved: Set<string> | null = null;
            if (outcome.unknownDates.length) {
                try {
                    const list = await getMyReservations();
                    if (mounted.current) setMine(list);
                    reserved = new Set(list.filter(item => reservationState(item.status)).map(item => item.date.slice(0, 10)));
                } catch { /* unknown nights are then not offered again */ }
            }
            if (!mounted.current) return;
            // Booked nights leave the selection; nights that failed (or are confirmed not booked) stay.
            setSelected(retryDates(outcome, reserved));
            setAgreedFor('');
            Alert.alert(outcome.title, outcome.body, outcome.tone === 'error'
                ? [{ text: '확인' }, { text: '나의 시즌방 보기', onPress: () => router.replace('/stays') }]
                : [{ text: '계속 예약' }, { text: '나의 시즌방 보기', onPress: () => router.replace('/stays') }]);
        } catch (error) {
            if (mounted.current && !isAdmissionCancelled(error)) {
                const reason = getApiErrorMessage(error) || (getApiErrorStatus(error)
                    ? '선택한 날짜를 지금은 신청할 수 없어요. 날짜를 확인한 뒤 다시 시도해 주세요.'
                    : '연결 상태를 확인한 뒤 다시 시도해 주세요.');
                Alert.alert('예약 신청을 마치지 못했어요', reason);
            }
        } finally {
            release();
            if (mounted.current) {
                reloadAvailability();
                setPassRevision(value => value + 1);
                void loadMine();
            }
        }
    };

    const submit = () => {
        if (!agreed || !selectionReady || submitting || lock.current) return;
        if (user?.phoneSharingAlways) {
            startBooking('none');
            return;
        }
        setAskingPhone(true);
    };

    const phoneNotice = phoneSharingNotice(user?.crew?.crewName);
    const answerPhone = (choice: PhoneSharingChoice) => {
        setAskingPhone(false);
        startBooking(choice);
    };

    const submitLabel = selection.length
        ? (waitsForOpening ? `오픈 대기 · ${selection.length}일 예약 신청` : `${selection.length}일 예약 신청`)
        : '날짜를 선택해 주세요';

    return (
        <SafeAreaView style={styles.screen}>
            <View style={styles.topBar}>
                <Text accessibilityRole="header" style={styles.title}>예약하기</Text>
                {/* An app link can open this screen first, with nothing to go back to. */}
                <TextButton label="닫기" onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/home'); }} />
            </View>
            <ScrollView contentContainerStyle={styles.body}>
                {loadError ? <ErrorNotice message={loadError} /> : null}
                {user && !user.crew ? <Card><Body>소속 크루가 있어야 시즌방을 예약할 수 있어요.</Body></Card> : null}
                {user?.crew ? <Muted>{user.crew.crewName} · 예약 가능한 날짜를 여러 개 선택할 수 있어요.</Muted> : null}
                {crewId ? <SeasonPassCard crewId={crewId} refreshKey={passRevision} compact /> : null}
                {availabilityError ? <ErrorNotice message="예약 가능한 날짜를 불러오지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요." onRetry={() => setAvailabilityRevision(value => value + 1)} /> : null}

                {crewClosed ? <Card><Body>현재 시즌방이 오픈되지 않았습니다.</Body><Muted>{availabilityMessage({ bookable: false, unavailableReason: 'CREW_CLOSED' })}</Muted></Card> : null}

                {opening ? (
                    <Card>
                        <Text style={styles.openingTitle}>{Number(opening.date.slice(5, 7))}월 {Number(opening.date.slice(8))}일부터 다음 예약 오픈</Text>
                        <Muted>{availabilityMessage({ bookable: false, opensAt: opening.opensAt })}</Muted>
                        <Text style={styles.countdown} accessibilityLiveRegion="none">
                            {countdownParts(kstToDate(opening.opensAt).getTime() - now).map(([value, unit]) => `${value}${unit}`).join(' ')} 남음
                        </Text>
                    </Card>
                ) : null}

                <View style={styles.monthBar}>
                    <Pressable accessibilityRole="button" accessibilityLabel="이전 달" disabled={!canPrev} onPress={() => moveMonth(-1)} hitSlop={12} style={styles.monthArrow}>
                        <Text style={[styles.monthArrowLabel, !canPrev && styles.dim]}>‹</Text>
                    </Pressable>
                    <Text style={styles.monthLabel}>{month.getFullYear()}년 {month.getMonth() + 1}월</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel="다음 달" disabled={!canNext} onPress={() => moveMonth(1)} hitSlop={12} style={styles.monthArrow}>
                        <Text style={[styles.monthArrowLabel, !canNext && styles.dim]}>›</Text>
                    </Pressable>
                </View>

                {outsideSeason ? <Muted>시즌방 신규 예약은 10월부터 3월까지 가능합니다.</Muted> : null}

                <View style={styles.grid}>
                    <View style={styles.week}>
                        {WEEKDAYS.map(label => <Text key={label} style={styles.weekday}>{label}</Text>)}
                    </View>
                    {monthGrid(month.getFullYear(), month.getMonth()).map((week, index) => (
                        <View key={index} style={styles.week}>
                            {week.map((day, column) => {
                                if (day == null) return <View key={`blank-${column}`} style={styles.cell} />;
                                const date = dateOf(day);
                                const cell = cellOf(date);
                                const isSelected = selection.includes(date);
                                const enabled = cell.kind === 'mine' || canSelectDay(cell.state) || isSelected;
                                const label = cell.kind === 'mine'
                                    ? `${month.getMonth() + 1}월 ${day}일 내 예약${cell.waiting ? ' 대기' : ''}`
                                    : `${month.getMonth() + 1}월 ${day}일${isSelected ? ' 선택됨' : canSelectDay(cell.state) ? '' : ' 예약 불가'}`;
                                return (
                                    <Pressable
                                        key={date}
                                        accessibilityRole="button"
                                        accessibilityLabel={label}
                                        accessibilityState={{ selected: isSelected, disabled: !enabled }}
                                        disabled={!enabled || submitting}
                                        onPress={() => toggle(date)}
                                        style={styles.cell}
                                    >
                                        <View style={[
                                            styles.dayBubble,
                                            cell.kind === 'mine' && (cell.waiting ? styles.dayMineWaiting : styles.dayMine),
                                            isSelected && styles.daySelected,
                                        ]}>
                                            <Text style={[
                                                styles.dayLabel,
                                                !enabled && styles.dayDisabled,
                                                (isSelected || (cell.kind === 'mine' && !cell.waiting)) && styles.dayLabelInverse,
                                            ]}>{day}</Text>
                                        </View>
                                    </Pressable>
                                );
                            })}
                        </View>
                    ))}
                    <View style={styles.legend}>
                        <Legend swatch={styles.daySelected} label="선택" />
                        <Legend swatch={styles.dayMine} label="내 예약" />
                        <Legend swatch={styles.dayMineWaiting} label="대기·승인 대기" />
                    </View>
                </View>

                {late ? <Muted>{availabilityMessage({ bookable: true, bookingMode: late })}</Muted> : null}

                <Card>
                    <Text style={styles.sectionLabel}>선택한 날짜{selection.length ? ` · ${selection.length}일` : ''}</Text>
                    <Muted>{selection.length
                        ? selection.map(date => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`).join(', ')
                        : '달력에서 예약할 날짜를 골라 주세요.'}</Muted>
                </Card>

                {policy ? (
                    <Card>
                        <Text style={styles.sectionLabel}>{policy.title}</Text>
                        <Muted>{policy.example}</Muted>
                        <Muted>{policy.rule}</Muted>
                        <Pressable
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: agreed, disabled: submitting }}
                            disabled={submitting}
                            onPress={() => setAgreedFor(agreed ? '' : selectionKey)}
                            style={styles.agreeRow}
                        >
                            <View style={[styles.checkbox, agreed && styles.checkboxOn]}>
                                {agreed ? <Text style={styles.checkmark}>✓</Text> : null}
                            </View>
                            <Text style={styles.agreeLabel}>{policy.agree} *</Text>
                        </Pressable>
                    </Card>
                ) : null}

                <PrimaryButton
                    label={submitting && !admission.view ? '처리 중…' : submitLabel}
                    onPress={submit}
                    disabled={outsideSeason || submitting || !agreed || !selectionReady || !crewId}
                />
            </ScrollView>

            {/* Four answers: more than an Android alert can show. */}
            <Modal visible={askingPhone} transparent animationType="fade" onRequestClose={() => setAskingPhone(false)}>
                <View style={styles.sheetBackdrop}>
                    <View style={styles.sheet} accessibilityViewIsModal>
                        <ScrollView contentContainerStyle={styles.sheetBody}>
                            <Text accessibilityRole="header" style={styles.sheetTitle}>{phoneNotice.title}</Text>
                            {phoneNotice.rows.map(row => (
                                <View key={row.label} style={styles.sheetRow}>
                                    <Text style={styles.sheetLabel}>{row.label}</Text>
                                    <Text style={styles.sheetValue}>{row.value}</Text>
                                </View>
                            ))}
                            <Muted>{phoneNotice.refusal}</Muted>
                            <SecondaryButton label={phoneNotice.labels.once} onPress={() => answerPhone('once')} />
                            {/* The standing choice is saved first; if that fails nothing is booked until the member decides. */}
                            <SecondaryButton label={phoneNotice.labels.always} onPress={() => answerPhone('always')} />
                            <SecondaryButton label={phoneNotice.labels.none} onPress={() => answerPhone('none')} />
                            <TextButton label="취소" onPress={() => setAskingPhone(false)} />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {admission.view ? (
                <View style={styles.queue} accessibilityRole="alert">
                    <Text style={styles.queueTitle} accessibilityLiveRegion="polite">{admissionQueueMessage(admission.view)}</Text>
                    <Text style={styles.queueHint}>{admissionQueueHint(admission.view)}</Text>
                    {!admission.view.submitting ? <SecondaryButton label="대기 그만하기" onPress={admission.cancel} /> : null}
                </View>
            ) : null}
        </SafeAreaView>
    );
}

function Legend({ swatch, label }: { swatch: object; label: string }) {
    return (
        <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, swatch]} />
            <Text style={styles.legendLabel}>{label}</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.paper },
    topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8 },
    title: { fontSize: 24, fontWeight: '700', color: colors.navy },
    body: { padding: 20, gap: 12, paddingBottom: 200 },
    openingTitle: { fontSize: 14, fontWeight: '800', color: colors.navy },
    countdown: { fontSize: 18, fontWeight: '800', color: colors.navy, fontVariant: ['tabular-nums'] },
    monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
    monthArrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
    monthArrowLabel: { fontSize: 28, color: colors.navy },
    monthLabel: { fontSize: 17, fontWeight: '700', color: colors.text },
    dim: { opacity: 0.25 },
    grid: { borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white, padding: 8 },
    week: { flexDirection: 'row' },
    weekday: { flex: 1, textAlign: 'center', fontSize: 12, fontWeight: '700', color: colors.muted, paddingVertical: 6 },
    cell: { flex: 1, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
    dayBubble: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
    dayMine: { backgroundColor: colors.navy },
    dayMineWaiting: { backgroundColor: colors.slateSurface },
    daySelected: { backgroundColor: colors.navy, borderWidth: 3, borderColor: colors.lightBlue },
    dayLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
    dayLabelInverse: { color: colors.white },
    dayDisabled: { color: colors.border },
    legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 8, paddingHorizontal: 4 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    legendSwatch: { width: 12, height: 12, borderRadius: 6 },
    legendLabel: { fontSize: 12, color: colors.muted },
    sectionLabel: { fontSize: 14, fontWeight: '700', color: colors.text },
    agreeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
    checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
    checkboxOn: { backgroundColor: colors.navy },
    checkmark: { color: colors.white, fontSize: 14, fontWeight: '800' },
    agreeLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
    queue: {
        position: 'absolute', left: 16, right: 16, bottom: 24, gap: 8, borderRadius: 18, borderWidth: 1,
        borderColor: colors.lightBlue, backgroundColor: '#eff6ff', padding: 16,
        shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8,
    },
    queueTitle: { fontSize: 16, fontWeight: '800', color: colors.navy },
    sheetBackdrop: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: { maxHeight: '90%', borderRadius: 18, backgroundColor: colors.white },
    sheetBody: { padding: 20, gap: 12 },
    sheetTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
    sheetRow: { flexDirection: 'row', gap: 12 },
    sheetLabel: { width: 64, fontSize: 14, lineHeight: 21, color: colors.muted },
    sheetValue: { flex: 1, fontSize: 14, lineHeight: 21, color: colors.text },
    queueHint: { fontSize: 13, lineHeight: 19, color: colors.navy },
});
