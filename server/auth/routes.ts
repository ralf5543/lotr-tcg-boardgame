import type { Middleware } from 'koa';
import Router from '@koa/router';
import { getDb } from '../db';
import {
    apiOrigin,
    clearSessionCookie,
    publicOrigin,
    readBody,
    requireUser,
    sessionTokenFromCtx,
    setSessionCookie,
    type KoaCtx,
} from '../http';
import { parseCookies } from './sessions';
import {
    assertPasswordPolicy,
    hashPassword,
    verifyPassword,
} from './passwords';
import {
    createSession,
    deleteSessionByToken,
    deleteSessionsForUser,
    findUserBySessionToken,
} from './sessions';
import {
    createUserWithPassword,
    findUserByEmail,
    normalizeEmail,
    toPublicUser,
    updateUserPassword,
    updateUserProfile,
    upsertGoogleUser,
} from './users';
import {
    clearOAuthStateCookie,
    createOAuthState,
    exchangeGoogleCode,
    getGoogleConfig,
    googleAuthorizeUrl,
    googleRedirectUri,
    hashState,
    isGoogleAuthEnabled,
    OAUTH_STATE_COOKIE,
    setOAuthStateCookie,
} from './google';
import {
    isMailDevFallback,
    sendPasswordResetEmail,
    sendVerificationEmail,
} from './mail';
import {
    codesMatch,
    deletePending,
    findPendingByEmail,
    generateVerificationCode,
    pendingIsExpired,
    pendingResendAllowed,
    refreshPendingCode,
    upsertPendingRegistration,
} from './pending';
import {
    deletePasswordReset,
    findPasswordReset,
    resetIsExpired,
    resetResendAllowed,
    upsertPasswordReset,
} from './passwordResets';

async function sendCodeOrFail(
    c: KoaCtx,
    email: string,
    code: string,
    send: (to: string, code: string) => Promise<void> = sendVerificationEmail
): Promise<boolean> {
    try {
        await send(email, code);
        return true;
    } catch (err) {
        const msg = err instanceof Error ? err.message : 'MAIL_SEND_FAILED';
        c.status = msg === 'MAIL_NOT_CONFIGURED' ? 503 : 502;
        c.body = { error: msg };
        return false;
    }
}

function verificationResponse(email: string, code: string) {
    const body: {
        needsVerification: true;
        email: string;
        devCode?: string;
    } = { needsVerification: true, email };
    if (isMailDevFallback()) {
        body.devCode = code;
    }
    return body;
}

function resetCodeResponse(email: string, code: string) {
    const body: {
        ok: true;
        email: string;
        devCode?: string;
    } = { ok: true, email };
    if (isMailDevFallback()) {
        body.devCode = code;
    }
    return body;
}

export function createAuthRouter(): Router {
    const router = new Router({ prefix: '/api/auth' });

    router.get('/providers', (ctx) => {
        ctx.status = 200;
        ctx.body = { google: isGoogleAuthEnabled() };
    });

    /** Démarre l’inscription : pending + mail, pas de session. */
    router.post('/register', async (ctx) => {
        const c = ctx as KoaCtx;
        const body = readBody(c);
        const email = normalizeEmail(body.email);
        if (!email) {
            c.status = 400;
            c.body = { error: 'INVALID_EMAIL' };
            return;
        }
        const password =
            typeof body.password === 'string' ? body.password : '';
        const policy = assertPasswordPolicy(password);
        if (policy) {
            c.status = 400;
            c.body = { error: 'WEAK_PASSWORD', message: policy };
            return;
        }

        const db = getDb();
        if (findUserByEmail(db, email)) {
            c.status = 409;
            c.body = { error: 'EMAIL_TAKEN' };
            return;
        }

        const existingPending = findPendingByEmail(db, email);
        if (existingPending && !pendingResendAllowed(existingPending)) {
            c.status = 429;
            c.body = { error: 'RATE_LIMITED' };
            return;
        }

        const passwordHash = await hashPassword(password);
        const displayName =
            typeof body.displayName === 'string'
                ? body.displayName
                : typeof body.name === 'string'
                  ? body.name
                  : '';
        const avatarId =
            typeof body.avatarId === 'string' ? body.avatarId : '';
        const code = generateVerificationCode();

        upsertPendingRegistration(db, {
            email,
            passwordHash,
            displayName,
            avatarId,
            code,
        });

        if (!(await sendCodeOrFail(c, email, code))) {
            deletePending(db, email);
            return;
        }

        c.status = 201;
        c.body = verificationResponse(email, code);
    });

    router.post('/verify-email', async (ctx) => {
        const c = ctx as KoaCtx;
        const body = readBody(c);
        const email = normalizeEmail(body.email);
        const code =
            typeof body.code === 'string' ? body.code.trim() : '';
        if (!email || !/^\d{6}$/.test(code)) {
            c.status = 400;
            c.body = { error: 'INVALID_CODE' };
            return;
        }

        const db = getDb();
        if (findUserByEmail(db, email)) {
            c.status = 409;
            c.body = { error: 'EMAIL_TAKEN' };
            return;
        }

        const pending = findPendingByEmail(db, email);
        if (!pending || pendingIsExpired(pending)) {
            if (pending) deletePending(db, email);
            c.status = 400;
            c.body = { error: 'CODE_EXPIRED' };
            return;
        }
        if (!codesMatch(code, pending.code_hash)) {
            c.status = 400;
            c.body = { error: 'INVALID_CODE' };
            return;
        }

        const user = createUserWithPassword(db, {
            email: pending.email,
            passwordHash: pending.password_hash,
            displayName: pending.display_name,
            avatarId: pending.avatar_id,
        });
        deletePending(db, email);

        const { token, expiresAt } = createSession(db, user.id);
        setSessionCookie(c, token, expiresAt);
        c.status = 201;
        c.body = { user: toPublicUser(user) };
    });

    router.post('/resend-verification', async (ctx) => {
        const c = ctx as KoaCtx;
        const body = readBody(c);
        const email = normalizeEmail(body.email);
        if (!email) {
            c.status = 400;
            c.body = { error: 'INVALID_EMAIL' };
            return;
        }

        const db = getDb();
        if (findUserByEmail(db, email)) {
            c.status = 409;
            c.body = { error: 'EMAIL_TAKEN' };
            return;
        }

        const pending = findPendingByEmail(db, email);
        if (!pending) {
            c.status = 404;
            c.body = { error: 'PENDING_NOT_FOUND' };
            return;
        }
        if (!pendingResendAllowed(pending)) {
            c.status = 429;
            c.body = { error: 'RATE_LIMITED' };
            return;
        }

        const code = generateVerificationCode();
        refreshPendingCode(db, email, code);

        if (!(await sendCodeOrFail(c, email, code))) {
            return;
        }

        c.status = 200;
        c.body = verificationResponse(email, code);
    });

    router.post('/login', async (ctx) => {
        const c = ctx as KoaCtx;
        const body = readBody(c);
        const email = normalizeEmail(body.email);
        const password =
            typeof body.password === 'string' ? body.password : '';
        if (!email || !password) {
            c.status = 400;
            c.body = { error: 'INVALID_CREDENTIALS' };
            return;
        }

        const db = getDb();
        const user = findUserByEmail(db, email);
        if (!user?.password_hash) {
            c.status = 401;
            c.body = { error: 'INVALID_CREDENTIALS' };
            return;
        }
        const ok = await verifyPassword(password, user.password_hash);
        if (!ok) {
            c.status = 401;
            c.body = { error: 'INVALID_CREDENTIALS' };
            return;
        }
        if (!user.email_verified) {
            c.status = 403;
            c.body = { error: 'EMAIL_NOT_VERIFIED' };
            return;
        }

        const { token, expiresAt } = createSession(db, user.id);
        setSessionCookie(c, token, expiresAt);
        c.status = 200;
        c.body = { user: toPublicUser(user) };
    });

    /**
     * Demande un code de reset. Toujours 200 générique (anti-énumération),
     * sauf rate-limit / erreur mail réelle quand un envoi part.
     */
    router.post('/forgot-password', async (ctx) => {
        const c = ctx as KoaCtx;
        const body = readBody(c);
        const email = normalizeEmail(body.email);
        if (!email) {
            c.status = 400;
            c.body = { error: 'INVALID_EMAIL' };
            return;
        }

        const db = getDb();
        const user = findUserByEmail(db, email);
        const canReset = Boolean(user?.password_hash && user.email_verified);

        if (!canReset) {
            c.status = 200;
            c.body = { ok: true, email };
            return;
        }

        const existing = findPasswordReset(db, email);
        if (existing && !resetResendAllowed(existing)) {
            c.status = 429;
            c.body = { error: 'RATE_LIMITED' };
            return;
        }

        const code = generateVerificationCode();
        upsertPasswordReset(db, email, code);

        if (
            !(await sendCodeOrFail(c, email, code, sendPasswordResetEmail))
        ) {
            deletePasswordReset(db, email);
            return;
        }

        c.status = 200;
        c.body = resetCodeResponse(email, code);
    });

    router.post('/reset-password', async (ctx) => {
        const c = ctx as KoaCtx;
        const body = readBody(c);
        const email = normalizeEmail(body.email);
        const code =
            typeof body.code === 'string' ? body.code.trim() : '';
        const password =
            typeof body.password === 'string' ? body.password : '';
        if (!email || !/^\d{6}$/.test(code)) {
            c.status = 400;
            c.body = { error: 'INVALID_CODE' };
            return;
        }
        const policy = assertPasswordPolicy(password);
        if (policy) {
            c.status = 400;
            c.body = { error: 'WEAK_PASSWORD', message: policy };
            return;
        }

        const db = getDb();
        const user = findUserByEmail(db, email);
        if (!user?.password_hash) {
            c.status = 400;
            c.body = { error: 'INVALID_CODE' };
            return;
        }

        const reset = findPasswordReset(db, email);
        if (!reset || resetIsExpired(reset)) {
            if (reset) deletePasswordReset(db, email);
            c.status = 400;
            c.body = { error: 'CODE_EXPIRED' };
            return;
        }
        if (!codesMatch(code, reset.code_hash)) {
            c.status = 400;
            c.body = { error: 'INVALID_CODE' };
            return;
        }

        const passwordHash = await hashPassword(password);
        const updated = updateUserPassword(db, user.id, passwordHash);
        deletePasswordReset(db, email);
        deleteSessionsForUser(db, user.id);

        const { token, expiresAt } = createSession(db, updated.id);
        setSessionCookie(c, token, expiresAt);
        c.status = 200;
        c.body = { user: toPublicUser(updated) };
    });

    router.post('/change-password', async (ctx) => {
        const c = ctx as KoaCtx;
        const row = requireUser(c);
        if (!row) return;

        const body = readBody(c);
        const currentPassword =
            typeof body.currentPassword === 'string'
                ? body.currentPassword
                : '';
        const newPassword =
            typeof body.newPassword === 'string' ? body.newPassword : '';
        if (!row.password_hash) {
            c.status = 400;
            c.body = { error: 'NO_PASSWORD' };
            return;
        }
        if (!currentPassword || !newPassword) {
            c.status = 400;
            c.body = { error: 'INVALID_CREDENTIALS' };
            return;
        }
        const policy = assertPasswordPolicy(newPassword);
        if (policy) {
            c.status = 400;
            c.body = { error: 'WEAK_PASSWORD', message: policy };
            return;
        }
        const ok = await verifyPassword(currentPassword, row.password_hash);
        if (!ok) {
            c.status = 401;
            c.body = { error: 'WRONG_PASSWORD' };
            return;
        }

        const db = getDb();
        const passwordHash = await hashPassword(newPassword);
        const updated = updateUserPassword(db, row.id, passwordHash);
        // Sécurité : invalider toutes les sessions (y compris celle-ci).
        deleteSessionsForUser(db, row.id);
        clearSessionCookie(c);
        c.status = 200;
        c.body = { user: toPublicUser(updated) };
    });

    router.post('/logout', async (ctx) => {
        const c = ctx as KoaCtx;
        const db = getDb();
        const token = sessionTokenFromCtx(c);
        if (token) deleteSessionByToken(db, token);
        clearSessionCookie(c);
        c.status = 204;
        c.body = null;
    });

    router.get('/me', async (ctx) => {
        const c = ctx as KoaCtx;
        const db = getDb();
        const user = findUserBySessionToken(db, sessionTokenFromCtx(c));
        // 200 + user:null (pas 401) : sonde normale au chargement, sans bruit console.
        c.status = 200;
        c.body = { user: user ? toPublicUser(user) : null };
    });

    router.patch('/me', async (ctx) => {
        const c = ctx as KoaCtx;
        const row = requireUser(c);
        if (!row) return;
        const body = readBody(c);
        const displayName =
            typeof body.displayName === 'string'
                ? body.displayName
                : row.display_name;
        const avatarId =
            typeof body.avatarId === 'string' ? body.avatarId : row.avatar_id;
        const updated = updateUserProfile(getDb(), row.id, {
            displayName,
            avatarId,
        });
        c.status = 200;
        c.body = { user: toPublicUser(updated) };
    });

    /** Démarre OAuth Google (redirection). */
    router.get('/google', (ctx) => {
        const c = ctx as KoaCtx;
        const cfg = getGoogleConfig();
        if (!cfg) {
            c.status = 503;
            c.body = { error: 'GOOGLE_NOT_CONFIGURED' };
            return;
        }
        const { state, cookieValue } = createOAuthState();
        setOAuthStateCookie(c, cookieValue);
        c.status = 302;
        c.redirect(googleAuthorizeUrl(cfg, googleRedirectUri(c), state));
    });

    router.get('/google/callback', async (ctx) => {
        const c = ctx as KoaCtx;
        const cfg = getGoogleConfig();
        const front = publicOrigin();
        const fail = (code: string) => {
            clearOAuthStateCookie(c);
            c.status = 302;
            c.redirect(`${front}/?auth=error&code=${encodeURIComponent(code)}`);
        };

        if (!cfg) {
            fail('GOOGLE_NOT_CONFIGURED');
            return;
        }

        const q = c.query as Record<string, string | undefined>;
        const code = q.code;
        const state = q.state;
        const oauthError = q.error;
        if (oauthError) {
            fail(String(oauthError));
            return;
        }
        if (!code || !state) {
            fail('GOOGLE_MISSING_PARAMS');
            return;
        }

        const cookies = parseCookies(c.get('cookie'));
        const expected = cookies[OAUTH_STATE_COOKIE];
        if (!expected || expected !== hashState(state)) {
            fail('GOOGLE_STATE_MISMATCH');
            return;
        }
        clearOAuthStateCookie(c);

        try {
            const profile = await exchangeGoogleCode(
                cfg,
                googleRedirectUri(c),
                code
            );
            const db = getDb();
            const user = upsertGoogleUser(db, {
                email: profile.email,
                googleId: profile.googleId,
                displayName: profile.displayName,
            });
            const { token, expiresAt } = createSession(db, user.id);
            setSessionCookie(c, token, expiresAt);
            c.status = 302;
            c.redirect(`${front}/?auth=ok`);
        } catch (err) {
            console.warn('[auth/google]', err);
            fail('GOOGLE_AUTH_FAILED');
        }
    });

    return router;
}

/** Middleware optionnel : attache `ctx.state.user` si cookie valide. */
export function attachUserMiddleware(): Middleware {
    return async (ctx, next) => {
        const c = ctx as KoaCtx;
        try {
            const user = findUserBySessionToken(
                getDb(),
                sessionTokenFromCtx(c)
            );
            if (user) {
                c.state.user = toPublicUser(user);
            }
        } catch {
            /* BDD absente / erreur — laisser les routes répondre */
        }
        await next();
    };
}

/** Exposé pour diagnostics / tests. */
export function authDebugOrigins(ctx: KoaCtx): {
    publicOrigin: string;
    apiOrigin: string;
} {
    return {
        publicOrigin: publicOrigin(),
        apiOrigin: apiOrigin(ctx),
    };
}
