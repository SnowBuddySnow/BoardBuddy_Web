import { describe, expect, it } from 'vitest';
import { isAllowedNativeRedirect, isValidCodeChallenge, nativeRedirectWithCode } from './nativeHandoff';

describe('native sign-in handoff helpers', () => {
    it('only hands codes to the app scheme of each environment', () => {
        expect(isAllowedNativeRedirect('boardbuddy://auth')).toBe(true);
        expect(isAllowedNativeRedirect('boardbuddy-staging://auth')).toBe(true);
        for (const bad of ['https://evil.example/auth', 'boardbuddy://auth/../x', 'boardbuddy://other', 'javascript:alert(1)', 'evilboardbuddy://auth', null, undefined]) {
            expect(isAllowedNativeRedirect(bad)).toBe(false);
        }
    });

    it('accepts only S256 challenges and encodes the code', () => {
        expect(isValidCodeChallenge('a'.repeat(43))).toBe(true);
        expect(isValidCodeChallenge('a'.repeat(42))).toBe(false);
        expect(isValidCodeChallenge('a'.repeat(42) + '=')).toBe(false);
        expect(nativeRedirectWithCode('boardbuddy://auth', 'a+b/c')).toBe('boardbuddy://auth?code=a%2Bb%2Fc');
    });
});
