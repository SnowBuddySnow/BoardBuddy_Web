import { beforeEach, expect, it, vi } from 'vitest';
import { returnToSignIn } from './returnToSignIn';

const calls = vi.hoisted(() => [] as string[]);
const stacked = vi.hoisted(() => ({ value: false }));
vi.mock('expo-router', () => ({
    router: {
        canDismiss: () => stacked.value,
        dismissAll: () => { calls.push('dismissAll'); },
        replace: (href: string) => { calls.push(href); },
    },
}));

beforeEach(() => { calls.length = 0; });

it('drops the previous member\'s screens before opening sign-in', () => {
    stacked.value = true;
    returnToSignIn();
    expect(calls).toEqual(['dismissAll', '/sign-in']);
});

it('only opens sign-in when nothing is stacked', () => {
    stacked.value = false;
    returnToSignIn();
    expect(calls).toEqual(['/sign-in']);
});
