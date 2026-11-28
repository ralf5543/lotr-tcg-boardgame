import { describe, expect, it } from 'vitest';
import {
    createOAuthState,
    getGoogleConfig,
    hashState,
    isGoogleAuthEnabled,
} from './google';

describe('Google OAuth helpers', () => {
    it('désactivé sans credentials env', () => {
        const prevId = process.env.GOOGLE_CLIENT_ID;
        const prevSecret = process.env.GOOGLE_CLIENT_SECRET;
        delete process.env.GOOGLE_CLIENT_ID;
        delete process.env.GOOGLE_CLIENT_SECRET;
        expect(getGoogleConfig()).toBeNull();
        expect(isGoogleAuthEnabled()).toBe(false);
        if (prevId !== undefined) process.env.GOOGLE_CLIENT_ID = prevId;
        if (prevSecret !== undefined) {
            process.env.GOOGLE_CLIENT_SECRET = prevSecret;
        }
    });

    it('state + hash cohérents', () => {
        const { state, cookieValue } = createOAuthState();
        expect(state.length).toBeGreaterThan(10);
        expect(cookieValue).toBe(hashState(state));
        expect(cookieValue).not.toBe(state);
    });
});
