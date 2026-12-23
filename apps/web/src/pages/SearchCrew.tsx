import { FormEvent, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, ChevronLeftIcon, ShieldCheck, UsersRound, X } from 'lucide-react';
import SearchField from '../components/SearchField';
import { Button } from '../components/Button';
import { applyToCrew, discoverCrews, type DiscoverableCrew } from '../services/crew';
import { getApiErrorMessage, getRawApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { isCrewSchoolVerificationRequired } from '@boardbuddy/shared/lib/crewSchoolVerification';
import { consumeNonMemberPostSignupBanner } from '../lib/nonMemberConversion';
import { LoadingState } from '../components/LoadState';

interface SearchCrewProps {
    onBack: () => void;
    onJoined?: () => void;
    onApplied?: () => void;
    onSkip?: () => void;
    forSchoolEvent?: boolean;
}

export default function SearchCrew({ onBack, onJoined, onApplied, onSkip, forSchoolEvent }: SearchCrewProps) {
    const [conversionBanner] = useState(() => consumeNonMemberPostSignupBanner());
    const [crews, setCrews] = useState<DiscoverableCrew[]>([]);
    const [query, setQuery] = useState(() => conversionBanner?.crewHint ?? '');
    const [selectedCrew, setSelectedCrew] = useState<DiscoverableCrew | null>(null);
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [appliedCrewId, setAppliedCrewId] = useState<number | null>(null);
    const [joined, setJoined] = useState(false);

    useEffect(() => {
        let cancelled = false;
        discoverCrews()
            .then((result) => {
                if (!cancelled) setCrews(result);
            })
            .catch(() => {
                if (!cancelled) setError('크루 목록을 불러오지 못했습니다.');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const filteredCrews = useMemo(() => {
        const normalized = query.trim().toLocaleLowerCase('ko-KR');
        const eligible = forSchoolEvent ? crews.filter(crew => crew.schoolId != null) : crews;
        if (!normalized) return eligible;
        return eligible.filter((crew) => [
            crew.crewName,
            crew.crewCode,
            crew.schoolName || '',
        ].some((value) => value.toLocaleLowerCase('ko-KR').includes(normalized)));
    }, [crews, query, forSchoolEvent]);

    const openApplication = (crew: DiscoverableCrew) => {
        setSelectedCrew(crew);
        setError('');
    };

    const submitApplication = async (event: FormEvent) => {
        event.preventDefault();
        if (!selectedCrew || selectedCrew.joinRequestsClosed) return;
        setSubmitting(true);
        setError('');
        try {
            const result = await applyToCrew(selectedCrew.crewId);
            setAppliedCrewId(selectedCrew.crewId);
            setJoined(result.status === 'JOINED');
            setSelectedCrew(null);
            if (result.status === 'JOINED') onJoined?.();
            else onApplied?.();
        } catch (requestError) {
            const message = getRawApiErrorMessage(requestError);
            setError(message === 'This crew is not accepting join requests'
                ? '이 크루는 지금 가입 신청을 받지 않아요. 운영진에게 초대 링크를 받아 주세요.'
                : message === 'School verification is required to join this crew'
                    ? '이 크루에 가입하려면 먼저 학교 인증을 완료해야 합니다.'
                : getApiErrorMessage(requestError) || '가입 신청에 실패했습니다.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="relative flex h-full flex-1 flex-col overflow-hidden bg-[#FAF8F3]">
            <header className="relative z-10 flex items-center justify-between border-b border-zinc-200 bg-white px-4 py-3 lg:px-6">
                <Button variant="ghost" onClick={onBack} aria-label="뒤로 가기" className="-ml-2 gap-1 text-zinc-900 hover:bg-transparent">
                    <ChevronLeftIcon className="h-7 w-7" />
                </Button>
                <h1 className="absolute left-1/2 -translate-x-1/2 text-xl font-bold text-zinc-900">크루 검색</h1>
                {onSkip ? <button type="button" onClick={onSkip} disabled={submitting} className="min-h-11 text-xs font-semibold text-slate-500">다음에 하기</button> : <div className="w-8" />}
            </header>

            <div data-page-main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8">
                <div className="mx-auto max-w-5xl">
                    {conversionBanner && (
                        <div role="status" className="mb-5 rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-950 shadow-sm">
                            <p className="font-black text-[#162660]">학생 계정 가입이 완료되었어요!</p>
                            <p className="mt-1 text-xs leading-6 text-emerald-900">
                                {conversionBanner.linkedEventCount > 0
                                    ? `비회원으로 신청한 이벤트 ${conversionBanner.linkedEventCount}건이 내 계정에 자동으로 연결되었습니다. `
                                    : ''}
                                소속 크루를 검색해 가입하거나, 아직 등록되지 않은 크루라면 우측 상단 &lsquo;다음에 하기&rsquo;로 내 이벤트를 먼저 확인할 수 있어요.
                            </p>
                        </div>
                    )}
                    <section className="mb-6 rounded-3xl bg-white p-5 shadow-sm sm:p-7">
                        <p className="text-xs font-bold text-zinc-500">크루 연결 · 1 / 3</p>
                        <h2 className="mt-2 text-2xl font-black text-[#162660]">내 동아리를 찾아볼까요?</h2>
                        <ol aria-label="크루 가입 단계" className="mt-4 flex flex-wrap gap-3 text-sm text-[#162660]"><li className="font-bold">1. 크루 찾기</li><li>2. 가입 신청</li><li>3. 가입 상태 확인</li></ol>
                        <p className="mt-4 text-sm leading-6 text-zinc-600">{forSchoolEvent
                            ? '이 이벤트는 학교와 연결된 크루의 멤버가 신청할 수 있어요. 소속 크루에 가입하면 이벤트로 돌아가요.'
                            : '초대 링크 없이도 가입할 수 있어요. 크루 정책에 따라 운영진 승인이나 학교 인증이 필요할 수 있어요.'}</p>
                    </section>
                    <SearchField
                            aria-label="크루 검색"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="크루명, 학교명 또는 크루 코드 검색"
                        />

                    {appliedCrewId != null && (
                        <div className="mt-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-800">
                            <ShieldCheck className="h-4 w-4" />
                            {joined ? '크루에 가입했습니다.' : '가입 신청을 보냈습니다. 크루 운영진의 승인을 기다려 주세요.'}
                        </div>
                    )}
                    {error && !selectedCrew && (
                        <p className="mt-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
                    )}

                    {loading ? (
                        <LoadingState label="크루 목록을 불러오는 중" />
                    ) : filteredCrews.length === 0 ? (
                        <div className="flex h-52 flex-col items-center justify-center text-center">
                            <UsersRound className="mb-3 h-10 w-10 text-zinc-300" />
                            <p className="text-sm font-bold text-zinc-700">
                                {query.trim() ? '검색 결과가 없습니다.' : '가입 가능한 크루가 없습니다.'}
                            </p>
                            <p className="mt-1 text-xs text-zinc-500">승인되어 활성화된 크루만 표시됩니다.</p>
                            <div className="mt-4 flex flex-wrap justify-center gap-2">
                                {query.trim() && (
                                    <Button type="button" variant="outline" size="small" onClick={() => setQuery('')}>
                                        전체 크루 보기
                                    </Button>
                                )}
                                {onSkip && (
                                    <Button type="button" variant="primary" size="small" onClick={onSkip} className="bg-[#162660] border-[#162660]">
                                        크루 없이 내 이벤트 먼저 보기
                                    </Button>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="mt-5 grid gap-3 md:grid-cols-2">
                            {filteredCrews.map((crew) => (
                                <article key={crew.crewId} className="flex min-h-36 items-center gap-4 rounded-2xl border border-zinc-200 bg-white p-4">
                                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#162660]/8 text-lg font-black text-[#162660]">
                                        {crew.profileImageUrl
                                            ? <img src={crew.profileImageUrl} alt="" className="h-full w-full object-cover" />
                                            : crew.crewName.slice(0, 1)}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <h2 className="truncate text-base font-black text-zinc-900">{crew.crewName}</h2>
                                        <p className="mt-1 truncate text-xs text-zinc-500">{crew.schoolName || '학교 미지정'}</p>
                                        <p className="mt-1 text-xs font-semibold text-zinc-500">{crew.crewCode} · 멤버 {crew.memberCount}명</p>
                                        {crew.unmanaged ? (
                                            <span className="mt-2 inline-block rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">
                                                운영 전 · 바로 가입
                                            </span>
                                        ) : crew.verifiedSchoolAutoJoinEnabled ? (
                                            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-800">
                                                <BadgeCheck className="h-3 w-3" /> 소속 학교 인증 시 바로 가입
                                            </span>
                                        ) : isCrewSchoolVerificationRequired(crew) && (
                                            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-xs font-bold text-[#162660]">
                                                <BadgeCheck className="h-3 w-3" /> 학교 인증 필수
                                            </span>
                                        )}
                                    </div>
                                    <Button
                                        size="small"
                                        disabled={appliedCrewId != null}
                                        onClick={() => openApplication(crew)}
                                        className="shrink-0 rounded-xl bg-[#162660] border-[#162660] hover:bg-[#0f1b48]"
                                    >
                                        가입
                                    </Button>
                                </article>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {selectedCrew && (
                <div className="absolute inset-0 z-[60] flex items-end justify-center bg-zinc-950/40 p-0 backdrop-blur-[2px] sm:items-center sm:p-6">
                    <form
                        onSubmit={submitApplication}
                        className="max-h-[calc(100dvh-1rem)] w-full overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:max-h-[calc(100dvh-3rem)] sm:max-w-md sm:rounded-3xl"
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="text-xs font-bold text-zinc-500">크루 연결 · 2 / 3</p>
                                <h2 className="mt-1 text-xl font-black text-zinc-900">{selectedCrew.crewName}</h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedCrew(null)}
                                className="flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 cursor-pointer"
                                aria-label="닫기"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        {selectedCrew.verifiedSchoolAutoJoinEnabled ? (
                            <div className="mt-5 flex items-start gap-2 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-xs leading-5 text-emerald-800">
                                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>크루 소속 학교 인증을 완료했다면 신청하는 즉시 가입합니다. 미인증 또는 다른 학교 멤버의 신청은 운영진이 검토합니다. 가입 신청 후 같은 학교 이메일 인증을 완료하면 자동 승인이 켜져 있는 동안 대기 중인 신청이 자동 승인됩니다.</span>
                            </div>
                        ) : isCrewSchoolVerificationRequired(selectedCrew) && (
                            <div className="mt-5 flex items-start gap-2 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs leading-5 text-[#162660]">
                                <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>이 크루는 학교 인증을 완료한 계정만 가입할 수 있습니다.</span>
                            </div>
                        )}
                        {selectedCrew.joinRequestsClosed ? (
                            <p role="status" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                                이 크루는 지금 가입 신청을 받지 않아요. 운영진에게 크루 초대 링크를 받아 가입해 주세요.
                            </p>
                        ) : (
                            <>
                                <p className="mt-6 text-sm leading-6 text-zinc-600">{selectedCrew.unmanaged
                                    ? '아직 크루장이 등록되지 않았어요. 승인 없이 일반 멤버로 가입해 이벤트를 신청할 수 있어요. 내 소속 크루가 맞는지 확인해 주세요.'
                                    : '신청하면 크루 운영진이 확인한 뒤 가입돼요. 크루 설정에 따라 바로 가입될 수도 있어요.'}</p>
                                <Button
                                    type="submit"
                                    autoFocus
                                    disabled={submitting}
                                    className="mt-4 h-14 w-full rounded-2xl border-[#162660] bg-[#162660] text-sm font-black hover:bg-[#0f1b48]"
                                >
                                    {submitting ? '신청 중' : selectedCrew.unmanaged ? '바로 가입하기' : '가입 신청'}
                                </Button>
                            </>
                        )}
                        {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
                    </form>
                </div>
            )}
        </div>
    );
}
