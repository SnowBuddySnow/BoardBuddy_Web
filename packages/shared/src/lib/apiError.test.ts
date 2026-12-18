import axios, { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { getApiErrorMessage, getApiErrorStatus, getRawApiErrorMessage, userFacingMessage } from './apiError';

const makeAxiosError = (status: number, message?: string) =>
    new AxiosError(
        'Request failed',
        'ERR_BAD_REQUEST',
        undefined,
        undefined,
        {
            status,
            statusText: 'Error',
            headers: {},
            config: { headers: new AxiosHeaders() },
            data: message !== undefined ? { message } : {},
        },
    );

describe('apiError helpers', () => {
    it('never shows a server message without Korean, but keeps it for matching', () => {
        const error = makeAxiosError(400, 'The waiting room opens 30 minutes before applications open');
        expect(getApiErrorMessage(error)).toBeUndefined();
        expect(getApiErrorMessage(error) || '신청을 처리하지 못했어요.').toBe('신청을 처리하지 못했어요.');
        expect(getRawApiErrorMessage(error)).toBe('The waiting room opens 30 minutes before applications open');
    });

    it('keeps Korean text, including mixed Korean and English, and drops other text', () => {
        expect(userFacingMessage('PIN이 올바르지 않습니다.')).toBe('PIN이 올바르지 않습니다.');
        expect(userFacingMessage('Request failed with status code 400')).toBeUndefined();
        expect(userFacingMessage('   ')).toBeUndefined();
        expect(userFacingMessage(undefined)).toBeUndefined();
    });

    it('extracts status code and server message from AxiosError', () => {
        const error = makeAxiosError(409, '이미 가입 신청이 존재합니다.');
        expect(axios.isAxiosError(error)).toBe(true);
        expect(getApiErrorStatus(error)).toBe(409);
        expect(getApiErrorMessage(error)).toBe('이미 가입 신청이 존재합니다.');
    });

    it('returns undefined when error is not an AxiosError or has no message', () => {
        expect(getApiErrorStatus(new Error('network'))).toBeUndefined();
        expect(getApiErrorMessage(new Error('network'))).toBeUndefined();
        expect(getApiErrorMessage(makeAxiosError(500))).toBeUndefined();
        expect(getApiErrorStatus('plain-string')).toBeUndefined();
    });
});
