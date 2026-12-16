import type { ReactNode } from 'react';
import { useFeatureFlagState } from '../hooks/useFeatureFlags';
import { isFlagVisible } from '@boardbuddy/shared/lib/featureFlagStore';
import type { PublicFlagKey } from '@boardbuddy/shared/types/featureFlags.generated';
import PageLoader from './PageLoader';

export default function FeatureFlagGate({ flag, children, onBack }: {
    flag?: PublicFlagKey;
    children: ReactNode;
    onBack: () => void;
}) {
    const { flags, status } = useFeatureFlagState();
    if (flag !== undefined && status === 'loading') return <PageLoader />;
    if (isFlagVisible({ flag }, flags)) return children;
    return <section role="alert" className="m-auto max-w-md p-8 text-center">
        <h1 className="text-xl font-bold">페이지를 찾을 수 없습니다</h1>
        <p className="mt-2 text-zinc-600">요청한 페이지를 사용할 수 없습니다.</p>
        <button type="button" onClick={onBack} className="mt-6 rounded-xl bg-brand-navy px-5 py-3 font-bold text-white">
            홈으로 돌아가기
        </button>
    </section>;
}
