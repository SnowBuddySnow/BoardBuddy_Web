import { useEffect, useState } from 'react';
import { ReservationLayout } from '../components/reservation/ReservationLayout';
import SeasonPassManager from '../components/reservation/SeasonPassManager';
import { getUserInfo } from '../services/user';
import { isCrewManagerRole } from '@boardbuddy/shared/constants/crewRole';
export default function SeasonPasses({ onBack }: { onBack: () => void }) {
  const [crewId, setCrewId] = useState<number>(); const [error, setError] = useState('');
  useEffect(() => { let current = true; void getUserInfo().then(user => { if (!isCrewManagerRole(user.role) || !user.crew) throw Error('access'); if (current) setCrewId(user.crew.crewId); }).catch(() => { if (current) setError('크루 운영진만 이용권을 관리할 수 있습니다.'); }); return () => { current = false; }; }, []);
  return <ReservationLayout title="이용권 관리" onBack={onBack}><div data-page-main className="reservation-content">{error ? <p role="alert">{error}</p> : crewId ? <SeasonPassManager crewId={crewId} /> : <p role="status">이용권을 불러오는 중…</p>}</div></ReservationLayout>;
}
