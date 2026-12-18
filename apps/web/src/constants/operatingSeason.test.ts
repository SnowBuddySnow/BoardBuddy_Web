// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getOperatingFeatures, getOperatingMode } from './operatingSeason';
describe('season reservations reopened', () => {
    afterEach(() => localStorage.clear());
    it('offers reservations and events during October through March', () => {
        for (const month of [0, 2, 9, 11]) expect(getOperatingMode(new Date(2026, month, 15))).toBe('BOTH');
        for (const month of [3, 4, 6]) expect(getOperatingMode(new Date(2026, month, 15))).toBe('OFF_SEASON');
    });
    it.each(['SEASON', 'BOTH', 'OFF_SEASON'] as const)('honors explicit %s mode', mode => {
        localStorage.setItem('dev_operating_mode', mode);
        expect(getOperatingMode()).toBe(mode);
        expect(getOperatingFeatures(mode).season).toBe(mode !== 'OFF_SEASON');
        expect(getOperatingFeatures(mode).offSeason).toBe(mode !== 'SEASON');
    });
});
describe('events release flag', () => {
    afterEach(() => { vi.unstubAllEnvs(); localStorage.clear(); });
    it.each(['SEASON', 'BOTH', 'OFF_SEASON'] as const)('hides events in %s mode until VITE_EVENTS_ENABLED is true', mode => {
        vi.stubEnv('VITE_EVENTS_ENABLED', '');
        expect(getOperatingFeatures(mode).offSeason).toBe(false);
        expect(getOperatingFeatures(mode).season).toBe(mode !== 'OFF_SEASON');
        vi.stubEnv('VITE_EVENTS_ENABLED', 'true');
        expect(getOperatingFeatures(mode).offSeason).toBe(mode !== 'SEASON');
    });
});
