import { describe, expect, it } from 'vitest';
import { documentTitleFor, viewTitles } from './viewTitles';

describe('document titles per screen (WCAG 2.4.2)', () => {
    it('names the screen before the app name', () => {
        expect(documentTitleFor('season_house_matrix')).toBe('시즌방 이용 현황 · BoardBuddy');
        expect(documentTitleFor('operations_center')).toBe('운영 센터 · BoardBuddy');
    });

    it('gives every screen a distinct, non-empty title', () => {
        const titles = Object.values(viewTitles);
        expect(titles.every(title => title.trim().length > 0)).toBe(true);
        expect(new Set(titles).size).toBe(titles.length);
    });
});
