/** The member's answer when booking a stay. 'none' books without sharing the number. */
export type PhoneSharingChoice = 'always' | 'once' | 'none';

/**
 * What the member is told before agreeing to give their phone number to the crew's managers: who gets
 * it, what for, what, for how long, and that saying no does not stop the booking.
 */
export function phoneSharingNotice(crewName?: string | null) {
    return {
        title: '전화번호를 제공할까요?',
        rows: [
            { label: '받는 사람', value: crewName ? `${crewName} 운영진` : '내 크루 운영진' },
            { label: '목적', value: '시즌방 이용 안내, 비상 연락' },
            { label: '항목', value: '휴대전화번호' },
            { label: '기간', value: '이번만 동의: 숙박과 이용금 정산이 끝날 때까지\n항상 동의: 철회하거나 크루를 나갈 때까지' },
        ],
        refusal: '동의하지 않아도 예약할 수 있어요. 항상 동의는 내 정보 > 계정 관리에서 언제든 바꿀 수 있어요.',
        labels: { once: '이번만 동의하고 예약', always: '항상 동의하고 예약', none: '동의하지 않고 예약' } satisfies Record<PhoneSharingChoice, string>,
    };
}
