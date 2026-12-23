// External links can select a screen, never supply an operation, credential or redirect.
const destinations = ['/home', '/stays', '/book', '/notifications', '/me'] as const;
export function systemPath(raw: string, webOrigin: string, scheme: string): string {
    if (!raw || raw === '/') return '/';
    if (raw.startsWith(scheme + '://auth?') || raw === scheme + '://auth') return '/auth';
    const path = raw.startsWith(webOrigin + '/app/') ? raw.slice(webOrigin.length + 4)
        : raw.startsWith(scheme + '://') ? '/' + raw.slice(scheme.length + 3)
        : raw.startsWith('/app/') ? raw.slice(4) : raw;
    return destinations.find(route => route === path) ?? '/';
}

export function pushDestination(data: unknown, signedIn: boolean) {
    if (!signedIn || !data || typeof data !== 'object' || !('route' in data)) return null;
    return data.route === 'notifications' && Object.keys(data).length === 1 ? '/notifications' : null;
}
