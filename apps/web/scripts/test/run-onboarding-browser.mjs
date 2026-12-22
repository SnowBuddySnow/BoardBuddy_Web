import { chromium, webkit } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { installOnboardingBoundary } from './onboarding-browser-boundary.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const port = process.env.BOARDBUDDY_ONBOARDING_TEST_PORT || '5188';
const origin = `http://127.0.0.1:${port}`;
let server; let browser;
const completed = [];
const assert = (condition, message) => { if (!condition) throw new Error(message); };
try {
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', port, '--strictPort'], {
        cwd: root, stdio: 'ignore', env: { ...process.env, BOARDBUDDY_VITE_CACHE_DIR: 'node_modules/.vite-onboarding-test', VITE_API_BASE_URL: `${origin}/__scenario_api`, VITE_EVENTS_ENABLED: 'true', VITE_OPERATING_MODE_OVERRIDE: 'OFF_SEASON', VITE_KAKAO_JAVASCRIPT_KEY: '' },
    });
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
        if (server.exitCode != null) throw new Error('Isolated Vite server exited; the selected port must be free.');
        try { if ((await fetch(origin)).ok) { ready = true; break; } } catch { /* server startup */ }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (!ready) throw new Error('Onboarding scenario server did not become ready.');
    browser = await chromium.launch({ headless: true, ...(process.env.CI ? {} : { channel: 'chrome' }) });
    mkdirSync(`${root}/output/playwright`, { recursive: true });
    const safari = await webkit.launch({ headless: true });
    try {
        for (const [name, engine] of [['chromium', browser], ['webkit', safari]]) {
            const context = await engine.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
            const page = await context.newPage(); const state = await installOnboardingBoundary(page, { origin }); state.newUser = false;
            await page.goto(`${origin}/?view=login`);
            const before = await page.evaluate(() => history.length);
            await page.getByRole('button', { name: '카카오 로그인', exact: true }).click();
            await page.waitForURL('**/?view=home');
            assert(await page.evaluate(() => history.length) === before, `${name}: successful login retained the auth entry`);
            const continuation = page.getByRole('button', { name: '가입·크루 진행 상태 이어보기', exact: true });
            const continuationBox = await continuation.boundingBox();
            assert(continuationBox && continuationBox.x >= 16 && continuationBox.height <= 60, 'Home continuation action lost its compact inset layout');
            await continuation.click();
            await page.waitForURL('**/?view=onboarding');
            await page.goBack(); await page.waitForURL('**/?view=home');
            assert(await page.getByRole('button', { name: '카카오 로그인', exact: true }).count() === 0, `${name}: back restored login`);
            await page.goForward(); await page.waitForURL('**/?view=onboarding');
            // Simulate a login URL left in a pre-fix history entry, then reload it.
            await page.evaluate(() => history.replaceState(null, '', '/?view=login'));
            await page.reload(); await page.waitForURL('**/?view=home');
            assert(await page.evaluate(() => sessionStorage.getItem('accessToken') === 'synthetic-active'
                && sessionStorage.getItem('refreshToken') === 'synthetic-refresh'
                && !localStorage.getItem('accessToken') && !localStorage.getItem('refreshToken')), `${name}: login without remember-me was persisted`);
            const fresh = await context.newPage();
            await installOnboardingBoundary(fresh, { origin });
            await fresh.goto(`${origin}/?view=account_info`);
            await fresh.waitForURL('**/?view=login');
            await fresh.close();
            await page.evaluate(() => sessionStorage.clear());
            await page.reload(); await page.waitForURL('**/?view=login');
            assert(state.errors.length === 0 && state.unknown.length === 0, `${name}: browser navigation boundary failed ${JSON.stringify(state.unknown)}`);
            completed.push(`${name}-mobile-login-back-forward-reload-logout`); await context.close();
        }
    } finally { await safari.close(); }
    for (const width of [320, 768, 1024, 1440]) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
        await context.addInitScript(() => { localStorage.setItem('autoLogin', 'true'); localStorage.setItem('accessToken', 'synthetic-active'); localStorage.setItem('accountId', '99101'); });
        const page = await context.newPage(); const state = await installOnboardingBoundary(page, { origin }); state.newUser = false;
        await page.goto(`${origin}/?view=home`);
        const continuation = page.getByRole('button', { name: '가입·크루 진행 상태 이어보기', exact: true });
        await continuation.waitFor();
        const home = page.locator('main').filter({ has: continuation }).last();
        const homeBox = await home.boundingBox(); const continueBox = await continuation.boundingBox();
        assert(homeBox && continueBox && continueBox.x - homeBox.x >= 16 && homeBox.x + homeBox.width - continueBox.x - continueBox.width >= 16, `Home continuation has no side margins at ${width}`);
        assert(homeBox.width >= Math.min(1100, (width >= 1024 ? width - 256 : width) - 8), `Home is constrained to a phone frame at ${width}`);
        const join = page.getByRole('button', { name: '크루 가입하기 크루를 찾아 가입 신청하세요.', exact: true });
        const create = page.getByRole('button', { name: '크루 만들기 새 크루를 등록하고 운영을 시작하세요.', exact: true });
        if (width >= 768) {
            const a = await join.boundingBox(); const b = await create.boundingBox();
            assert(a && b && Math.abs(a.y - b.y) < 2 && b.x >= a.x + a.width, `Entry cards kept their mobile stacking at ${width}`);
        }
        await page.screenshot({ path: `${root}/output/playwright/home-entry-${width}.png` });
        await join.click(); await page.waitForURL('**/?view=search_crew');
        const search = page.getByRole('textbox', { name: '크루 검색', exact: true });
        const searchBox = await search.boundingBox();
        const iconBox = await page.locator('label').filter({ has: search }).locator('svg').boundingBox();
        assert(searchBox && iconBox && searchBox.x >= iconBox.x + iconBox.width + 8, `Crew search icon overlaps input text at ${width}`);
        await search.fill('한국');
        await page.goBack(); await page.waitForURL('**/?view=home');
        await page.goForward(); await page.waitForURL('**/?view=search_crew');
        await page.getByRole('button', { name: '뒤로 가기', exact: true }).click();
        await page.waitForURL('**/?view=home');
        await create.click(); await page.waitForURL('**/?view=crew_create');
        const creationForm = page.locator('form'); const formBox = await creationForm.boundingBox();
        if (width >= 1024) {
            const explanation = page.getByRole('heading', { name: '이미 등록된 크루가 있나요?' });
            const explanationBox = await explanation.boundingBox();
            assert(formBox && explanationBox && formBox.x > explanationBox.x, `Crew creation did not use its desktop columns at ${width}`);
        }
        await page.screenshot({ path: `${root}/output/playwright/crew-create-entry-${width}.png` });
        await page.getByRole('button', { name: '기존 크루 먼저 찾기', exact: true }).click();
        await page.waitForURL('**/?view=search_crew');
        await page.getByRole('button', { name: '뒤로 가기', exact: true }).click();
        await page.waitForURL('**/?view=crew_create');
        await page.locator('header').filter({ has: page.getByRole('heading', { name: '크루 만들기', exact: true }) }).getByRole('button').click();
        await page.waitForURL('**/?view=home');
        await continuation.click(); await page.waitForURL('**/?view=onboarding');
        await page.getByRole('button', { name: '내 크루 찾기', exact: true }).click();
        await page.getByRole('button', { name: '뒤로 가기', exact: true }).click();
        await page.waitForURL('**/?view=onboarding');
        assert(!state.writes.length && !state.unknown.length && !state.errors.length, `Entry navigation wrote data or crossed the HTTP fixture at ${width}`);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Entry flow overflows at ${width}`);
        completed.push(`entry-spacing-search-back-and-desktop-${width}`); await context.close();
    }
    for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 768, height: 600 }, { width: 1440, height: 720 }, { width: 960, height: 420 }]) {
        const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
        const page = await context.newPage();
        const state = await installOnboardingBoundary(page, { origin });
        await page.goto(`${origin}/?view=login`);
        await page.getByRole('heading', { name: '반가워요, 함께 시작할까요?' }).waitFor();
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Entry screen overflows horizontally');
        const footer = page.locator('footer'); await footer.scrollIntoViewIfNeeded();
        const box = await footer.boundingBox();
        assert(box && box.y >= 0 && box.y + box.height <= viewport.height + 1, 'Entry footer is clipped instead of scrollable');
        await page.getByRole('button', { name: '카카오 로그인', exact: true }).scrollIntoViewIfNeeded();
        if ([390, 1440].includes(viewport.width)) await page.screenshot({ path: `${root}/output/playwright/entry-${viewport.width}.png` });
        assert(!state.errors.length && !state.unknown.length, 'Entry screen fixture failed');
        completed.push(`entry-scroll-and-layout-${viewport.width}x${viewport.height}`); await context.close();
    }
    {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        const page = await context.newPage(); const state = await installOnboardingBoundary(page, { origin });
        state.signupPrefill = { gender:'FEMALE', name: '가상 실명', phoneNumber: '+82 10-0000-0000' };
        await page.goto(`${origin}/?view=login`);
        await page.getByRole('button', { name: '카카오 로그인', exact: true }).click();
        const name = page.getByRole('textbox', { name: '실명 *', exact: true });
        await name.waitFor();
        assert(await name.inputValue() === '가상 실명', 'Provider account name was not carried through login');
        assert(await name.evaluate(el => el.readOnly), 'Provider name confirmation was not shown');
        assert(await page.getByRole('radio',{name:'여자',exact:true}).isChecked(),'Provider gender was not prefilled');
        await page.getByRole('button', { name: '내 이름이 아니에요 · 수정하기', exact: true }).click();
        await name.fill('수정한 실명');
        await page.getByRole('combobox', { name: '학교 *', exact: true }).fill('제2캠퍼스');
        await page.getByRole('option').click();
        const domain = page.getByRole('combobox', { name: '학교 이메일 도메인', exact: true });
        assert(await domain.inputValue() === 'campus.ac.kr', 'School domain was not automatically selected');
        await page.getByRole('textbox', { name: '학교 이메일 아이디', exact: true }).fill('member');
        await domain.selectOption('students.mail.campus.ac.kr');
        await page.getByRole('textbox', { name: /^학번/ }).fill('20260001');
        await page.getByRole('radio', { name: '여자', exact: true }).check();
        assert(await page.getByRole('textbox', { name: '휴대전화번호 *', exact: true }).inputValue() === '010-0000-0000', 'Provider phone prefill was lost');
        assert(await page.getByRole('button', { name: '전화번호 인증', exact: true }).isVisible(), 'Provider phone bypassed verification');
        assert(!state.traffic.some(item => item.path.endsWith('/profile') || item.path === '/accounts/phone-verifications'), 'Provider hint triggered a write or SMS');
        await page.getByRole('button',{name:'학교 이메일 인증',exact:true}).click();
        await page.getByRole('textbox',{name:'이메일 인증번호',exact:true}).fill('123456');
        await page.getByRole('button',{name:'이메일 확인',exact:true}).click();
        await page.getByText('학교 이메일 인증 완료',{exact:true}).waitFor();
        assert(state.unknown.length === 0 && state.errors.length === 0, 'Provider hint browser boundary failed');
        completed.push('kakao-login-hints-confirm-correct-and-require-sms');
        await context.close();
    }
    for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
        const context = await browser.newContext({ viewport, hasTouch: viewport.width < 1024, isMobile: viewport.width < 1024, serviceWorkers: 'block' });
        await context.addInitScript(() => { localStorage.setItem('autoLogin', 'true'); localStorage.setItem('tempAccessToken', 'synthetic-only'); localStorage.setItem('accountId', '99101'); });
        const page = await context.newPage();
        const boundary = await installOnboardingBoundary(page, { origin });
        const { unknown, errors } = boundary;
        if (viewport.width === 390) {
            await page.goto(`${origin}/?view=crew_invite&eventId=9101#crewInvite=${boundary.token}`);
            await page.getByRole('heading', { name: '함께할 크루가 기다리고 있어요.' }).waitFor();
            assert(!(await page.url()).includes(boundary.token), 'Invitation proof remained in the address');
            await page.reload();
            await page.screenshot({ path: `${root}/output/playwright/member-invitation-preview.png` });
            await page.getByRole('button', { name: '회원가입 이어서 하기', exact: true }).click();
        } else await page.goto(`${origin}/?view=user_info`);
        await page.getByRole('textbox', { name: '실명 *', exact: true }).fill('가상 회원');
        const school = page.getByRole('combobox', { name: '학교 *', exact: true });
        await school.fill('제2캠퍼스');
        assert((await page.getByRole('option').allTextContents()).every(text => text.trim() === '한국대학교'), 'School result exposed aliases or internal codes');
        await school.press('ArrowDown'); await school.press('Enter');
        assert(await school.inputValue() === '한국대학교', 'Keyboard school selection failed');
        if (viewport.width === 390) {
            await school.fill('제2캠퍼스'); await page.getByRole('option').tap();
            assert(await school.inputValue() === '한국대학교', 'Touch school selection failed');
        }
        assert(await page.getByRole('combobox', { name: '학교 이메일 도메인', exact: true }).inputValue() === 'campus.ac.kr', 'School domain was not selected');
        await page.getByRole('textbox', { name: /^학번/ }).fill('20260001');
        await page.getByRole('radio', { name: '여자', exact: true }).check();
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Signup overflows at ${viewport.width}`);
        if ([390, 1440].includes(viewport.width)) await page.screenshot({ path: `${root}/output/playwright/signup-${viewport.width}.png` });
        await page.getByRole('textbox', { name: '휴대전화번호 *', exact: true }).fill('01000000000');
        const phoneInputBox = await page.getByRole('textbox', { name: '휴대전화번호 *', exact: true }).boundingBox();
        const phoneButton = page.getByRole('button', { name: '전화번호 인증', exact: true });
        const phoneButtonBox = await phoneButton.boundingBox();
        assert(phoneInputBox && phoneButtonBox && Math.abs(phoneInputBox.y-phoneButtonBox.y)<2 && phoneButtonBox.x >= phoneInputBox.x + phoneInputBox.width-1, 'Phone verification button moved below the number field');
        await phoneButton.click();
        try { await page.getByRole('textbox', { name: '인증번호', exact: true }).waitFor({ timeout: 5000 }); }
        catch (error) { await page.screenshot({ path: `${root}/output/playwright/signup-phone-failure.png` }); console.error({ viewport, body: await page.locator('body').innerText(), traffic: boundary.traffic, errors }); throw error; }
        await page.getByRole('textbox', { name: '인증번호', exact: true }).fill('123456');
        await page.getByRole('button', { name: '인증번호 확인', exact: true }).click();
        await page.getByText('본인 확인 완료', { exact: true }).waitFor();
        await page.getByRole('button', { name: '동의 단계로', exact: true }).click();
        const finish = page.getByRole('button', { name: '전체 동의 후 가입 완료', exact: true });
        assert(!await finish.isEnabled(), 'Consent was preselected');
        const read = page.getByRole('button', { name: '보드버디 서비스 이용약관 자세히 보기', exact: true });
        if (viewport.width === 390) await page.setViewportSize({ width: 390, height: 480 });
        await read.click();
        const dialog = page.getByRole('dialog');
        await dialog.waitFor();
        const box = await dialog.boundingBox();
        assert(box && box.x >= 0 && box.y >= 0 && box.width <= viewport.width && box.height <= (page.viewportSize()?.height || viewport.height), 'Terms dialog clips viewport');
        if (viewport.width === 390) { const action = await dialog.getByRole('button', { name: '이 약관에 동의', exact: true }).boundingBox(); assert(action && action.y >= 0 && action.y + action.height <= 480, 'Terms action is unreachable in a compact mobile viewport'); }
        const content = dialog.getByRole('region', { name: '약관 본문' });
        await content.focus(); await content.press('End');
        if ([390, 1440].includes(viewport.width)) await page.screenshot({ path: `${root}/output/playwright/signup-terms-${viewport.width}.png` });
        await dialog.getByRole('button', { name: '닫기', exact: true }).click();
        assert(!await page.getByRole('checkbox', { name: /보드버디 서비스 이용약관/ }).isChecked(), 'Reading changed consent');
        assert(await read.evaluate(el => el === document.activeElement), 'Terms focus was not restored');
        if (viewport.width === 390) {
            await page.setViewportSize(viewport);
            const agreement = page.getByRole('checkbox', { name: /보드버디 서비스 이용약관/ });
            await agreement.tap(); assert(await agreement.isChecked(), 'Touch consent did not toggle');
            await agreement.tap(); assert(!await agreement.isChecked(), 'Touch consent could not be withdrawn');
        }
        await read.click(); await dialog.getByRole('button', { name: '이 약관에 동의', exact: true }).click();
        assert(!await finish.isEnabled(), 'One required agreement enabled signup');
        await page.getByRole('checkbox', { name: '필수 약관 모두 동의', exact: true }).check();
        assert(await page.getByRole('radio', { name: '제공할 때마다 확인', exact: true }).isChecked(), 'Required consent changed optional sharing');
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Terms overflows at ${viewport.width}`);
        await finish.click();
        await page.waitForFunction(() => localStorage.getItem('accessToken') === 'synthetic-active');
        assert(boundary.profileBody?.schoolId === 2, 'Duplicate school name lost the selected ID');
        if (viewport.width === 390) {
            await page.getByRole('button', { name: '이 크루에 가입 신청', exact: true }).click();
            await page.getByRole('heading', { name: '가입 신청을 보냈어요.' }).waitFor();
            assert(!boundary.traffic.some(item => /payment-info|chat-access|\/members$/.test(item.path)), 'Pending invitation attempted private data');
            await page.screenshot({ path: `${root}/output/playwright/member-approval-pending.png` });
            boundary.approved = true;
            await page.getByRole('button', { name: '승인 상태 새로고침', exact: true }).click();
            await page.getByRole('button', { name: '크루로 계속하기', exact: true }).click();
            await page.waitForFunction(() => new URL(location.href).searchParams.get('view') === 'event_detail');
            assert(new URL(page.url()).searchParams.get('eventId') === '9101', 'Original event destination was lost');
            assert(!boundary.credentialInUrl && !boundary.publicAuth, 'Invitation leaked into an HTTP URL or public credentials');
            completed.push('new-member-invitation-signup-pending-approval-return');
        }
        if (viewport.width === 320) {
            await page.getByRole('button', { name: '다음에 하기', exact: true }).click();
            await page.waitForURL('**/?view=home');
            await page.getByRole('button', { name: '크루 가입하기 크루를 찾아 가입 신청하세요.', exact: true }).click();
            await page.getByRole('button', { name: '다음에 하기', exact: true }).click();
            await page.waitForURL('**/?view=home'); await page.reload();
            assert(!boundary.applied && !boundary.approved, 'Skipping crew setup created membership or an application');
            await page.getByRole('button', { name: '가입·크루 진행 상태 이어보기', exact: true }).click();
            await page.getByRole('button', { name: '내 크루 찾기', exact: true }).click();
            await page.getByRole('heading', { name: '내 동아리를 찾아볼까요?' }).waitFor();
            await page.getByPlaceholder('크루명, 학교명 또는 크루 코드 검색').fill('가상');
            await page.getByRole('button', { name: '가입', exact: true }).click();
            await page.getByRole('button', { name: '가입 신청', exact: true }).click();
            await page.getByText('운영진 승인 대기', { exact: true }).waitFor();
            await page.screenshot({ path: `${root}/output/playwright/member-no-invitation-pending.png` });
            await page.reload();
            await page.getByText('운영진 승인 대기', { exact: true }).waitFor();
            boundary.approved = true;
            await page.getByRole('button', { name: '가입 상태 새로고침', exact: true }).click();
            await page.getByRole('heading', { name: '크루 연결 완료', exact: true }).waitFor();
            assert(!boundary.traffic.some(item => item.path === '/crew-invitations/accept'), 'Normal signup required an invitation');
            completed.push('no-invitation-signup-search-pending-reload-approved');
        }
        assert(errors.length === 0, `Browser errors: ${JSON.stringify(errors)}`);
        assert(unknown.length === 0, `Unexpected synthetic API calls: ${JSON.stringify(unknown)}`);
        completed.push(`signup-school-phone-consent-${viewport.width}`);
        await context.close();
    }
    {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
        const page = await context.newPage(); const state = await installOnboardingBoundary(page, { origin }); state.newUser = false;
        await page.goto(`${origin}/?view=crew_invite#crewInvite=${state.token}`);
        await page.getByRole('button', { name: '로그인하고 계속하기', exact: true }).click();
        await page.getByRole('button', { name: '카카오 로그인', exact: true }).click();
        await page.getByRole('button', { name: '이 크루에 가입 신청', exact: true }).click();
        await page.getByRole('heading', { name: '가입 신청을 보냈어요.' }).waitFor();
        assert(!state.traffic.some(item => item.path === '/accounts/phone-verifications'), 'Existing member was sent through signup again');
        state.unavailable = true;
        await page.reload();
        await page.getByRole('heading', { name: '가입 신청을 보냈어요.' }).waitFor();
        assert(!state.credentialInUrl && !state.publicAuth && state.unknown.length === 0 && state.errors.length === 0, 'Existing-member invitation boundary failed');
        state.unavailable = false;
        await page.evaluate(() => { location.hash = 'crewInvite=' + 'c'.repeat(43); });
        await page.getByRole('heading', { name: '함께할 크루가 기다리고 있어요.' }).waitFor();
        assert(!page.url().includes('c'.repeat(43)), 'Replacement invitation proof was not removed');
        completed.push('same-tab-replacement-restarts-invitation-review');
        completed.push('existing-member-login-continuation-and-pending-reload'); await context.close();
    }
    {
        const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
        await context.addInitScript(() => { localStorage.setItem('autoLogin', 'true'); localStorage.setItem('accessToken', 'synthetic-active'); localStorage.setItem('accountId', '99101'); });
        const page = await context.newPage(); const state = await installOnboardingBoundary(page, { origin });
        state.requests = [{ id: 17, name: '가상 크루', approvalStatus: 'PENDING', status: 'INACTIVE' }];
        await page.goto(`${origin}/?view=onboarding`);
        await page.getByText('2. 관리자 검토 중', { exact: true }).waitFor();
        assert(await page.getByRole('button', { name: '새 초대 링크 만들기' }).count() === 0, 'Pending president received invitation tools');
        await page.screenshot({ path: `${root}/output/playwright/captain-approval-pending.png` });
        state.approved = true; state.role = 'CREW_CAPTAIN';
        await page.getByRole('button', { name: '승인 상태 새로고침', exact: true }).click();
        await page.getByRole('button', { name: '새 초대 링크 만들기', exact: true }).click();
        const qr = page.getByRole('img', { name: '크루 가입 초대 QR', exact: true }); await qr.waitFor();
        assert(await qr.evaluate(image => image.complete && image.naturalWidth > 0), 'Invitation QR did not render');
        const url = await page.getByRole('textbox', { name: '새 초대 링크', exact: true }).inputValue();
        assert(new URL(url).hash.includes('crewInvite=') && !new URL(url).search.includes('b'.repeat(43)), 'Issued invitation proof entered a query string');
        await page.screenshot({ path: `${root}/output/playwright/captain-member-invitation.png` });
        await page.getByRole('button', { name: '링크 회수', exact: true }).click();
        await qr.waitFor({ state: 'detached' });
        await page.getByRole('button', { name: '첫 행사 준비하기', exact: true }).click();
        await page.waitForFunction(() => new URL(location.href).searchParams.get('view') === 'dashboard_groups');
        assert(state.unknown.length === 0 && state.errors.length === 0, `Captain boundary failed: ${JSON.stringify(state.unknown)}`);
        completed.push('president-approval-invitation-qr-revoke-first-event'); await context.close();
    }
    for (const width of [390, 1440]) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
        await context.addInitScript(() => { localStorage.setItem('autoLogin', 'true'); localStorage.setItem('accessToken', 'synthetic-active'); localStorage.setItem('accountId', '99101'); });
        const page = await context.newPage(); const state = await installOnboardingBoundary(page, { origin }); state.newUser = false;
        await page.goto(`${origin}/?view=onboarding`);
        await page.getByRole('button', { name: '새 크루 만들기', exact: true }).click();
        await page.getByRole('textbox', { name: '크루 이름', exact: true }).fill('새 크루');
        await page.getByRole('button', { name: '크루 만들기', exact: true }).click();
        await page.getByRole('heading', { name: '크루 연결 완료', exact: true }).waitFor();
        assert(state.requests.length === 1 && state.requests[0].status === 'ACTIVE' && state.requests[0].approvalStatus === 'APPROVED', 'Creation did not activate the crew');
        assert(!state.traffic.some(item => item.path.endsWith('/approval')), 'New crew required a developer review');
        await page.getByRole('button', { name: '새 초대 링크 만들기', exact: true }).click();
        await page.getByRole('img', { name: '크루 가입 초대 QR', exact: true }).waitFor();
        await page.screenshot({ path: `${root}/output/playwright/crew-created-captain-${width}.png` });
        await page.getByRole('button', { name: '첫 행사 준비하기', exact: true }).click();
        await page.waitForURL('**/?view=dashboard_groups');
        assert(state.errors.length === 0 && state.unknown.length === 0, `Immediate captain boundary failed: ${JSON.stringify(state.unknown)}`);
        completed.push(`immediate-crew-creation-captain-invitation-first-event-${width}`);
        await context.close();
    }
    const report = { result: 'PASS', completed, boundary: 'Local browser with synthetic HTTP; not staging acceptance or real legal consent.' };
    writeFileSync(`${root}/output/playwright/onboarding-browser.json`, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
} finally { if (browser) await browser.close(); if (server && server.exitCode == null) server.kill('SIGTERM'); }
