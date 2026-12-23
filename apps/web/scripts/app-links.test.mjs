import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { associations } from './app-links.mjs';

test('omit missing identities and reject incomplete configurations', () => {
    assert.deepEqual(associations({}), {});
    assert.throws(() => associations({ APP_LINKS_TEAM_ID: 'ABCD123456' }));
    assert.throws(() => associations({ APP_LINKS_ID: 'kr.example.app', APP_LINKS_SHA256: 'bad' }));
});
test('bound to the signed app, with a dedicated iOS path', () => {
    const files = associations({ APP_LINKS_TEAM_ID: 'ABCD123456', APP_LINKS_ID: 'kr.example.app.staging',
        APP_LINKS_SHA256: Array(32).fill('AB').join(':') });
    assert.deepEqual(files['apple-app-site-association'].applinks.details,
        [{ appID: 'ABCD123456.kr.example.app.staging', paths: ['/app/*'] }]);
    assert.equal(files['assetlinks.json'][0].target.package_name, 'kr.example.app.staging');
});
test('Vercel header rules hold only key and value pairs, so the deployment accepts them', () => {
    // A rule nested inside another rule's headers is valid JSON but fails Vercel's schema at deploy time.
    const { headers } = JSON.parse(readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'));
    for (const rule of headers) {
        assert.deepEqual(Object.keys(rule).sort(), ['headers', 'source']);
        for (const header of rule.headers) assert.deepEqual(Object.keys(header).sort(), ['key', 'value'], rule.source);
    }
    const valueOf = source => headers.filter(rule => rule.source === source).flatMap(rule => rule.headers);
    assert.deepEqual(valueOf('/.well-known/apple-app-site-association'), [{ key: 'Content-Type', value: 'application/json' }]);
    assert.deepEqual(valueOf('/build-info.json'), [{ key: 'Cache-Control', value: 'no-store' }]);
});
