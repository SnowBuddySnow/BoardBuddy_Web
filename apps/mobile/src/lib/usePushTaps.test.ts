import { beforeEach, describe, expect, it, vi } from 'vitest';
import { launchDestination } from './usePushTaps';

const state = vi.hoisted(() => ({ response: null as unknown, token: null as string | null }));
vi.mock('expo-notifications', () => ({
    DEFAULT_ACTION_IDENTIFIER: 'default',
    getLastNotificationResponse: () => state.response,
}));
vi.mock('expo-router', () => ({ router: { navigate: vi.fn() } }));
vi.mock('@boardbuddy/shared/lib/session', () => ({ getAccessToken: () => state.token }));

const tap = (data: unknown, actionIdentifier = 'default') => ({
    actionIdentifier, notification: { request: { identifier: 'n1', content: { data } } },
});

describe('launch from a push tap', () => {
    beforeEach(() => { state.response = null; state.token = 'member'; });

    it('sends a signed-in member straight to the inbox', () => {
        state.response = tap({ route: 'notifications' });
        expect(launchDestination()).toBe('/notifications');
    });
    it('leaves an ordinary launch, a dismissal, unknown data and signed-out visitors alone', () => {
        expect(launchDestination()).toBeNull();
        state.response = tap({ route: 'notifications' }, 'dismiss');
        expect(launchDestination()).toBeNull();
        state.response = tap({ route: 'auth' });
        expect(launchDestination()).toBeNull();
        state.response = tap({ route: 'notifications' });
        state.token = null;
        expect(launchDestination()).toBeNull();
    });
});
