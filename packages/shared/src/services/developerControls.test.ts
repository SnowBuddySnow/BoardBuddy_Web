import { beforeEach, describe, expect, it, vi } from 'vitest';
const client = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('../lib/axios', () => ({ default: client }));
import { changeOperatorFlag, getDeveloperControls, getFlagAuditLogs, getOperatorFlags } from './developerControls';

describe('developer controls transport', () => {
    beforeEach(() => vi.resetAllMocks());
    it('reads raw operator envelopes without applying the legacy data wrapper', async () => {
        const controls = { environment: 'ci', settings: {} }; client.get.mockResolvedValueOnce({ data: controls });
        expect(await getDeveloperControls()).toBe(controls); expect(client.get).toHaveBeenLastCalledWith('/operator/developer-controls');
        client.get.mockResolvedValueOnce({ data: { flags: [{ key: 'sms-verification' }] } });
        expect(await getOperatorFlags()).toEqual([{ key: 'sms-verification' }]);
    });
    it('sends the expected value and trimmed reason and encodes path segments', async () => {
        client.put.mockResolvedValue({ data: { changed: true, enabled: false } });
        expect(await changeOperatorFlag('a/b', false, true, '  장애 조사  ')).toEqual({ changed: true, enabled: false });
        expect(client.put).toHaveBeenCalledWith('/operator/feature-flags/a%2Fb', { enabled: false, expectedEnabled: true, reason: '장애 조사' });
        client.get.mockResolvedValue({ data: { auditLogs: [] } }); expect(await getFlagAuditLogs('a/b')).toEqual([]);
        expect(client.get).toHaveBeenCalledWith('/operator/feature-flags/a%2Fb/audit-logs', { params: { limit: 200 } });
    });
});
