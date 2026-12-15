import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import {
    LEGAL_EFFECTIVE_DATE,
    PRIVACY_POLICY,
    TERMS_OF_SERVICE,
} from '../content/legalDocuments';
import { APP_VERSION, COPYRIGHT_TEXT } from '../version';

export type LegalDocumentKey = 'privacy' | 'terms';

interface LegalDocumentPageProps {
    documentKey: LegalDocumentKey;
    onSelectDocument: (key: LegalDocumentKey) => void;
    onBack: () => void;
}

const DOCUMENTS = {
    privacy: {
        ...PRIVACY_POLICY,
        shortLabel: '개인정보처리방침',
        Icon: ShieldCheck,
    },
    terms: {
        ...TERMS_OF_SERVICE,
        shortLabel: '이용약관',
        Icon: FileText,
    },
} as const;

export default function LegalDocumentPage({
    documentKey,
    onSelectDocument,
    onBack,
}: LegalDocumentPageProps) {
    const active = DOCUMENTS[documentKey];

    return (
        <div className="h-full overflow-y-auto bg-[#FAF8F3] text-zinc-900">
            <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/95 backdrop-blur">
                <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
                    <button
                        type="button"
                        onClick={onBack}
                        aria-label="보드버디로 돌아가기"
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-zinc-200 bg-white text-[#162660] hover:bg-zinc-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#162660]"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-zinc-500">BoardBuddy</p>
                        <h1 className="truncate text-base font-extrabold text-[#162660] sm:text-lg">
                            {active.title}
                        </h1>
                    </div>
                </div>
            </header>

            <main data-page-main className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
                <nav
                    aria-label="약관 및 개인정보처리방침 문서 전환"
                    className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-zinc-200 bg-white p-1.5"
                >
                    {(['privacy', 'terms'] as const).map((key) => {
                        const { shortLabel, Icon } = DOCUMENTS[key];
                        const selected = key === documentKey;
                        return (
                            <button
                                key={key}
                                type="button"
                                aria-current={selected ? 'page' : undefined}
                                onClick={() => onSelectDocument(key)}
                                className={`flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#162660] ${
                                    selected
                                        ? 'bg-[#162660] text-white'
                                        : 'text-zinc-600 hover:bg-zinc-50'
                                }`}
                            >
                                <Icon className="h-4 w-4 shrink-0" />
                                <span>{shortLabel}</span>
                            </button>
                        );
                    })}
                </nav>

                <article className="rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-8">
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-4">
                        <h2 className="text-lg font-extrabold text-[#162660] sm:text-xl">
                            {active.title}
                        </h2>
                        <span className="rounded-full bg-[#FAF8F3] px-3 py-1 text-xs font-semibold text-zinc-600">
                            시행일: {LEGAL_EFFECTIVE_DATE}
                        </span>
                    </div>
                    <div className="whitespace-pre-wrap break-words text-sm leading-7 text-zinc-700">
                        {active.content}
                    </div>
                </article>

                <footer className="mt-6 pb-4 text-center text-xs leading-5 text-zinc-500">
                    <p>{APP_VERSION}</p>
                    <p>{COPYRIGHT_TEXT}</p>
                </footer>
            </main>
        </div>
    );
}
