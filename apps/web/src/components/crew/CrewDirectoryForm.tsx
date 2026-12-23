import { useState, type FormEvent } from 'react';
import { registerUnmanagedCrews, type AdminSchool, type CrewDirectoryEntry } from '@boardbuddy/shared/services/crewAdmin';
import { getApiErrorMessage } from '@boardbuddy/shared/lib/apiError';
import { Button } from '../Button';

function parseDirectory(input: string, schools: AdminSchool[]): CrewDirectoryEntry[] {
    const rows = input.split(/\r?\n/).filter(row => row.trim());
    if (!rows.length || rows.length > 100) throw new Error('한 번에 1~100개 크루를 등록할 수 있어요.');
    return rows.map((row, index) => {
        const [name, schoolName, ...rest] = row.split(/\t|,/).map(value => value.trim());
        if (!name || name.length > 50 || rest.length) throw new Error(`${index + 1}행의 크루명이나 입력 형식을 확인해 주세요.`);
        const school = schools.find(item => item.name === schoolName);
        if (schoolName && !school) throw new Error(`${index + 1}행의 학교를 찾지 못했어요. 학교 카탈로그의 이름을 입력해 주세요.`);
        return { name, schoolId: school?.id ?? null };
    });
}

export default function CrewDirectoryForm({ schools, onRegistered }: { schools: AdminSchool[]; onRegistered: () => void }) {
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (busy) return;
        setNotice('');
        setError('');
        let entries: CrewDirectoryEntry[];
        try {
            entries = parseDirectory(input, schools);
        } catch (failure) {
            setError((failure as Error).message);
            return;
        }
        setBusy(true);
        try {
            const added = await registerUnmanagedCrews(entries);
            setNotice(`새로 등록한 크루 ${added.length}개 · 중복으로 건너뛴 크루 ${entries.length - added.length}개`);
            setInput('');
            onRegistered();
        } catch (failure) {
            setError(getApiErrorMessage(failure) || '등록하지 못했어요. 목록을 새로고침한 뒤 다시 시도해 주세요.');
        } finally {
            setBusy(false);
        }
    };

    return (
        <details className="rounded-2xl border border-zinc-200 bg-white p-5">
            <summary className="cursor-pointer font-black text-[#162660]">크루장 없이 크루 사전 등록</summary>
            <form onSubmit={submit} className="mt-4 space-y-3 text-sm">
                <p className="leading-6">등록 즉시 검색과 일반 멤버 가입이 열립니다. 도입 문의를 확인한 후 사용자 권한에서 크루장을 지정하면 정식 운영이 시작됩니다.</p>
                <label className="block font-bold" htmlFor="directory">크루명, 학교명</label>
                <p id="directory-help" className="text-xs leading-5 text-zinc-600">한 줄에 한 크루씩 쉼표나 탭으로 구분해 최대 100개까지 붙여 넣으세요. 학교명을 생략하면 학교 연계 이벤트에는 신청할 수 없습니다. 기존 크루는 변경하지 않습니다.</p>
                <textarea id="directory" required rows={4} value={input} disabled={busy} aria-describedby="directory-help"
                    onChange={event => setInput(event.target.value)} placeholder="예시 크루, 한국대학교"
                    className="block w-full rounded-xl border border-zinc-300 p-3" />
                <Button type="submit" disabled={busy || !input.trim()}>{busy ? '등록 중' : '사전 등록하기'}</Button>
                {error && <p role="alert" className="text-red-700">{error}</p>}
                {notice && <p role="status" className="text-emerald-800">{notice}</p>}
            </form>
        </details>
    );
}
