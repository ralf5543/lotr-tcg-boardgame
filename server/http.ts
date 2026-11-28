import type { Context } from 'koa';
import {
    buildClearSessionCookie,
    buildSessionCookie,
    findUserBySessionToken,
    parseCookies,
    SESSION_COOKIE,
} from './auth/sessions';
import { toPublicUser, type PublicUser, type UserRow } from './auth/users';
import { getDb } from './db';

export type KoaCtx = Context & {
    request: Context['request'] & { body?: unknown };
    state: Context['state'] & { user?: PublicUser };
};

export function readBody(ctx: KoaCtx): Record<string, unknown> {
    const body = ctx.request.body;
    if (body && typeof body === 'object' && !Array.isArray(body)) {
        return body as Record<string, unknown>;
    }
    return {};
}

export function wantsSecureCookie(ctx: KoaCtx): boolean {
    if (process.env.COOKIE_SECURE === '1') return true;
    if (process.env.COOKIE_SECURE === '0') return false;
    const proto = String(ctx.get('x-forwarded-proto') || ctx.protocol || '');
    return proto === 'https';
}

function appendSetCookie(ctx: KoaCtx, cookie: string): void {
    const prev = ctx.response.get('Set-Cookie');
    if (!prev) {
        ctx.set('Set-Cookie', cookie);
        return;
    }
    const list = Array.isArray(prev) ? prev : [String(prev)];
    ctx.set('Set-Cookie', [...list, cookie]);
}

export function setSessionCookie(
    ctx: KoaCtx,
    token: string,
    expiresAt: Date
): void {
    appendSetCookie(
        ctx,
        buildSessionCookie(token, expiresAt, {
            secure: wantsSecureCookie(ctx),
        })
    );
}

export function clearSessionCookie(ctx: KoaCtx): void {
    appendSetCookie(
        ctx,
        buildClearSessionCookie({ secure: wantsSecureCookie(ctx) })
    );
}

export function sessionTokenFromCtx(ctx: KoaCtx): string | undefined {
    return parseCookies(ctx.get('cookie'))[SESSION_COOKIE];
}

export function requireUser(ctx: KoaCtx): UserRow | null {
    const user = findUserBySessionToken(getDb(), sessionTokenFromCtx(ctx));
    if (!user) {
        ctx.status = 401;
        ctx.body = { error: 'UNAUTHENTICATED' };
        return null;
    }
    ctx.state.user = toPublicUser(user);
    return user;
}

export function publicOrigin(): string {
    const fromEnv = process.env.PUBLIC_ORIGIN?.trim();
    if (fromEnv) return fromEnv.replace(/\/$/, '');
    return 'http://127.0.0.1:5173';
}

export function apiOrigin(ctx: KoaCtx): string {
    const fromEnv = process.env.API_PUBLIC_ORIGIN?.trim();
    if (fromEnv) return fromEnv.replace(/\/$/, '');
    const proto = String(ctx.get('x-forwarded-proto') || ctx.protocol || 'http');
    const host = ctx.get('host') || '127.0.0.1:8000';
    return `${proto}://${host}`;
}
