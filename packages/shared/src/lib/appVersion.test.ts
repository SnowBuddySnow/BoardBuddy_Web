import { describe, expect, it } from 'vitest';
import { compareAppVersions, updateRequirement } from './appVersion';

describe('app version policy', () => {
    it('compares numerically with missing segments as zero', () => {
        expect(compareAppVersions('1.10', '1.9')).toBe(1);
        expect(compareAppVersions('2', '2.0.0')).toBe(0);
        expect(compareAppVersions('1.2.3', '1.3')).toBe(-1);
    });

    it('requires an update below the minimum and recommends one below the latest', () => {
        const policy = { minimumVersion: '1.2.0', latestVersion: '1.4.0' };
        expect(updateRequirement('1.1.9', policy)).toBe('required');
        expect(updateRequirement('1.3.0', policy)).toBe('recommended');
        expect(updateRequirement('1.4', policy)).toBe('none');
    });

    it('never forces an update from unreadable versions', () => {
        expect(updateRequirement(null, { minimumVersion: '9.0.0', latestVersion: null })).toBe('none');
        expect(updateRequirement('1.0.0-beta', { minimumVersion: '9.0.0', latestVersion: null })).toBe('none');
        expect(updateRequirement('1.0.0', { minimumVersion: 'v2', latestVersion: 'latest' })).toBe('none');
    });
});
