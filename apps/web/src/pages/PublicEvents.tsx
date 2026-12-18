import { useEffect, useState } from 'react';
import { CalendarDays, MapPin, Users } from 'lucide-react';
import boardBuddyLogo from '../assets/boardbuddy-logo.svg';
import { Button } from '../components/Button';
import { formatEventDateTime } from '@boardbuddy/shared/lib/eventDateTime';
import { listPublicEvents, type PublicEventListing } from '@boardbuddy/shared/services/publicEvents';

const stateLabels = { OPEN: '신청 가능', UPCOMING: '신청 예정', FULL: '정원 마감', CLOSED: '신청 마감' };

export default function PublicEvents({ onLogin, onOpenEvent }: {
    onLogin: () => void;
    onOpenEvent: (eventCode: string) => void;
}) {
    const [page, setPage] = useState(0);
    const [listing, setListing] = useState<PublicEventListing | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);
    useEffect(() => {
        let active = true;
        const controller = new AbortController();
        setLoading(true); setError(false);
        listPublicEvents(page, controller.signal)
            .then(data => { if (active) setListing(data); })
            .catch(() => { if (active) setError(true); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; controller.abort(); };
    }, [page, retry]);
    return <div data-page-main className="min-h-0 flex-1 overflow-y-auto bg-brand-cream px-4 py-6 text-brand-navy sm:px-8">
        <div className="mx-auto max-w-5xl">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <img src={boardBuddyLogo} alt="BoardBuddy" className="h-8 w-auto" />
                <Button type="button" variant="outline" onClick={onLogin}>로그인</Button>
            </header>
            <div className="mb-6 mt-8">
                <p className="mb-2 text-xs font-bold text-zinc-500">이벤트 둘러보기 · Draft</p>
                <h1 className="text-3xl font-black">다음 만남을 찾아보세요.</h1>
                <p className="mt-3 text-sm leading-6 text-zinc-600">로그인 없이 공개 이벤트를 둘러보고, 비회원 신청이 가능한 행사는 바로 준비할 수 있어요.</p>
            </div>
            {loading ? <p role="status" className="py-12 text-center">이벤트를 불러오는 중이에요.</p>
                : error ? <div role="alert" className="rounded-2xl bg-white p-6">
                    <p>이벤트를 불러오지 못했어요.</p>
                    <Button type="button" className="mt-3" onClick={() => setRetry(value => value + 1)}>다시 시도</Button>
                </div>
                    : !listing?.items.length ? <p className="rounded-2xl bg-white p-8 text-center">아직 공개된 이벤트가 없어요.</p>
                        : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {listing.items.map(event => <li key={event.eventCode} className="flex flex-col rounded-3xl border border-zinc-200 bg-white p-5">
                                <p className="text-xs font-bold text-blue-700">{stateLabels[event.registrationState]}</p>
                                <h2 className="mb-3 mt-2 text-xl font-black">
                                    <a href={`/?view=public_event&code=${encodeURIComponent(event.eventCode)}`}
                                        onClick={e => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button === 0) { e.preventDefault(); onOpenEvent(event.eventCode); } }}
                                        className="underline-offset-4 hover:underline">{event.title}</a>
                                </h2>
                                <p className="text-xs font-bold text-zinc-500">{event.hostName || 'BoardBuddy'}</p>
                                <div className="mb-4 mt-4 space-y-2 text-sm text-zinc-600">
                                    <p className="flex gap-2"><CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0" />{formatEventDateTime(event.startsAt)}</p>
                                    <p className="flex gap-2"><MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />{event.locationName || '장소 안내 예정'}</p>
                                    <p className="flex gap-2"><Users aria-hidden="true" className="h-4 w-4 shrink-0" />{event.joinedCount}명 참여 · {event.capacityLimited ? `정원 ${event.capacity}명` : '정원 제한 없음'}</p>
                                </div>
                                {event.registrationState === 'UPCOMING' && event.applicationStartsAt &&
                                    <p className="mb-3 text-xs leading-5">신청 시작 {formatEventDateTime(event.applicationStartsAt)}</p>}
                                <p className="mt-auto text-xs font-bold">{event.allowNonMemberApplications ? '휴대전화 인증으로 비회원 신청 가능' : '로그인 후 신청'}</p>
                            </li>)}
                        </ul>}
            <nav aria-label="이벤트 페이지" className="mt-6 flex items-center justify-center gap-3">
                <Button type="button" variant="outline" disabled={loading || page === 0} onClick={() => setPage(value => value - 1)}>이전</Button>
                <span className="text-sm">{page + 1} 페이지</span>
                <Button type="button" variant="outline" disabled={loading || error || !listing?.hasNext} onClick={() => setPage(value => value + 1)}>다음</Button>
            </nav>
        </div>
    </div>;
}
