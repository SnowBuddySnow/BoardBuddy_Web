import { mkdirSync, writeFileSync } from 'node:fs';

export function associations({ APP_LINKS_ID: id, APP_LINKS_TEAM_ID: team, APP_LINKS_SHA256: digest }) {
    if (!id && !team && !digest) return {};
    if (!/^[a-zA-Z][\w]*(?:\.[a-zA-Z][\w]*)+$/.test(id ?? '') || (!team && !digest)) {
        throw new Error('Set the exact signed APP_LINKS_ID and at least one platform identity');
    }
    const files = {};
    if (team) {
        if (!/^[A-Z0-9]{10}$/.test(team)) throw new Error('Invalid APP_LINKS_TEAM_ID');
        files['apple-app-site-association'] = { applinks: { apps: [], details: [
            { appID: team + '.' + id, paths: ['/app/*'] },
        ] } };
    }
    if (digest) {
        if (!/^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/i.test(digest)) throw new Error('Invalid APP_LINKS_SHA256');
        files['assetlinks.json'] = [{ relation: ['delegate_permission/common.handle_all_urls'],
            target: { namespace: 'android_app', package_name: id, sha256_cert_fingerprints: [digest.toUpperCase()] } }];
    }
    return files;
}

export function publishLinks(env) {
    for (const [name, file] of Object.entries(associations(env))) {
        mkdirSync('dist/.well-known', { recursive: true });
        writeFileSync('dist/.well-known/' + name, JSON.stringify(file));
    }
}
