// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ getOperatorFlags: vi.fn(), changeOperatorFlag: vi.fn(), getFlagAuditLogs: vi.fn() }));
vi.mock('@boardbuddy/shared/services/developerControls', () => api);
import FeatureFlagSettings from './FeatureFlagSettings';

const active = (enabled = true) => ({ key: 'sms-verification', enabled, source: 'ROW', lastChange: null,
    metadata: { key: 'sms-verification', kind: 'OPS', clientVisible: false, owner: null, ticket: null, removeBy: null } });
const retired = { key: 'old-search', enabled: true, source: 'RETIRED', lastChange: null,
    metadata: { key: 'old-search', final: true, clientVisible: false } };

describe('operator flag changes', () => {
    let root: Root;
    let container: HTMLDivElement;
    beforeEach(() => {
        vi.resetAllMocks(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
        api.getOperatorFlags.mockResolvedValue([active(), retired]);
        api.getFlagAuditLogs.mockResolvedValue([]);
        container = document.createElement('div'); document.body.append(container); root = createRoot(container);
    });
    afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
    const render = async () => { await act(async () => root.render(<FeatureFlagSettings />)); };
    const button = (label: string) => Array.from(container.querySelectorAll('button')).find(b => b.getAttribute('aria-label') === label || b.textContent === label)!;
    const click = async (label: string) => { expect(button(label)).toBeDefined(); await act(async () => button(label).click()); };
    const input = async (selector: string, value: string) => {
        const el = container.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
        const prototype = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
        await act(async () => { Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); });
    };
    const confirm = async () => { await click('sms-verification 끄기'); await input('input', 'sms-verification'); await input('textarea', '장애 조사'); };

    it('never invents OFF values when initial loading fails', async () => {
        api.getOperatorFlags.mockRejectedValue(new Error('offline')); await render();
        expect(container.querySelector('[role="alert"]')?.textContent).toContain('불러오지 못했습니다');
        expect(button('sms-verification 끄기')).toBeUndefined();
        expect(api.changeOperatorFlag).not.toHaveBeenCalled();
    });
    it('requires an exact key and a nonempty reason and submits the displayed CAS value once', async () => {
        await render(); await click('sms-verification 끄기');
        expect(document.activeElement).toBe(container.querySelector('input'));
        await input('input', 'SMS-verification'); await input('textarea', '장애 조사');
        expect(button('전환 저장').disabled).toBe(true);
        await input('input', 'sms-verification'); await input('textarea', '   ');
        expect(button('전환 저장').disabled).toBe(true);
        await input('textarea', '장애 조사');
        api.changeOperatorFlag.mockResolvedValue({ changed: true, enabled: false });
        api.getOperatorFlags.mockResolvedValue([active(false), retired]);
        await click('전환 저장');
        expect(api.changeOperatorFlag).toHaveBeenCalledExactlyOnceWith('sms-verification', false, true, '장애 조사');
        expect(button('sms-verification 켜기')).toBeDefined();
        expect(container.textContent).toContain('약 10초');
    });
    it('reloads a conflicting value and requires a new explicit confirmation', async () => {
        await render(); await confirm();
        api.changeOperatorFlag.mockRejectedValue({ isAxiosError: true, response: { status: 409 } });
        api.getOperatorFlags.mockResolvedValue([active(false), retired]); await click('전환 저장');
        expect(api.changeOperatorFlag).toHaveBeenCalledOnce();
        expect(container.querySelector('form')).toBeNull();
        expect(container.textContent).toContain('다른 운영자가 값을 변경했습니다');
        expect(button('sms-verification 켜기')).toBeDefined();
    });
    it('retains a draft after an uncertain write and prevents blind retries', async () => {
        await render(); await confirm();
        api.changeOperatorFlag.mockRejectedValue(new Error('timeout')); await click('전환 저장');
        expect(container.querySelector('textarea')?.value).toBe('장애 조사');
        expect(button('전환 저장').disabled).toBe(true);
        await click('전환 저장'); expect(api.changeOperatorFlag).toHaveBeenCalledOnce();
        api.getOperatorFlags.mockResolvedValue([active(false), retired]); await click('현재 값 다시 확인하기');
        expect(container.querySelector('form')).toBeNull(); expect(button('sms-verification 켜기')).toBeDefined();
    });
    it('keeps retired values read-only and exposes their audit history', async () => {
        await render(); expect(button('old-search 끄기')).toBeUndefined();
        api.getFlagAuditLogs.mockResolvedValue([{ id: 1, key: 'old-search', previousEnabled: false, newEnabled: true,
            changedBy: 12, reason: '검색 출시', recordedAt: '2026-12-01T00:00:00Z' }]);
        await click('old-search 변경 이력 보기');
        expect(api.getFlagAuditLogs).toHaveBeenCalledWith('old-search');
        expect(container.textContent).toContain('OFF → ON'); expect(container.textContent).toContain('검색 출시');
        await click('닫기'); expect(container.textContent).not.toContain('검색 출시');
    });
});
