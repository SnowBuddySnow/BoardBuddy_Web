import { useState } from 'react';
import { clearGuestIdentityDraft, saveGuestIdentityDraft, type GuestIdentityDraft } from '../lib/guestIdentityDraft';

export default function GuestIdentityPreparation({ value, onChange }: {
    value: GuestIdentityDraft;
    onChange: (value: GuestIdentityDraft) => void;
}) {
    const [message, setMessage] = useState('');
    return <details className="rounded-2xl border border-zinc-200 bg-white p-4">
        <summary className="min-h-11 cursor-pointer font-bold text-brand-navy">선착순 신청 정보 미리 준비하기</summary>
        <p className="mb-3 text-xs leading-5 text-zinc-600">오픈 전에 입력해 두세요. 저장을 선택하면 이 기기에 7일 동안 보관돼요. 공용 기기에서는 저장하지 마세요. 휴대전화 인증과 행사 동의는 신청할 때 다시 확인해요.</p>
        <div className="space-y-3">
            {([
                ['name', '실명', 'name', 100],
                ['phone', '전화번호', 'tel', 32],
                ['schoolName', '소속 학교', 'organization', 120],
                ['crewName', '소속 크루', 'off', 120],
            ] as const).map(([key, label, autoComplete, maxLength]) =>
                <label key={key} className="block text-sm font-bold">{label}
                    <input type={key === 'phone' ? 'tel' : 'text'} autoComplete={autoComplete} maxLength={maxLength}
                        value={value[key]} onChange={event => onChange({ ...value, [key]: event.target.value })}
                        className="mt-1 block min-h-11 w-full rounded-xl border border-zinc-200 px-3 font-normal" />
                </label>)}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="min-h-11 rounded-xl bg-brand-navy px-3 text-sm font-bold text-white"
                onClick={() => setMessage(saveGuestIdentityDraft(value) ? '이 기기에 7일 동안 저장했어요.' : '이 기기에 저장할 수 없어요. 현재 화면에서는 입력을 유지해요.')}>이 기기에 7일 저장</button>
            <button type="button" className="min-h-11 rounded-xl border px-3 text-sm font-bold"
                onClick={() => { const cleared = clearGuestIdentityDraft(); onChange({ name: '', phone: '', schoolName: '', crewName: '' }); setMessage(cleared ? '저장 정보와 입력 내용을 지웠어요.' : '입력 내용을 지웠지만 기기 저장소에 접근할 수 없어요. 브라우저 설정에서 사이트 데이터를 지워 주세요.'); }}>저장 정보 지우기</button>
        </div>
        <p role="status" className="mt-2 text-xs">{message}</p>
    </details>;
}
