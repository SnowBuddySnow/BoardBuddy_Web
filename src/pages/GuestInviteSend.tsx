import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { GuestInviteShareCard } from '../components/guest/GuestInviteShareCard';
export default function GuestInviteSend({ crewId, enabled, onBack, onProxyBook }: { crewId: number | null; enabled: boolean; onBack: () => void; onProxyBook: () => void }) {
  return <ReservationLayout title="게스트 초대 보내기" onBack={onBack}><main className="reservation-content space-y-4">{enabled && crewId ? <><GuestInviteShareCard destination={{ type: 'SEASON', id: crewId }} title="시즌방 게스트 초대" description="게스트에게 보낼 링크를 발급·복사하고 사용 상태를 확인하세요. 크루 가입이나 공동 크루 초대와는 다른 링크입니다." /><section className="reservation-panel"><h2 className="font-bold">크루원이 대신 예약할 때</h2><p className="my-2 text-sm text-slate-500">게스트의 본인인증 후 숙박일을 선택해 접수합니다.</p><button onClick={onProxyBook} className="reservation-secondary min-h-12 w-full">게스트 대리 예약</button></section></> : <p role="status">현재 내 크루의 게스트 초대를 이용할 수 없습니다.</p>}</main></ReservationLayout>;
}
