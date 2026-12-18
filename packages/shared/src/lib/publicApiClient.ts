import axios, { type CreateAxiosDefaults } from 'axios';
import { applyPlatformHeaders, publicApiBaseUrl } from '../platform';

/**
 * A client for public endpoints. It never attaches, refreshes or clears the account session,
 * and resolves the base URL per request so the platform can be configured after import.
 */
export const createPublicApiClient = (options: CreateAxiosDefaults = {}) => {
    const client = axios.create(options);
    client.interceptors.request.use(config => {
        config.baseURL ??= publicApiBaseUrl();
        applyPlatformHeaders(config.headers);
        return config;
    });
    return client;
};
