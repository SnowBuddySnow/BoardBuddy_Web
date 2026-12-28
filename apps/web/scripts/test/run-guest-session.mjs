import { chromium, webkit } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { installOnboardingBoundary } from './onboarding-browser-boundary.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const origin = 'http://127.0.0.1:5195';
const assert = (value, message) => { if (!value) throw new Error(message); };
const results = [];
let server;
try {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5195', '--strictPort'], {
    cwd: root, stdio: 'ignore', env: { ...process.env, VITE_API_BASE_URL: `${origin}/__scenario_api`, VITE_EVENTS_ENABLED: 'true', VITE_KAKAO_JAVASCRIPT_KEY: '', BOARDBUDDY_VITE_CACHE_DIR: 'node_modules/.vite-guest-session-test' },
  });
  let ready = false;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode != null) throw new Error('Guest fixture server exited');
    try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* Wait for the isolated preview. */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert(ready, 'Guest fixture server not ready');
  mkdirSync(`${root}/output/playwright`, { recursive: true });
  for (const [engine, launcher, widths] of [['chromium', chromium, [320, 390, 1440]], ['webkit', webkit, [390]]]) {
    const browser = await launcher.launch({ headless: true });
    try {
      for (const width of widths) {
        const context = await browser.newContext({ viewport: { width, height: 844 }, timezoneId: 'Asia/Seoul' });
        // Keep every page hermetic. The guest page has no onboarding boundary, so without this it loaded the
        // real Kakao SDK, a blocking <script> in index.html; a slow CDN then held `load` past goto's timeout.
        await context.route(url => url.origin !== origin, route => route.abort('blockedbyclient'));
        await context.addInitScript(() => {
          // A different, unaccepted crew invitation must never be submitted by a guest flow.
          sessionStorage.setItem('bb.crew-invitation.v1', JSON.stringify({ token: 'c'.repeat(43), receivedAt: Date.parse('2026-12-12T03:00:00Z') }));
        });
        const guest = await context.newPage();
        await guest.clock.install({ time: new Date('2026-12-12T03:00:00Z') });
        const traffic = [], receipts = [], unknown = [];
        await guest.route('**/__scenario_api/**', async route => {
          const request = route.request(), path = new URL(request.url()).pathname.slice('/__scenario_api'.length);
          const body = request.method() === 'POST' ? request.postDataJSON() : null;
          traffic.push({ path, body, authorization: request.headers().authorization });
          const respond = data => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify({ code: 200, message: 'fixture', data }) });
          if (path === '/schools' && request.method() === 'GET') return respond([]);
          if (path === '/feature-flags') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ flags: { 'season-guest-self-booking': true } }) });
          if (path === '/public/guest-invitations/preview') return respond({ targetType: 'SEASON', crewName: '비회원 게스트 크루', perNightFeeKrw: 15000, expiresAt: '2027-03-31T23:59:00' });
          if (path === '/public/season-guests/phone') return respond({ challengeId: 'guest-otp', retryAfterSeconds: 0, expiresInSeconds: 300 });
          if (path === '/public/season-guests/phone/confirm') assert(body.privacyVersion === 2 && body.privacyConsent && body.thirdPartyConsent, 'Guest consents were not sent separately');
          if (path === '/public/season-guests/phone/confirm') return respond({ bookingToken: 'p'.repeat(43), name: '게스트', expiresAt: '2026-12-12T12:30:00' });
          if (path === '/public/season-guests/availability') return respond(Array.from({ length: 31 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, bookable: true })));
          if (path === '/public/season-guests/reservations/lookup') return respond(receipts);
          if (path === '/public/season-guests/admission') return respond({ status: 'ADMITTED', sequence: 1, position: null, expiresAt: Date.now() + 600000, pollAfterMs: 30000, ticket: 'v1.guest.ticket', opensAt: null });
          if (path === '/public/season-guests/reservations') {
            assert(body.bookingToken === 'p'.repeat(43), 'Guest booking lost its own proof');
            assert(body.stayPolicyVersion === 1, 'Stay consent was lost');
            const items = body.dates.map((date, i) => ({ date, reservationId: i + 1, reservationCode: `RE-GUEST-${i + 1}`, status: 'CONFIRMED', success: true, attempts: 1 }));
            receipts.push(...items); return respond(items);
          }
          unknown.push(path); return route.fulfill({ status: 418, contentType: 'application/json', body: JSON.stringify({ message: 'Unexpected account or membership request' }) });
        });
        await guest.goto(`${origin}/?view=guest_access#guestInvite=${'t'.repeat(43)}`);
        await guest.getByRole('heading', { name: '예약할 게스트 본인 인증', exact: true }).waitFor();
        assert(await guest.evaluate(() => JSON.parse(sessionStorage.getItem('bb.crew-invitation.v1')).receivedAt <= Date.now()), 'Stale crew invitation fixture was not valid');
        await guest.getByRole('textbox', { name: '이름', exact: true }).fill('게스트');
        await guest.getByRole('textbox', { name: '휴대전화번호', exact: true }).fill('01012345678');
        await guest.getByRole('checkbox', { name: /개인정보 수집·이용에 동의/ }).check();
        await guest.getByRole('checkbox', { name: /개인정보를 제공하는 데 동의/ }).check();
        await guest.getByRole('button', { name: '인증번호 받기', exact: true }).click();
        await guest.getByRole('textbox', { name: '인증번호', exact: true }).fill('123456');
        await guest.getByRole('button', { name: '본인 인증하고 날짜 선택', exact: true }).click();
        await guest.getByRole('heading', { name: '게스트님의 숙박일 선택', exact: true }).waitFor();
        const date = guest.getByRole('button', { name: '2026년 12월 14일', exact: true });
        await date.click(); await guest.getByRole('checkbox').check();

        // A signed-in tab must retain the normal logout redirect, while the public guest stays mounted.
        await guest.evaluate(() => { localStorage.setItem('autoLogin', 'true'); localStorage.setItem('accessToken', 'synthetic-member'); localStorage.setItem('refreshToken', 'synthetic-refresh'); localStorage.setItem('accountId', '99101'); });
        const member = await context.newPage();
        const memberState = await installOnboardingBoundary(member, { origin, installClock: false });
        memberState.approved = true; memberState.newUser = false; memberState.role = 'CREW_MEMBER';
        const userLoaded = member.waitForResponse(response => response.url().includes('/__scenario_api/users/me'));
        await member.goto(`${origin}/?view=home`); await userLoaded;
        const privacy = await context.newPage();
        await installOnboardingBoundary(privacy, { origin, installClock: false });
        await privacy.goto(`${origin}/privacy`);
        const policyTitle = privacy.getByText('보드버디 개인정보처리방침', { exact: true }).first();
        await policyTitle.waitFor();
        // Screens a visitor uses without the account keep what was typed; an invitation follows the new account.
        const lookup = await context.newPage();
        await installOnboardingBoundary(lookup, { origin, installClock: false });
        await lookup.goto(`${origin}/?view=non_member_lookup`);
        const lookupField = lookup.getByRole('textbox').first();
        await lookupField.fill('EA-TYPED');
        const typed = await lookupField.inputValue();
        const invite = await context.newPage();
        await installOnboardingBoundary(invite, { origin, installClock: false });
        await invite.goto(`${origin}/?view=crew_invite#crewInvite=${'d'.repeat(43)}`);
        await invite.getByText('BoardBuddy · 크루 초대', { exact: true }).waitFor();
        const inviteReloaded = invite.waitForEvent('load');
        const peer = await context.newPage();
        await peer.route('**/__storage_peer', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Storage peer</title>' }));
        await peer.goto(`${origin}/__storage_peer`);
        const switched = member.waitForRequest(request => request.url().endsWith('/__scenario_api/users/me')
          && request.headers().authorization === 'Bearer synthetic-other');
        await peer.evaluate(() => {
          localStorage.setItem('accountId', '99102');
          localStorage.setItem('accessToken', 'synthetic-other');
        });
        await switched;
        await inviteReloaded;
        await invite.getByText('BoardBuddy · 크루 초대', { exact: true }).waitFor();
        assert(new URL(invite.url()).searchParams.get('view') === 'crew_invite', 'Account switch closed the crew invitation');
        assert(new URL(lookup.url()).searchParams.get('view') === 'non_member_lookup' && typed && await lookupField.inputValue() === typed,
          'Account switch reset the non-member lookup form');
        await peer.evaluate(() => { localStorage.removeItem('accessToken'); localStorage.removeItem('refreshToken'); });
        // Removing two keys starts the redirect twice, and WebKit reports the first as canceled, which fails waitForURL.
        await member.waitForFunction(() => new URLSearchParams(location.search).get('view') === 'login');
        await privacy.evaluate(() => window.dispatchEvent(new Event('boardbuddy:session-expired')));
        assert(await policyTitle.isVisible(), 'Account logout interrupted the public privacy policy');
        assert(new URL(guest.url()).searchParams.get('view') === 'guest_reservation', 'Account logout redirected the verified anonymous guest to onboarding');
        await guest.evaluate(() => window.dispatchEvent(new Event('boardbuddy:session-expired')));
        assert(await date.getAttribute('aria-pressed') === 'true', 'Account expiry lost the selected guest date');
        assert(await guest.getByRole('checkbox').isChecked(), 'Account expiry lost guest stay consent');
        await guest.getByRole('button', { name: '1박 예약 신청', exact: true }).click();
        await guest.getByText('예약번호 RE-GUEST-1', { exact: true }).waitFor();
        assert(receipts.length === 1, 'Guest booking did not complete once');
        assert(!traffic.some(item => item.path.startsWith('/public/') && item.authorization), 'Guest public API sent an account credential');
        assert(!unknown.length, `Guest called account/membership APIs: ${JSON.stringify(unknown)}`);
        assert(!memberState.traffic.some(item => /crew-invitations\/accept|\/applications$/.test(item.path) && item.method !== 'GET'), 'An old crew invitation was accepted automatically');
        assert(!await guest.evaluate(() => Object.values(localStorage).some(value => value.includes('p'.repeat(43)))), 'Guest proof persisted in account storage');
        assert(!guest.url().includes('guestInvite') && !guest.url().includes('p'.repeat(43)), 'Guest credential remained in the URL');
        const overflow = await guest.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
        assert(!overflow, 'Guest booking overflows the viewport');
        await guest.screenshot({ path: `${root}/output/playwright/guest-session-${engine}-${width}.png`, fullPage: true });
        results.push({ engine, width, anonymousBooking: true, guestStatePreserved: true, memberLoggedOut: true, noMembershipWrite: true, overflow: false });
        await context.close();
      }
      // A tab-only sign-in survives reloads and history, but a duplicated tab must not spend its tokens too.
      const tabs = await browser.newContext({ timezoneId: 'Asia/Seoul' });
      await tabs.route(url => url.origin !== origin || url.pathname.startsWith('/__scenario_api'), route => route.abort('blockedbyclient'));
      const original = await tabs.newPage();
      const originalState = await installOnboardingBoundary(original, { origin, installClock: false });
      originalState.approved = true; originalState.newUser = false; originalState.role = 'CREW_MEMBER';
      await original.goto(`${origin}/privacy`);
      await original.evaluate(() => {
        for (const [key, value] of Object.entries({ 'boardbuddy.tab-session': '1', accessToken: 'synthetic-tab', refreshToken: 'synthetic-tab-refresh', accountId: '99101' })) sessionStorage.setItem(key, value);
      });
      // The address alone proves nothing until the app has started, so wait for what each screen shows.
      const signedInRequest = () => original.waitForResponse(response => response.url().endsWith('/__scenario_api/users/me')
        && response.request().headers().authorization === 'Bearer synthetic-tab');
      const refreshToken = page => page.evaluate(() => sessionStorage.getItem('refreshToken'));
      const signedIn = async (step, act) => {
        await Promise.all([signedInRequest(), act()]);
        assert(new URL(original.url()).searchParams.get('view') === 'home', `${engine}: tab-only sign-in was lost after ${step}`);
        assert(await refreshToken(original) === 'synthetic-tab-refresh', `${engine}: tab-only token was lost after ${step}`);
      };
      await signedIn('navigation', () => original.goto(`${origin}/?view=home`));
      for (let reload = 0; reload < 5; reload++) await signedIn('a reload', () => original.reload());
      await original.goto(`${origin}/privacy`);
      await signedIn('going back', () => original.goBack());
      // Like the browser's duplicate command, a window opened by the page starts with a copy of sessionStorage.
      const duplicated = tabs.waitForEvent('page');
      await original.evaluate(url => { window.open(url); }, `${origin}/?view=home`);
      const copy = await duplicated;
      await copy.waitForFunction(() => new URLSearchParams(location.search).get('view') === 'login', null, { timeout: 10_000 })
        .catch(() => { throw new Error(`${engine}: a duplicated tab reused the sign-in`); });
      assert(await refreshToken(copy) === null, `${engine}: a duplicated tab kept the refresh token`);
      await signedIn('a reload beside the copy', () => original.reload());
      results.push({ engine, duplicatedTabSignedOut: true, originalTabKept: true });
      await tabs.close();
    } finally { await browser.close(); }
  }
  writeFileSync(`${root}/output/playwright/guest-session-results.json`, JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results));
} finally { server?.kill('SIGTERM'); }
