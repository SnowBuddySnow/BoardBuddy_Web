import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { GuestInviteShareCard } from '../components/guest/GuestInviteShareCard';

export default function GuestInviteSend({ crewId, enabled, onBack }: { crewId: number | null; enabled: boolean; onBack: () => void }) {
    return <ReservationLayout title="게스트 초대 보내기" onBack={onBack}>
        <div data-page-main className="reservation-content space-y-4">{enabled && crewId
            ? <GuestInviteShareCard destination={{ type: 'SEASON', id: crewId }} title="시즌방 게스트 초대"
                description="링크를 게스트에게 보내 주세요. 게스트가 본인 휴대전화로 인증한 뒤 직접 숙박일을 선택하고 예약해요. 초대 링크 하나는 게스트 한 명만 사용할 수 있어요." />
            : <p role="status">현재 내 크루의 게스트 초대를 이용할 수 없습니다.</p>}</div>
    </ReservationLayout>;
}
