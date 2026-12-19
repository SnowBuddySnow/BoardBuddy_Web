import axios from 'axios';

interface ApiErrorBody {
    message?: string;
}

export const getApiErrorStatus = (error: unknown) => {
    if (axios.isAxiosError(error)) {
        return error.response?.status;
    }
    return undefined;
};

/**
 * Text that may be shown to a user. Server and library errors are often English sentences meant
 * for developers ("Request failed with status code 400"); members only see Korean, so anything
 * without Hangul is dropped and the caller's Korean fallback is shown instead.
 */
export const userFacingMessage = (text: string | null | undefined) =>
    text && /[\uAC00-\uD7A3]/.test(text) ? text : undefined;

/** The server's message exactly as sent, for matching known English reasons. Never show it. */
export const getRawApiErrorMessage = (error: unknown) => {
    if (axios.isAxiosError<ApiErrorBody>(error)) {
        return error.response?.data?.message;
    }
    return undefined;
};

/** The server's message when it is fit to show (Korean), otherwise undefined. */
export const getApiErrorMessage = (error: unknown) => userFacingMessage(getRawApiErrorMessage(error));

/** Shown when another manager saved first (409). The caller keeps the user's draft. */
export const CONCURRENT_EDIT_MESSAGE = '다른 운영진이 먼저 수정했어요. 새로고침해서 최신 내용을 확인한 뒤 다시 저장해 주세요. 입력한 내용은 그대로 있어요.';

/**
 * A log-safe description of a failure: the HTTP status or the error's class name. Axios errors carry
 * the request (provider tokens, authorization codes), so they are never logged whole.
 */
export const errorSummary = (error: unknown): string => {
    const status = getApiErrorStatus(error);
    if (status) return `HTTP ${status}`;
    if (axios.isAxiosError(error)) return error.code ?? 'network';
    return error instanceof Error ? error.name : 'unknown';
};
