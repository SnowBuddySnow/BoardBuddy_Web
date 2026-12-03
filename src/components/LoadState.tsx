import { AlertCircle, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/utils';
import { Skeleton } from './Skeleton';

/**
 * A failed load. Keep it visually distinct from an empty result so "the request failed" is never
 * read as "there is nothing here", and always offer a way to try again.
 */
export function ErrorState({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
    return (
        <div role="alert" className={cn('flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-6 text-center', className)}>
            <AlertCircle aria-hidden="true" className="h-6 w-6 text-red-700" />
            <p className="text-sm font-semibold text-red-800">{message}</p>
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 text-sm font-bold text-red-800 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
                >
                    <RotateCw aria-hidden="true" className="h-4 w-4" />
                    다시 시도
                </button>
            )}
        </div>
    );
}

/** A successful load with no items: say what is missing and, when there is one, the next step. */
export function EmptyState({ title, description, action, className }: { title: string; description?: string; action?: ReactNode; className?: string }) {
    return (
        <div className={cn('flex flex-col items-center gap-1.5 px-4 py-10 text-center', className)}>
            <p className="text-sm font-bold text-zinc-700">{title}</p>
            {description && <p className="text-xs leading-5 text-zinc-600">{description}</p>}
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}

/**
 * Content-shaped loading placeholder for lists and detail screens: cards that pulse in the footprint
 * of the real content instead of a centered spinner, so the layout doesn't jump when data arrives.
 * Like Skeleton it stays invisible for the first 400ms; the label is always announced.
 */
export function LoadingState({ label, cards = 3, className }: { label: string; cards?: number; className?: string }) {
    return (
        <div role="status" aria-label={label} className={cn('bb-loader mx-auto w-full max-w-3xl space-y-3', className)}>
            <span className="sr-only">{label}</span>
            {Array.from({ length: cards }, (_, index) => (
                <div key={index} aria-hidden="true" className="rounded-2xl border border-zinc-200 bg-white p-4">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="mt-3 h-3 w-full" />
                    <Skeleton className="mt-2 h-3 w-2/3" />
                </div>
            ))}
        </div>
    );
}
