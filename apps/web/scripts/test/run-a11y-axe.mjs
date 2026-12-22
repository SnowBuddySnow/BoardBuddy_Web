// WCAG 2.2 AA automated scan (axe-core) of the main member and manager screens.
// Runs the localhost-only synthetic preview (scripts/dev/onboarding-preview.mjs): no staging, no real accounts.
// axe finds roughly a third of WCAG issues; it does not replace keyboard and screen-reader checks.
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const port = 5191;
const origin = `http://127.0.0.1:${port}`;
const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const outDir = `${root}/output/a11y`;

// mode: the preview's synthetic account state; views: screens reachable in that state.
const scenarios = [
    { mode: 'reset', signedIn: false, views: ['/'] },
    { mode: 'unaffiliated', views: ['/?view=home', '/?view=search_crew'] },
    { mode: 'season', views: ['/?view=home', '/?view=season_calendar', '/?view=my_reservations', '/?view=notifications', '/?view=my_page', '/?view=parties', '/?view=event_detail&eventId=9101'] },
    {
        mode: 'season-manager', manager: true,
        views: ['/?view=season_calendar', '/?view=season_house_matrix', '/?view=season_house_settings', '/?view=crew_detail', '/?view=crew_member', '/?view=operations_center', '/?view=dashboard_groups'],
    },
    { mode: 'operator', manager: true, views: ['/?view=dashboard_event_detail&eventId=9101', '/?view=dashboard_parties'] },
];
const viewports = [
    { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true },
    { name: 'desktop', width: 1440, height: 900 },
];

let server;
const results = [];
try {
    server = spawn(process.execPath, ['scripts/dev/onboarding-preview.mjs'], {
        cwd: root,
        stdio: process.env.A11Y_DEBUG ? 'inherit' : 'ignore',
        env: { ...process.env, BOARDBUDDY_PREVIEW_PORT: String(port), BOARDBUDDY_VITE_CACHE_DIR: 'node_modules/.vite-a11y-test' },
    });
    let ready = false;
    for (let i = 0; i < 300 && !ready; i++) {
        if (server.exitCode != null) throw Error('Preview server exited');
        try { ready = (await fetch(origin)).ok; } catch { /* not up yet */ }
        if (!ready) await new Promise((resolve) => setTimeout(resolve, 100));
    }
    if (!ready) throw Error('Preview server not ready');

    const browser = await chromium.launch({ headless: true });
    try {
        for (const viewport of viewports) {
            for (const scenario of scenarios) {
                await fetch(`${origin}/__preview/${scenario.mode}`, { method: 'POST' });
                const context = await browser.newContext({
                    viewport: { width: viewport.width, height: viewport.height },
                    isMobile: viewport.isMobile ?? false,
                    hasTouch: viewport.hasTouch ?? false,
                    serviceWorkers: 'block',
                    timezoneId: 'Asia/Seoul',
                    locale: 'ko-KR',
                    reducedMotion: 'reduce',
                });
                await context.addInitScript(({ signedIn, manager }) => {
                    if (sessionStorage.getItem('__a11y_init')) return;
                    sessionStorage.setItem('__a11y_init', '1');
                    localStorage.clear();
                    if (signedIn === false) return;
                    localStorage.setItem('autoLogin', 'true'); localStorage.setItem('accessToken', 'synthetic-active');
                    localStorage.setItem('accountId', '99101');
                    localStorage.setItem('dev_operating_mode', 'BOTH');
                    localStorage.setItem('phone_sharing_consent_preference', 'always');
                    if (manager) localStorage.setItem('boardbuddy_captain_onboarding_v1:99101', 'completed');
                }, { signedIn: scenario.signedIn, manager: scenario.manager });
                const page = await context.newPage();
                page.on('dialog', (dialog) => dialog.dismiss());
                for (const view of scenario.views) {
                    await page.goto(`${origin}${view}`, { waitUntil: 'networkidle' });
                    // Scan settled content, not the loading skeleton.
                    await page.waitForFunction(() => !document.querySelector('.bb-loader, .bb-skeleton, [role="status"][aria-label*="불러오"]'), null, { timeout: 15_000 }).catch(() => undefined);
                    await page.waitForTimeout(300);
                    const scan = await new AxeBuilder({ page })
                        .withTags(tags)
                        // The preview-only banner and the dev simulation panel are not part of the product.
                        .exclude('#preview-banner')
                        .exclude('[data-dev-panel]')
                        // Brand wordmark: logotypes have no contrast requirement (WCAG 1.4.3 exception).
                        .exclude('[data-a11y-logotype]')
                        .analyze();
                    results.push({
                        viewport: viewport.name, mode: scenario.mode, view, url: page.url(),
                        violations: scan.violations.map((violation) => ({
                            id: violation.id, impact: violation.impact, help: violation.help, helpUrl: violation.helpUrl,
                            tags: violation.tags.filter((tag) => tag.startsWith('wcag')),
                            nodes: violation.nodes.map((node) => ({ target: node.target.join(' '), summary: node.failureSummary, html: node.html.slice(0, 200) })),
                        })),
                        passes: scan.passes.length, incomplete: scan.incomplete.length,
                    });
                }
                await context.close();
            }
        }
    } finally {
        await browser.close();
    }
} finally {
    server?.kill('SIGTERM');
}

mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/axe-report.json`, JSON.stringify({ standard: 'WCAG 2.2 AA (axe-core automated rules)', tags, results }, null, 2));
const failing = results.filter((result) => result.violations.length);
for (const result of results) {
    const mark = result.violations.length ? 'FAIL' : 'PASS';
    console.log(`${mark} ${result.viewport} ${result.mode} ${result.view} (${result.passes} rules passed)`);
    for (const violation of result.violations) {
        console.log(`  - [${violation.impact}] ${violation.id}: ${violation.help} (${violation.nodes.length})`);
        for (const node of violation.nodes.slice(0, 5)) console.log(`      ${node.target}`);
    }
}
console.log(`\n${results.length - failing.length}/${results.length} screens pass WCAG 2.2 AA axe rules. Report: output/a11y/axe-report.json`);
if (failing.length) process.exit(1);
