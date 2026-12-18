// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const http = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@boardbuddy/shared/lib/axios', () => ({ default: http }));
vi.mock('@boardbuddy/shared/lib/session', () => ({ getDevCrewOverride: () => null, hasDevOverride: () => false }));

import { applyToCrew } from './crew';

describe('crew admission HTTP contract', () => {
    beforeEach(() => vi.resetAllMocks());

    it.each(['JOINED', 'PENDING'] as const)('preserves the backend %s outcome', async status => {
        const result = { crewId: 11, status };
        http.post.mockResolvedValue({ data: { data: result } });
        expect(await applyToCrew(11)).toEqual(result);
        expect(http.post).toHaveBeenCalledWith('/crews/11/applications', {});
    });

    it('treats an older backend empty response as pending review', async () => {
        http.post.mockResolvedValue({ data: { data: null } });
        expect(await applyToCrew(11)).toEqual({ crewId: 11, status: 'PENDING' });
    });

    it('propagates a closed crew without inventing an admission', async () => {
        const error = new Error('This crew is not accepting join requests');
        http.post.mockRejectedValue(error);
        await expect(applyToCrew(11)).rejects.toBe(error);
    });
});
