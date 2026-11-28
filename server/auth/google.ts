import { createHash, randomBytes } from 'node:crypto';
import type { KoaCtx } from '../http';
import { apiOrigin, wantsSecureCookie } from '../http';

export const OAUTH_STATE_COOKIE = 'lotr_oauth_state';

export type GoogleConfig = {
    clientId: string;
    clientSecret: string;
};

export function getGoogleConfig(): GoogleConfig | null {
    const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
    if (!clientId || !clientSecret) return null;
    return { clientId, clientSecret };
}

export function isGoogleAuthEnabled(): boolean {
    return getGoogleConfig() !== null;
}

export function googleRedirectUri(ctx: KoaCtx): string {
    const fromEnv = process.env.GOOGLE_REDIRECT_URI?.trim();
    if (fromEnv) return fromEnv;
    return `${apiOrigin(ctx)}/api/auth/google/callback`;
}

export function createOAuthState(): { state: string; cookieValue: string } {
    const state = randomBytes(24).toString('base64url');
    const cookieValue = hashState(state);
    return { state, cookieValue };
}

export function hashState(state: string): string {
    return createHash('sha256').update(state).digest('hex');
}

export function buildOAuthStateCookie(
    cookieValue: string,
    opts: { secure: boolean }
): string {
    const parts = [
        `${OAUTH_STATE_COOKIE}=${encodeURIComponent(cookieValue)}`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        'Max-Age=600',
    ];
    if (opts.secure) parts.push('Secure');
    return parts.join('; ');
}

export function buildClearOAuthStateCookie(opts: {
    secure: boolean;
}): string {
    const parts = [
        `${OAUTH_STATE_COOKIE}=`,
        'Path=/',
        'HttpOnly',
        'SameSite=Lax',
        'Max-Age=0',
        'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ];
    if (opts.secure) parts.push('Secure');
    return parts.join('; ');
}

export function googleAuthorizeUrl(
    cfg: GoogleConfig,
    redirectUri: string,
    state: string
): string {
    const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', cfg.clientId);
    url.searchParams.set('redirect_uri', redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('state', state);
    url.searchParams.set('access_type', 'online');
    url.searchParams.set('prompt', 'select_account');
    return url.toString();
}

export type GoogleProfile = {
    googleId: string;
    email: string;
    displayName: string;
};

export async function exchangeGoogleCode(
    cfg: GoogleConfig,
    redirectUri: string,
    code: string
): Promise<GoogleProfile> {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            code,
            client_id: cfg.clientId,
            client_secret: cfg.clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
        }),
    });
    if (!tokenRes.ok) {
        const text = await tokenRes.text();
        throw new Error(`GOOGLE_TOKEN_FAILED:${tokenRes.status}:${text}`);
    }
    const tokenBody = (await tokenRes.json()) as {
        access_token?: string;
    };
    if (!tokenBody.access_token) {
        throw new Error('GOOGLE_TOKEN_MISSING');
    }

    const infoRes = await fetch(
        'https://openidconnect.googleapis.com/v1/userinfo',
        {
            headers: { Authorization: `Bearer ${tokenBody.access_token}` },
        }
    );
    if (!infoRes.ok) {
        throw new Error(`GOOGLE_USERINFO_FAILED:${infoRes.status}`);
    }
    const info = (await infoRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean;
        name?: string;
    };
    if (!info.sub || !info.email) {
        throw new Error('GOOGLE_PROFILE_INCOMPLETE');
    }
    if (info.email_verified === false) {
        throw new Error('GOOGLE_EMAIL_UNVERIFIED');
    }

    return {
        googleId: info.sub,
        email: info.email.trim().toLowerCase(),
        displayName: (info.name || '').trim().slice(0, 24),
    };
}

export function appendSetCookie(ctx: KoaCtx, cookie: string): void {
    const prev = ctx.response.get('Set-Cookie');
    if (!prev) {
        ctx.set('Set-Cookie', cookie);
        return;
    }
    const list = Array.isArray(prev) ? prev : [prev];
    ctx.set('Set-Cookie', [...list, cookie]);
}

export function setOAuthStateCookie(ctx: KoaCtx, cookieValue: string): void {
    appendSetCookie(
        ctx,
        buildOAuthStateCookie(cookieValue, {
            secure: wantsSecureCookie(ctx),
        })
    );
}

export function clearOAuthStateCookie(ctx: KoaCtx): void {
    appendSetCookie(
        ctx,
        buildClearOAuthStateCookie({ secure: wantsSecureCookie(ctx) })
    );
}
