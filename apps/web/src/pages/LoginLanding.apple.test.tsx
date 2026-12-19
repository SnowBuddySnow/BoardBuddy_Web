// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const flags = vi.hoisted(() => ({ value: { 'apple-sign-in': false } as Record<string, boolean> }));
const apple = vi.hoisted(() => ({
    prepareAppleSignIn: vi.fn(),
    signInWithAppleOnWeb: vi.fn(),
    isPreparedFresh: vi.fn(() => true),
}));
vi.mock('../hooks/useFeatureFlags', () => ({ useFeatureFlags: () => flags.value }));
vi.mock('../lib/appleSignIn', () => apple);
import LoginLanding from './LoginLanding';

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
const prepared = { auth: {}, nonce: 'synthetic-nonce', preparedAt: 0 };

beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('alert', vi.fn());
    vi.stubGlobal('Kakao', { init: vi.fn(), isInitialized: () => true, Auth: { login: vi.fn() } });
    apple.prepareAppleSignIn.mockReset().mockResolvedValue(prepared);
    apple.signInWithAppleOnWeb.mockReset();
    apple.isPreparedFresh.mockReset().mockReturnValue(true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
});

afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    sessionStorage.clear();
});

const render = async (callbacks: { onLogin?: () => void; onSignupNeeded?: () => void } = {}) => {
    await act(async () => {
        root.render(<LoginLanding onLogin={callbacks.onLogin ?? vi.fn()} onSignupNeeded={callbacks.onSignupNeeded ?? vi.fn()} onProfileTypeNeeded={vi.fn()} />);
    });
};
const appleButton = () => Array.from(container.querySelectorAll('button')).find(button => button.textContent?.includes('Apple로 로그인'));

it('offers no Apple sign-in and loads nothing from Apple while the flag is off', async () => {
    flags.value = { 'apple-sign-in': false };
    await render();
    expect(appleButton()).toBeUndefined();
    expect(apple.prepareAppleSignIn).not.toHaveBeenCalled();
});

it('stays hidden when the flag is on but the server or site is not set up for Apple', async () => {
    flags.value = { 'apple-sign-in': true };
    apple.prepareAppleSignIn.mockResolvedValue(null);
    await render();
    expect(apple.prepareAppleSignIn).toHaveBeenCalledOnce();
    expect(appleButton()).toBeUndefined();
});

it('signs in with the prepared nonce and prepares a fresh one afterwards', async () => {
    flags.value = { 'apple-sign-in': true };
    apple.signInWithAppleOnWeb.mockResolvedValue('signup-needed');
    const onSignupNeeded = vi.fn();
    await render({ onSignupNeeded });
    await act(async () => appleButton()!.click());
    // The last argument re-checks the invitation before the session is stored.
    expect(apple.signInWithAppleOnWeb).toHaveBeenCalledExactlyOnceWith(prepared, false, expect.any(Function));
    expect(onSignupNeeded).toHaveBeenCalledOnce();
    expect(apple.prepareAppleSignIn).toHaveBeenCalledTimes(2);
});

it('treats a closed Apple popup as a quiet cancellation', async () => {
    flags.value = { 'apple-sign-in': true };
    apple.signInWithAppleOnWeb.mockResolvedValue('cancelled');
    const onLogin = vi.fn();
    await render({ onLogin });
    await act(async () => appleButton()!.click());
    expect(onLogin).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
    expect(appleButton()!.disabled).toBe(false);
});

it('never sends a nonce twice, even if the fresh one has not arrived yet', async () => {
    flags.value = { 'apple-sign-in': true };
    apple.signInWithAppleOnWeb.mockResolvedValue('cancelled');
    await render();
    // The next prepare hangs, so the button still holds the nonce the first attempt used.
    apple.prepareAppleSignIn.mockReturnValue(new Promise(() => {}));
    await act(async () => appleButton()!.click());
    await act(async () => appleButton()!.click());
    expect(apple.signInWithAppleOnWeb).toHaveBeenCalledOnce();
    expect(alert).toHaveBeenCalledWith('Apple 로그인을 준비하고 있어요. 잠시 후 다시 눌러 주세요.');
});

it('offers a retry instead of hiding Apple after a failed prepare', async () => {
    flags.value = { 'apple-sign-in': true };
    apple.prepareAppleSignIn.mockRejectedValueOnce(new Error('offline'));
    await render();
    expect(appleButton()).toBeUndefined();
    const retry = Array.from(container.querySelectorAll('button')).find(button => button.textContent === 'Apple 로그인 다시 불러오기');
    expect(retry).toBeDefined();
    await act(async () => retry!.click());
    expect(apple.prepareAppleSignIn).toHaveBeenCalledTimes(2);
    expect(appleButton()).toBeDefined();
});

it('stores nothing and says so when the invitation changed during Apple sign-in', async () => {
    flags.value = { 'apple-sign-in': true };
    apple.signInWithAppleOnWeb.mockResolvedValue('stale');
    const onLogin = vi.fn();
    await render({ onLogin });
    await act(async () => appleButton()!.click());
    expect(onLogin).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledWith('로그인 중 초대가 변경되었습니다. 현재 초대를 확인한 뒤 다시 로그인해 주세요.');
});
