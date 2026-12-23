import { describe, expect, it } from 'vitest';
import { systemPath, pushDestination } from './destinations';
const origin = 'https://stg.boardbuddy.kr';
const resolve = (raw: string) => systemPath(raw, origin, 'boardbuddy-staging');

describe('external entry', () => {
    it('keeps verified routes and strips credentials from the browser return', () => {
        expect(resolve(origin + '/app/stays')).toBe('/stays');
        expect(resolve('boardbuddy-staging://auth?code=secret')).toBe('/auth');
        expect(resolve('boardbuddy-staging://book')).toBe('/book');
    });
    it.each(['https://stg.boardbuddy.kr.bad/app/book', 'https://www.boardbuddy.kr/app/book',
        '/app/book?next=evil', '/app/../auth', 'boardbuddy://auth?code=x', '//bad', '/account/delete'])(
        'rejects %s', path => expect(resolve(path)).toBe('/'));
    it('accepts only a generic inbox tap for an active member', () => {
        expect(pushDestination({route: 'notifications'}, true)).toBe('/notifications');
        expect(pushDestination({route: 'notifications'}, false)).toBeNull();
        expect(pushDestination({route: 'notifications', url: 'https://example.org'}, true)).toBeNull();
        expect(pushDestination({route: 'auth'}, true)).toBeNull();
    });
});
