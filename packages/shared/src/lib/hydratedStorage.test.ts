import { describe, expect, it } from 'vitest';
import { hydrateStorage, type AsyncKeyValueBackend } from './hydratedStorage';

class MemoryBackend implements AsyncKeyValueBackend {
    readonly data = new Map<string, string>();
    readonly log: string[] = [];
    async getItemAsync(key: string) { return this.data.get(key) ?? null; }
    async setItemAsync(key: string, value: string) {
        await new Promise(resolve => setTimeout(resolve, value.length % 3));
        this.log.push(`set ${key}`);
        this.data.set(key, value);
    }
    async deleteItemAsync(key: string) { this.log.push(`delete ${key}`); this.data.delete(key); }
}

describe('hydrated secure storage', () => {
    it('reads synchronously, persists in order and restores after a restart', async () => {
        const backend = new MemoryBackend();
        const first = await hydrateStorage(backend);
        first.setItem('accessToken', 'token-a');
        first.setItem('refreshToken', 'refresh-a');
        first.setItem('dev crew/override', 'x');
        first.removeItem('dev crew/override');
        first.setItem('accessToken', 'token-b');
        expect(first.getItem('accessToken')).toBe('token-b');
        await first.flush();

        expect(backend.log.filter(line => line.includes('override'))).toEqual(['set bb.dev_crew_override', 'delete bb.dev_crew_override']);
        const restarted = await hydrateStorage(backend);
        expect(restarted.getItem('accessToken')).toBe('token-b');
        expect(restarted.getItem('refreshToken')).toBe('refresh-a');
        expect(restarted.getItem('dev crew/override')).toBeNull();
    });

    it('starts empty when the backend fails and reports the error', async () => {
        const errors: unknown[] = [];
        const storage = await hydrateStorage({
            getItemAsync: async () => { throw new Error('keychain locked'); },
            setItemAsync: async () => { throw new Error('keychain locked'); },
            deleteItemAsync: async () => {},
        }, error => errors.push(error));
        expect(storage.getItem('accessToken')).toBeNull();
        storage.setItem('accessToken', 'token');
        expect(storage.getItem('accessToken')).toBe('token');
        await storage.flush();
        expect(errors.length).toBeGreaterThanOrEqual(2);
    });
});
