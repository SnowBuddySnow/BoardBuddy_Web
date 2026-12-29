import { Redirect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { getAccessToken } from '@boardbuddy/shared/lib/session';
import { canWaitForEventOpening, formatEventDateTime, isEventRegistrationAvailable } from '@boardbuddy/shared/lib/eventDateTime';
import { getConsentPendingCopy } from '@boardbuddy/shared/lib/eventRegistration';
import { attending, eventLabel, prepareAnswers, restoreAnswers } from '@boardbuddy/shared/lib/memberEvents';
import { usesTextResponse } from '@boardbuddy/shared/lib/consentResponse';
import { eventDetails, leaveEvent, memberEvents, registerForEvent, sendAnswers } from '@boardbuddy/shared/services/memberEvents';
import type { Event, ParticipantConsentState } from '@boardbuddy/shared/types/api';
import { Body, Card, ErrorNotice, Muted, PrimaryButton, SecondaryButton, SectionTitle } from '../lib/ui';
import { Field, Option, Page, useAction } from '../lib/memberUi';
import { useAdmission } from '../lib/useAdmission';
import { useFocusedLoad } from '../lib/useFocusedLoad';
import { eventsEnabled } from '../lib/platform';

export default function EventsRoute() {
    if (!eventsEnabled) return <Redirect href="/" />;
    return getAccessToken() ? <Events /> : <Redirect href="/sign-in" />;
}

function Events() {
    const [mine, setMine] = useState(false);
    const [id, setId] = useState<number>();
    const { data, refresh, error } = useFocusedLoad(memberEvents, '모임 목록을 불러오지 못했어요.');
    const visible = data?.filter(event => event.status !== 'DRAFT' && (mine ? attending(event) :
        event.visibilityType !== 'LINK_ONLY' || attending(event)));
    if (id) return <Details id={id} back={() => { setId(undefined); refresh(); }} />;
    return <Page title={mine ? '내 모임' : '모임'}>
        <SecondaryButton label={mine ? '전체 모임 보기' : '내 모임 보기'} onPress={() => setMine(!mine)} />
        {error ? <ErrorNotice message={error} onRetry={refresh} /> : !visible ? <Muted>불러오는 중이에요.</Muted> :
            !visible.length ? <Muted>{mine ? '신청한 모임이 없어요.' : '열린 모임이 없어요.'}</Muted> :
                visible.map(event => <Card key={event.id} onPress={() => setId(event.id)}>
                    <Body>{event.title}</Body>
                    <Muted>{formatEventDateTime(event.startsAt)} · {eventLabel(event)}</Muted>
                </Card>)}
    </Page>;
}

function Details({ id, back }: { id: number; back: () => void }) {
    const load = useCallback(() => eventDetails(id), [id]);
    const { data, refresh, error, reload } = useFocusedLoad(load, '모임을 불러오지 못했어요.');
    const queue = useAdmission();
    const action = useAction();
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);
    if (error || !data) return <Page title="모임 정보" back={back}>
        {error ? <ErrorNotice message={error} onRetry={refresh} /> : <Muted>불러오는 중이에요.</Muted>}
    </Page>;
    const { event, payment, paymentFailed, consent, refund } = data;
    const canJoin = isEventRegistrationAvailable(event, now) || canWaitForEventOpening(event, now);
    const policy = refund || payment?.refundPolicy;
    function confirm(cancel: boolean) {
        Alert.alert(cancel ? '신청을 취소할까요?' : '모임에 신청할까요?', event.title, [
            { text: '돌아가기', style: 'cancel' },
            { text: cancel ? '신청 취소' : '신청', onPress: () => void action.run(async () => {
                if (cancel) await leaveEvent(id);
                else if (isEventRegistrationAvailable(event) || canWaitForEventOpening(event)) {
                    await queue.run({ path: `/events/${id}/admission` }, ticket => registerForEvent(id, ticket));
                }
                await reload();
            }) },
        ]);
    }
    return <Page title="모임 정보" back={back}>
        <Card highlighted>
            <Body>{event.title}</Body>
            <Muted>{eventLabel(event)} · {formatEventDateTime(event.startsAt)}</Muted>
            <Body>{[event.locationName, event.locationAddress].filter(Boolean).join(' ')}</Body>
            <Body>{event.description}</Body>
            {event.applicationStartsAt ? <Muted>신청 시작 {formatEventDateTime(event.applicationStartsAt)}</Muted> : null}
            {event.paymentRequired ? <Body>참가비 {event.participationFee?.toLocaleString('ko-KR') ?? '금액 확인 필요'} {event.paymentCurrency === 'KRW' ? '원' : event.paymentCurrency}</Body> : null}
            {policy ? <Muted>환불 안내 · {policy}</Muted> : null}
        </Card>
        {payment ? <Card>
            <Body>입금 안내</Body>
            <Body>{[payment.bankName, payment.bankAccountNumber, payment.bankAccountHolder].filter(Boolean).join(' ')}</Body>
            {payment.paymentDeadlineAt ? <Muted>입금 기한 {formatEventDateTime(payment.paymentDeadlineAt)}</Muted> : null}
            {payment.paymentInstructions ? <Body>{payment.paymentInstructions}</Body> : null}
        </Card> : null}
        {paymentFailed ? <ErrorNotice message="입금 안내를 불러오지 못했어요." onRetry={refresh} /> : null}
        {queue.view ? <Card>
            <Body>{queue.view.submitting ? '신청 중이에요.' : queue.view.position ? `현재 대기 순번 ${queue.view.position}번` : '신청 순서를 기다리고 있어요.'}</Body>
            <SecondaryButton label="대기 중단" disabled={queue.view.submitting} onPress={queue.cancel} />
        </Card> : null}
        {action.notice}
        {canJoin ? <PrimaryButton label={canWaitForEventOpening(event, now) ? '대기실 입장' : '참가 신청'}
            disabled={action.busy} onPress={() => confirm(false)} /> : null}
        {consent?.participantStatus === 'CONSENT_PENDING' && event.status !== 'CANCELLED' ?
            <Questions key={JSON.stringify(consent.items.map(i => [i.id, i.documentVersion, i.contentHash]))} event={event} state={consent} reload={reload} action={action} /> : null}
        {attending(event) && event.status !== 'CANCELLED' ?
            <SecondaryButton destructive label="신청 취소" disabled={action.busy} onPress={() => confirm(true)} /> : null}
    </Page>;
}

function Questions({ event, state, reload, action }: { event: Event; state: ParticipantConsentState;
    reload: () => Promise<void>; action: ReturnType<typeof useAction> }) {
    const [answers, setAnswers] = useState(() => restoreAnswers(state));
    const copy = getConsentPendingCopy(event.joinPolicy);
    const { error, responses, draftBlocked } = prepareAnswers(state, answers);
    function save(draft: boolean) {
        if (draftBlocked || (!draft && error)) return;
        void action.run(async () => {
            await sendAnswers(event.id, responses, draft);
            if (draft) Alert.alert('임시 저장했어요.');
            else await reload();
        });
    }
    return <>
        <SectionTitle>{copy.notice}</SectionTitle>
        {state.consentDueAt ? <Body>제출 기한 {formatEventDateTime(state.consentDueAt)}</Body> : null}
        {state.items.map(item => <Card key={item.id}>
            <Body>{item.title} {item.required ? '(필수)' : '(선택)'}</Body>
            <Muted>{item.content}</Muted>
            {item.responseType === 'CHECKBOX' ? <Option label="동의합니다" checked={!!answers[item.id]?.agreed}
                toggle={() => setAnswers({ ...answers, [item.id]: { agreed: !answers[item.id]?.agreed } })} /> : null}
            {usesTextResponse(item.responseType) ? <Field label="응답" maxLength={5000}
                multiline={item.responseType === 'TEXTAREA'} value={answers[item.id]?.responseText ?? ''}
                placeholder={item.responseType === 'DATE' ? '예) 2026-12-24' : item.responseType === 'TIME' ? '예) 15:30' : ''}
                onChangeText={responseText => setAnswers({ ...answers, [item.id]: { responseText } })} /> : null}
        </Card>)}
        {error ? <Muted>{error}</Muted> : null}
        <SecondaryButton label="임시 저장" disabled={action.busy || draftBlocked} onPress={() => save(true)} />
        <PrimaryButton label={copy.submitLabel} disabled={action.busy || !!error} onPress={() => save(false)} />
    </>;
}
