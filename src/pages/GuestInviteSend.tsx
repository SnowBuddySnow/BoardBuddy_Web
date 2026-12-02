import { ReservationLayout } from '../components/reservation/ReservationLayout';
import { GuestInviteShareCard } from '../components/guest/GuestInviteShareCard';
export default function GuestInviteSend({ crewId, enabled, onBack, onProxyBook }: { crewId: number | null; enabled: boolean; onBack: () => void; onProxyBook: () => void }) {
  return <ReservationLayout title="시즌방 게스트 초대 링크" onBack={onBack}><div data-page-main className="reservation-content space-y-4">{enabled && crewId ? <><GuestInviteShareCard destination={{ type: 'SEASON', id: crewId }} title="시즌방 게스트 초대 링크" description="링크를 보내거나 QR을 보여주면 게스트 예약 화면으로 바로 연결돼요." /><section className="reservation-panel"><h2 className="font-bold">크루원이 대신 예약할 때</h2><p className="my-2 text-sm text-slate-500">게스트의 본인인증 후 숙박일을 선택해 접수합니다.</p><button onClick={onProxyBook} className="reservation-secondary min-h-12 w-full">게스트 대리 예약</button></section></> : <p role="status">현재 내 크루의 게스트 초대를 이용할 수 없습니다.</p>}</div></ReservationLayout>;
}
