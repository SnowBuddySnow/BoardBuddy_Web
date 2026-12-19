import { useState } from 'react';

/**
 * Asks before a Web sign-in goes to the BoardBuddy app. Any app can open this site with a request
 * to hand over the session, so the member says yes here instead of it happening on its own.
 */
export default function NativeHandoffConfirm({ name, onConfirm, onCancel, onSignInAgain }: {
    name: string;
    /** Resolves the app URL once the session went to the app (this browser is then signed out), or null. */
    onConfirm: () => Promise<string | null>;
    onCancel: () => void;
    onSignInAgain: () => void;
}) {
    const [busy, setBusy] = useState(false);
    const [appUrl, setAppUrl] = useState<string | null>(null);
    const confirm = async () => {
        if (busy) return;
        setBusy(true);
        try {
            const url = await onConfirm();
            if (url) setAppUrl(url);
        } finally {
            setBusy(false);
        }
    };
    // The app may not open (the member dismissed the prompt, or the browser blocked a redirect that no
    // longer follows a tap) and the tab stays: the session is spent. A link opens the app with a tap.
    if (appUrl) {
        return (
            <div className="flex h-dvh w-full items-center justify-center bg-brand-cream px-6">
                <main role="status" className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
                    <h1 className="text-xl font-black text-zinc-900">앱으로 이동했어요</h1>
                    <p className="mt-3 text-sm leading-6 text-zinc-500">이 창은 닫아도 돼요. 앱이 열리지 않았다면 아래 버튼을 눌러 주세요.</p>
                    <a href={appUrl}
                        className="mt-6 block rounded-xl border-0 bg-[#162660] px-5 py-3 text-sm font-bold text-white no-underline">
                        앱 열기
                    </a>
                    <p className="mt-3 text-xs leading-5 text-zinc-400">2분이 지나면 앱에서 다시 로그인해 주세요.</p>
                    <button type="button" onClick={onSignInAgain}
                        className="mt-6 rounded-xl border border-zinc-200 bg-white px-5 py-3 text-sm font-bold text-zinc-700 cursor-pointer">
                        웹에서 로그인
                    </button>
                </main>
            </div>
        );
    }
    return (
        <div className="flex h-dvh w-full items-center justify-center bg-brand-cream px-6">
            <main role="dialog" aria-modal="true" aria-labelledby="native-handoff-title" className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-8 text-center shadow-sm">
                <h1 id="native-handoff-title" className="text-xl font-black text-zinc-900">
                    {name ? `${name} 계정으로 BoardBuddy 앱에 로그인할까요?` : 'BoardBuddy 앱에 로그인할까요?'}
                </h1>
                <p className="mt-3 text-sm leading-6 text-zinc-500">
                    BoardBuddy 앱에서 로그인을 요청했어요. 직접 요청한 게 아니라면 취소해 주세요. 앱으로 로그인하면 이 브라우저에서는 로그아웃돼요.
                </p>
                <div className="mt-6 flex flex-col gap-2">
                    <button type="button" onClick={() => void confirm()} disabled={busy}
                        className="rounded-xl border-0 bg-[#162660] px-5 py-3 text-sm font-bold text-white cursor-pointer disabled:opacity-60">
                        {busy ? '앱으로 이동하는 중…' : '앱으로 로그인'}
                    </button>
                    <button type="button" onClick={onCancel} disabled={busy}
                        className="rounded-xl border border-zinc-200 bg-white px-5 py-3 text-sm font-bold text-zinc-700 cursor-pointer disabled:opacity-60">
                        취소
                    </button>
                </div>
            </main>
        </div>
    );
}
