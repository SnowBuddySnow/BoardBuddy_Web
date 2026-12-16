/** Numeric `major.minor.patch` comparison. Missing segments count as 0, so `2` equals `2.0.0`. */
export function compareAppVersions(left: string, right: string): number {
    const a = left.split('.').map(Number);
    const b = right.split('.').map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        if (diff !== 0) return Math.sign(diff);
    }
    return 0;
}

const VERSION = /^\d{1,6}(\.\d{1,6}){0,2}$/;

export type UpdateRequirement = 'none' | 'recommended' | 'required';

/**
 * Whether the installed version must or should update. An unreadable installed version never forces
 * an update; a malformed policy value is ignored the same way the server ignores it.
 */
export function updateRequirement(
    installed: string | null | undefined,
    policy: { minimumVersion: string | null; latestVersion: string | null },
): UpdateRequirement {
    if (!installed || !VERSION.test(installed)) return 'none';
    const { minimumVersion, latestVersion } = policy;
    if (minimumVersion && VERSION.test(minimumVersion) && compareAppVersions(installed, minimumVersion) < 0) return 'required';
    if (latestVersion && VERSION.test(latestVersion) && compareAppVersions(installed, latestVersion) < 0) return 'recommended';
    return 'none';
}
