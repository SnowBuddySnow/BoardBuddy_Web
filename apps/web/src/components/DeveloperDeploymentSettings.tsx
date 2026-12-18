import { SCHOOL_EMAIL_AUTH_AVAILABLE } from '../config/features';
import { eventsEnabled, SEASON_HOUSE_RESERVATIONS_ENABLED } from '../constants/operatingSeason';
import type { DeploymentSettings } from '@boardbuddy/shared/services/developerControls';

const backendControls: { key: keyof DeploymentSettings; title: string; source: string; detail: string }[] = [
    { key: 'seasonHouseReservations', title: '시즌방 API 접근', source: 'SEASON_HOUSE_RESERVATIONS_ENABLED', detail: '시즌방·예약 API의 전체 접근을 제어하는 기존 배포 설정입니다.' },
    { key: 'crewSchoolVerification', title: '크루 학교 인증 적용', source: 'CREW_SCHOOL_VERIFICATION_ENFORCED', detail: '크루 가입의 학교 인증 조건입니다. 일반 출시 플래그와 구분합니다.' },
    { key: 'eventGuestVerification', title: '이벤트 게스트 인증', source: 'EVENT_GUEST_VERIFICATION_ENABLED', detail: '게스트 신청의 인증 절차 적용 여부입니다.' },
    { key: 'phoneVerificationRequired', title: '전화번호 인증 필수', source: 'PHONE_VERIFICATION_REQUIRED', detail: '가입에 필요한 인증 정책입니다. SMS 전송 중단 스위치와 별개입니다.' },
    { key: 'smsTransport', title: 'SMS 전송 연결', source: 'SOLAPI_ENABLED', detail: '전송 서비스 연결 설정입니다. 실행 중단은 운영 스위치에서 관리합니다.' },
    { key: 'schoolEmailTransport', title: '학교 이메일 전송 연결', source: 'SCHOOL_EMAIL_SMTP_ENABLED', detail: '학교별 도메인 허용과 발신자 설정도 함께 충족해야 합니다.' },
    { key: 'schoolImport', title: '학교 가져오기', source: 'SCHOOL_IMPORT_ENABLED', detail: '개발자용 학교 가져오기 도구의 배포 설정입니다.' },
    { key: 'backgroundJobs', title: '백그라운드 작업 실행', source: 'BOARD_BUDDY_BACKGROUND_JOBS_ENABLED', detail: '인스턴스 전체의 스케줄 작업 실행 설정입니다. 개별 작업 중단은 운영 스위치를 사용합니다.' },
];

export default function DeveloperDeploymentSettings({ settings }: { settings: DeploymentSettings }) {
    const browserControls = [
        { key: 'events', title: '이벤트 화면 공개', source: 'VITE_EVENTS_ENABLED', enabled: eventsEnabled(), detail: '현재 웹 버전의 이벤트 목록·운영 화면 노출 설정입니다. RELEASE 전환 후보입니다.' },
        { key: 'school-email', title: '학교 이메일 인증 화면', source: 'VITE_SCHOOL_EMAIL_AUTH_AVAILABLE', enabled: SCHOOL_EMAIL_AUTH_AVAILABLE, detail: '인증 화면 노출 설정입니다. 서버의 전송 연결·학교별 도메인 정책도 적용됩니다.' },
        { key: 'season', title: '시즌방 화면 사용', source: 'SEASON_HOUSE_RESERVATIONS_ENABLED (웹)', enabled: SEASON_HOUSE_RESERVATIONS_ENABLED, detail: '계절별 운영 모드와 크루의 시즌방 정책이 함께 적용됩니다.' },
    ];
    const groups = [
        { title: '웹 배포 설정', detail: '현재 브라우저가 실행 중인 웹 버전의 값입니다.', items: browserControls },
        { title: '서버 배포 설정', detail: '현재 연결된 서버가 적용 중인 값입니다. 연결 자격 증명은 표시하지 않습니다.', items: backendControls.map(item => ({ ...item, enabled: settings[item.key] })) },
    ];
    return <div className="space-y-6"><div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-950">
        이 설정들은 배포 후 반영됩니다. 출시 노출·검증 정책·전송 연결을 함께 살펴보고, 실시간 전환이 필요한 항목을 출시·운영 플래그로 옮깁니다.
    </div>{groups.map(group => <section key={group.title} aria-label={group.title}>
        <h2 className="text-lg font-black text-[#162660]">{group.title}</h2><p className="mt-1 text-sm text-slate-600">{group.detail}</p>
        <ul className="mt-4 grid gap-3 lg:grid-cols-2">{group.items.map(item => <li key={item.key} className="rounded-2xl border border-zinc-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3"><h3 className="font-bold text-zinc-900">{item.title}</h3>
                <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold ${item.enabled ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{item.enabled ? 'ON' : 'OFF'}</span></div>
            <p className="mt-3 text-sm leading-6 text-slate-600">{item.detail}</p>
            <p className="mt-3 break-all font-mono text-xs leading-5 text-slate-600">{item.source}</p>
            <p className="mt-2 text-xs font-bold text-slate-600">배포로 변경</p>
        </li>)}</ul>
    </section>)}</div>;
}
