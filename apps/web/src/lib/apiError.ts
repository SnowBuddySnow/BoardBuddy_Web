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
