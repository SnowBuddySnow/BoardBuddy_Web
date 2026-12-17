import { Bus, ExternalLink, Mountain, QrCode } from 'lucide-react';

export default function ResortShortcuts() {
  return <nav aria-label="휘닉스파크 바로가기" className="mt-2 grid grid-cols-2 gap-2">
    <a href="https://www.phoenixhnr.co.kr/static/pyeongchang/snowpark/slope-lift" target="_blank" rel="noopener noreferrer"
      aria-label="휘닉스파크 슬로프 현황 (새 탭)" className="flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-3 text-sm font-bold text-brand-navy">
      <Mountain aria-hidden="true" className="h-4 w-4 shrink-0" /><span>슬로프 현황</span><ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
    </a>
    <a href="https://skibus.purplebus.co.kr/Pp/" target="_blank" rel="noopener noreferrer"
      aria-label="휘닉스파크 버스 예약 (새 탭)" className="flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-3 text-sm font-bold text-brand-navy">
      <Bus aria-hidden="true" className="h-4 w-4 shrink-0" /><span>버스 예약</span><ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
    </a>
    <a href="https://phoenixhnr.co.kr/m/page/mypage/history/snowpark" target="_blank" rel="noopener noreferrer"
      aria-label="휘닉스파크 모바일 시즌권 · 휘닉스파크 로그인 필요 (새 탭)"
      className="col-span-2 flex min-h-12 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-3 text-brand-navy">
      <QrCode aria-hidden="true" className="h-5 w-5 shrink-0" />
      <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
        <span className="text-sm font-bold">모바일 시즌권</span>
        <span className="text-xs text-zinc-600">휘닉스파크 로그인 필요</span>
      </span>
      <ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
    </a>
  </nav>;
}
