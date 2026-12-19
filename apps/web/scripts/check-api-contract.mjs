import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
// Client calls live in the web app and in the platform-neutral services of @boardbuddy/shared.
const sourceRoots = [path.join(root, 'src'), fileURLToPath(new URL('../../../packages/shared/src', import.meta.url))];
const canonical = value => value.split('?')[0].replace(/\$\{[^}]+\}/g, '{}').replace(/\{[^}]*\}/g, '{}');
const snapshotPath = createRequire(import.meta.url).resolve('@boardbuddy/contracts/backend-routes.json');
const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'));
const routes = new Set(snapshot.routes.map(route => {
    const [method, endpoint] = route.split(' ');
    return `${method} ${canonical(endpoint)}`;
}));
const patterns = [...routes].map(route => new RegExp('^' + route.split('{}')
    .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]+') + '$'));
const files = directory => readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? files(full) : /\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name) ? [full] : [];
});
let checked = 0;
const missing = [];
for (const file of sourceRoots.flatMap(files)) {
    const source = readFileSync(file, 'utf8');
    // Every client bound to the backend (apiClient, publicClient, loginClient, ...), not only apiClient.
    const calls = /\b\w*[cC]lient\.(get|post|put|patch|delete)\s*(?:<[^;\n()]*>)?\s*\(\s*(['"`])([^'"`]+)\2/g;
    for (const match of source.matchAll(calls)) {
        const [, method, , endpoint] = match;
        if (!endpoint.startsWith('/')) continue;
        checked += 1;
        const signature = `${method.toUpperCase()} ${canonical(`/api${endpoint}`)}`;
        if (!routes.has(signature) && !patterns.some(pattern => pattern.test(signature))) {
            missing.push(`${path.relative(root, file)}: ${signature}`);
        }
    }
}
if (!checked) throw new Error('No literal API calls checked; contract scanner must not pass vacuously.');
if (missing.length) throw new Error(`Missing backend routes:\n${missing.join('\n')}`);
console.log(`HTTP contract verified: ${checked} client calls against ${routes.size} backend routes.`);
