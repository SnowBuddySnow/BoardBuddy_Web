import { useState } from 'react';
import { ChevronRight, FileText, ShieldCheck } from 'lucide-react';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '../content/legalDocuments';
import { TermsModal } from './TermsModal';

const LEGAL_DOCUMENTS = { service: TERMS_OF_SERVICE, privacy: PRIVACY_POLICY };

const documents = [
    { key: 'service', label: '이용약관', Icon: FileText },
    { key: 'privacy', label: '개인정보처리방침', Icon: ShieldCheck },
] as const;

export default function LegalDocuments({ compact = false }: { compact?: boolean }) {
    const [activeDocument, setActiveDocument] = useState<keyof typeof LEGAL_DOCUMENTS | null>(null);

    return (
        <>
            <nav aria-label="약관 및 개인정보처리방침" className={compact
                ? 'flex flex-wrap items-center justify-center gap-x-3'
                : 'rounded-2xl border border-slate-200 bg-white p-1 sm:p-2'}>
                {documents.map(({ key, label, Icon }) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => setActiveDocument(key)}
                        aria-haspopup="dialog"
                        className={compact
                            ? 'min-h-11 rounded-lg px-1 text-xs font-semibold text-zinc-600 underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-navy'
                            : 'flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-[#162660] hover:bg-slate-50'}
                    >
                        {!compact && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-50"><Icon className="h-4 w-4" /></span>}
                        <span className={compact ? undefined : 'min-w-0 flex-1 break-keep'}>{label}</span>
                        {!compact && <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />}
                    </button>
                ))}
            </nav>
            <TermsModal
                isOpen={activeDocument !== null}
                onClose={() => setActiveDocument(null)}
                title={activeDocument ? LEGAL_DOCUMENTS[activeDocument].title : ''}
                content={activeDocument ? LEGAL_DOCUMENTS[activeDocument].content : ''}
            />
        </>
    );
}
