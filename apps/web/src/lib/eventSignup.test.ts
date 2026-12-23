// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { rememberEvent, consumeEvent } from './eventSignup';

afterEach(() => { sessionStorage.clear(); vi.useRealTimers(); });

it('resumes the selected event only once after authentication', () => {
    rememberEvent(15);
    expect(consumeEvent()).toBe(15);
    expect(consumeEvent()).toBeNull();
});

it('ignores expired and invalid event IDs', () => {
    vi.useFakeTimers();
    rememberEvent(15);
    vi.advanceTimersByTime(31 * 60_000);
    expect(consumeEvent()).toBeNull();
    rememberEvent(-1);
    expect(consumeEvent()).toBeNull();
});
