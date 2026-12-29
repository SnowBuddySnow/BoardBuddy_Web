import { beforeEach, expect, it, vi } from 'vitest';
import { signOut, signOutDeletedAccount } from './signOut';

const calls = vi.hoisted(() => [] as string[]);
const record = vi.hoisted(() => (name: string, result?: unknown) => () => { calls.push(name); return result; });
vi.mock('./push', () => ({
    unregisterPush: record('unregister', Promise.resolve()),
    stopPushRegistration: record('stop'),
    finishPushSignOut: record('finish'),
}));
vi.mock('./unread', () => ({ resetUnreadCount: record('reset') }));
vi.mock('@boardbuddy/shared/services/authSession', () => ({
    signOutSession: record('session', Promise.resolve(true)),
    forgetSession: record('forget', Promise.resolve(true)),
}));

beforeEach(() => { calls.length = 0; });

it('unlinks push while the session is still valid', async () => {
    await expect(signOut()).resolves.toBe(true);
    expect(calls).toEqual(['unregister', 'session', 'finish', 'reset']);
});

it('sends no request with the token of a deleted account', async () => {
    await expect(signOutDeletedAccount()).resolves.toBe(true);
    expect(calls).toEqual(['stop', 'forget', 'finish', 'reset']);
});
