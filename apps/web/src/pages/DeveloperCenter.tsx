import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, ShieldCheck } from 'lucide-react';
import { developerNavigation, type DeveloperDestination } from '../navigation/developer';
import { getApiErrorStatus } from '@boardbuddy/shared/lib/apiError';
import { getDeveloperControls, type DeveloperControls } from '@boardbuddy/shared/services/developerControls';
import SignupPolicySettings from '../components/SignupPolicySettings';
import FeatureFlagSettings from '../components/FeatureFlagSettings';
import DeveloperDeploymentSettings from '../components/DeveloperDeploymentSettings';

const tabs = [
    { id: 'flags', label: '출시·운영 플래그' },
    { id: 'policies', label: '가입 정책' },
    { id: 'deployment', label: '배포 설정' },
    { id: 'tools', label: '관리 도구' },
] as const;

export default function DeveloperCenter({ onBack, onNavigate }: {
    onBack: () => void;
    onNavigate: (destination: DeveloperDestination) => void;
}) {
    const [controls, setControls] = useState<DeveloperControls | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    const [tab, setTab] = useState<typeof tabs[number]['id']>('flags');
    useEffect(() => {
        let cancelled = false;
        setLoading(true); setError('');
        getDeveloperControls().then(value => { if (!cancelled) setControls(value); }).catch(failure => {
            if (!cancelled) {
                setControls(null);
                setError([401, 403].includes(getApiErrorStatus(failure) ?? 0)
                    ? '개발자 계정으로 로그인해 주세요. 서비스 설정과 권한 관리는 개발자에게만 제공됩니다.'
                    : '개발자 설정을 불러오지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.');
            }
        }).finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [attempt]);

    return <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[#F5F4F0] text-zinc-900">
        <header className="shrink-0 border-b border-zinc-200 bg-white px-4 py-5 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl items-start gap-3"><button type="button" onClick={onBack} aria-label="개발자 센터에서 나가기" className="-ml-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-slate-100"><ChevronLeft className="h-5 w-5" /></button>
                <div className="min-w-0 flex-1"><p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-[#162660]"><ShieldCheck aria-hidden="true" className="h-4 w-4" />Developer</p>
                    <h1 className="mt-1 text-xl font-black sm:text-2xl">기능·운영 설정</h1><p className="mt-2 text-sm leading-6 text-slate-600">출시 전환, 운영 중단, 가입 정책과 관리 도구를 한곳에서 관리합니다.</p></div>
                {controls && <span className="shrink-0 rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-bold text-[#162660]">{controls.environment}</span>}
            </div>
        </header>
        <div data-page-main className="min-h-0 flex-1 overflow-y-auto"><div className="mx-auto max-w-7xl space-y-5 p-4 pb-24 sm:p-6 lg:p-8">
            {loading ? <p role="status" className="rounded-2xl bg-white p-6 text-sm text-slate-600">개발자 권한과 설정을 확인하는 중...</p>
                : error ? <section className="rounded-2xl border border-red-200 bg-white p-6"><p role="alert" className="text-sm text-red-800">{error}</p>
                    <button type="button" onClick={() => setAttempt(x => x + 1)} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-zinc-300 px-4 text-sm font-bold"><RefreshCw aria-hidden="true" className="h-4 w-4" />권한·설정 다시 확인</button></section>
                    : controls && <>
                        <nav aria-label="개발자 설정 분류" className="flex flex-wrap gap-2">{tabs.map(item => <button key={item.id} type="button" aria-current={tab === item.id ? 'page' : undefined}
                            onClick={() => setTab(item.id)} className={`min-h-11 rounded-xl border px-4 text-sm font-bold ${tab === item.id ? 'border-[#162660] bg-[#162660] text-white' : 'border-zinc-200 bg-white text-slate-700 hover:bg-slate-50'}`}>{item.label}</button>)}</nav>
                        {tab === 'flags' && <FeatureFlagSettings />}
                        {tab === 'policies' && <div className="space-y-4"><div><h2 className="text-lg font-black text-[#162660]">가입 정책</h2><p className="mt-1 text-sm leading-6 text-slate-600">일반·학생 가입과 070 허용은 상시 운영 정책입니다. 출시 후 제거할 임시 플래그와 구분해 관리합니다.</p></div><SignupPolicySettings /></div>}
                        {tab === 'deployment' && <DeveloperDeploymentSettings settings={controls.settings} />}
                        {tab === 'tools' && <section aria-label="개발자 관리 도구"><h2 className="text-lg font-black text-[#162660]">관리 도구</h2>
                            <div className="mt-4 grid gap-3 sm:grid-cols-2">{developerNavigation.filter(item => item.id !== 'developer_center').map(({ id, label, description, icon: Icon }) => <button key={id} type="button" onClick={() => onNavigate(id)} className="flex min-h-24 items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-5 text-left hover:border-blue-400">
                                <Icon aria-hidden="true" className="h-5 w-5 shrink-0 text-[#162660]" /><span className="min-w-0 flex-1"><span className="block font-bold text-[#162660]">{label}</span><span className="mt-1 block text-sm text-slate-600">{description}</span></span><ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500" /></button>)}</div>
                        </section>}
                    </>}
        </div></div>
    </div>;
}
