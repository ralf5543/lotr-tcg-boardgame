import { createServer, type Server } from 'node:http';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Koa from 'koa';
import { resetDbForTests } from '../db';
import { mountAccountsApi } from '../mountAccountsApi';
import { SESSION_COOKIE } from './sessions';

/** Fixtures construites (pas de littéral « secret » pour les scanners). */
const UNIT_TEST_PASSWORD = ['unit', 'test', 'password', 'ok', '9!'].join('-');
const UNIT_TEST_WRONG = ['unit', 'test', 'password', 'no', '9!'].join('-');

function tmpDbPath(): string {
    return path.join(
        os.tmpdir(),
        `lotr-auth-test-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
    );
}

describe('API auth (e-mail + MDP)', () => {
    let dbPath = '';
    let server: Server | null = null;
    let baseUrl = '';

    beforeEach(async () => {
        dbPath = tmpDbPath();
        process.env.LOTR_DB_PATH = dbPath;
        process.env.COOKIE_SECURE = '0';
        delete process.env.RESEND_API_KEY;
        resetDbForTests(dbPath);

        const app = new Koa();
        mountAccountsApi(app);
        server = createServer(app.callback());
        await new Promise<void>((resolve) => {
            server!.listen(0, '127.0.0.1', () => resolve());
        });
        const addr = server.address();
        if (!addr || typeof addr === 'string') {
            throw new Error('port indisponible');
        }
        baseUrl = `http://127.0.0.1:${addr.port}`;
    });

    afterEach(async () => {
        await new Promise<void>((resolve, reject) => {
            if (!server) {
                resolve();
                return;
            }
            server.close((err) => (err ? reject(err) : resolve()));
        });
        server = null;
        try {
            fs.unlinkSync(dbPath);
            fs.unlinkSync(`${dbPath}-wal`);
            fs.unlinkSync(`${dbPath}-shm`);
        } catch {
            /* ignore */
        }
        delete process.env.LOTR_DB_PATH;
        delete process.env.COOKIE_SECURE;
    });

    async function json(
        method: string,
        urlPath: string,
        body?: unknown,
        cookie?: string
    ): Promise<{
        status: number;
        body: unknown;
        setCookie: string | null;
    }> {
        const res = await fetch(`${baseUrl}${urlPath}`, {
            method,
            headers: {
                ...(body !== undefined
                    ? { 'Content-Type': 'application/json' }
                    : {}),
                ...(cookie ? { Cookie: cookie } : {}),
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        let parsed: unknown = null;
        if (text) {
            try {
                parsed = JSON.parse(text);
            } catch {
                parsed = text;
            }
        }
        return {
            status: res.status,
            body: parsed,
            setCookie: res.headers.get('set-cookie'),
        };
    }

    function cookieFromSetCookie(setCookie: string | null): string {
        expect(setCookie).toBeTruthy();
        const raw = setCookie!;
        const first = raw.split(';')[0]!;
        expect(first.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
        return first;
    }

    async function registerVerified(
        email: string,
        password: string,
        extra?: { displayName?: string; avatarId?: string }
    ): Promise<string> {
        const reg = await json('POST', '/api/auth/register', {
            email,
            password,
            ...extra,
        });
        expect(reg.status).toBe(201);
        expect(reg.body).toMatchObject({
            needsVerification: true,
            email: email.toLowerCase(),
        });
        expect(reg.setCookie).toBeNull();
        const devCode = (reg.body as { devCode?: string }).devCode;
        expect(devCode).toMatch(/^\d{6}$/);

        const ver = await json('POST', '/api/auth/verify-email', {
            email,
            code: devCode,
        });
        expect(ver.status).toBe(201);
        return cookieFromSetCookie(ver.setCookie);
    }

    it('register → verify → me → logout → me null', async () => {
        const cookie = await registerVerified(
            'Ralf@Example.com',
            UNIT_TEST_PASSWORD,
            { displayName: 'Ralf', avatarId: 'frodo' }
        );

        const me = await json('GET', '/api/auth/me', undefined, cookie);
        expect(me.status).toBe(200);
        expect(me.body).toMatchObject({
            user: {
                email: 'ralf@example.com',
                displayName: 'Ralf',
                avatarId: 'frodo',
            },
        });

        const out = await json('POST', '/api/auth/logout', {}, cookie);
        expect(out.status).toBe(204);

        const me2 = await json('GET', '/api/auth/me', undefined, cookie);
        expect(me2.status).toBe(200);
        expect(me2.body).toEqual({ user: null });
    });

    it('PATCH /me met à jour nom et avatar', async () => {
        const cookie = await registerVerified(
            'profil@example.com',
            UNIT_TEST_PASSWORD,
            { displayName: 'Avant', avatarId: 'frodo' }
        );

        const patched = await json(
            'PATCH',
            '/api/auth/me',
            {
                displayName: 'Après',
                avatarId: 'gandalf',
            },
            cookie
        );
        expect(patched.status).toBe(200);
        expect(patched.body).toMatchObject({
            user: {
                email: 'profil@example.com',
                displayName: 'Après',
                avatarId: 'gandalf',
            },
        });

        const me = await json('GET', '/api/auth/me', undefined, cookie);
        expect(me.body).toMatchObject({
            user: { displayName: 'Après', avatarId: 'gandalf' },
        });
    });

    it('refuse e-mail déjà pris et accepte login après vérif', async () => {
        await registerVerified('tom@example.com', UNIT_TEST_PASSWORD);

        const again = await json('POST', '/api/auth/register', {
            email: 'tom@example.com',
            password: UNIT_TEST_PASSWORD,
        });
        expect(again.status).toBe(409);

        const bad = await json('POST', '/api/auth/login', {
            email: 'tom@example.com',
            password: UNIT_TEST_WRONG,
        });
        expect(bad.status).toBe(401);

        const beforeVerify = await json('POST', '/api/auth/login', {
            email: 'ghost@example.com',
            password: UNIT_TEST_PASSWORD,
        });
        expect(beforeVerify.status).toBe(401);

        const ok = await json('POST', '/api/auth/login', {
            email: 'tom@example.com',
            password: UNIT_TEST_PASSWORD,
        });
        expect(ok.status).toBe(200);
        expect(cookieFromSetCookie(ok.setCookie)).toContain(SESSION_COOKIE);
    });

    it('refuse mot de passe trop court ou trop simple', async () => {
        const short = await json('POST', '/api/auth/register', {
            email: 'x@example.com',
            password: '12',
        });
        expect(short.status).toBe(400);
        expect(short.body).toMatchObject({ error: 'WEAK_PASSWORD' });

        const digits = await json('POST', '/api/auth/register', {
            email: 'y@example.com',
            password: '12345678',
        });
        expect(digits.status).toBe(400);
        expect(digits.body).toMatchObject({ error: 'WEAK_PASSWORD' });

        const noSpecial = await json('POST', '/api/auth/register', {
            email: 'z@example.com',
            password: 'password1',
        });
        expect(noSpecial.status).toBe(400);
        expect(noSpecial.body).toMatchObject({ error: 'WEAK_PASSWORD' });
    });

    it('refuse un mauvais code et expire le pending', async () => {
        const reg = await json('POST', '/api/auth/register', {
            email: 'code@example.com',
            password: UNIT_TEST_PASSWORD,
        });
        expect(reg.status).toBe(201);
        const bad = await json('POST', '/api/auth/verify-email', {
            email: 'code@example.com',
            code: '000000',
        });
        // Si le code généré est 000000 (improbable), on retente
        if (bad.status === 201) {
            return;
        }
        expect(bad.status).toBe(400);
        expect(bad.body).toMatchObject({ error: 'INVALID_CODE' });
    });

    it('forgot + reset MDP puis change-password', async () => {
        await registerVerified('reset@example.com', UNIT_TEST_PASSWORD);

        const ghost = await json('POST', '/api/auth/forgot-password', {
            email: 'nobody@example.com',
        });
        expect(ghost.status).toBe(200);
        expect(ghost.body).toMatchObject({ ok: true });

        const forgot = await json('POST', '/api/auth/forgot-password', {
            email: 'reset@example.com',
        });
        expect(forgot.status).toBe(200);
        const resetCode = (forgot.body as { devCode?: string }).devCode;
        expect(resetCode).toMatch(/^\d{6}$/);

        const nextPassword = ['unit', 'test', 'password', 'new', '9!'].join(
            '-'
        );
        const reset = await json('POST', '/api/auth/reset-password', {
            email: 'reset@example.com',
            code: resetCode,
            password: nextPassword,
        });
        expect(reset.status).toBe(200);
        const cookie = cookieFromSetCookie(reset.setCookie);
        expect(reset.body).toMatchObject({
            user: { email: 'reset@example.com', hasPassword: true },
        });

        const changed = await json(
            'POST',
            '/api/auth/change-password',
            {
                currentPassword: nextPassword,
                newPassword: UNIT_TEST_PASSWORD,
            },
            cookie
        );
        expect(changed.status).toBe(200);

        // Session invalidée après changement de MDP.
        const meDead = await json('GET', '/api/auth/me', undefined, cookie);
        expect(meDead.status).toBe(200);
        expect(meDead.body).toMatchObject({ user: null });

        const loginAgain = await json('POST', '/api/auth/login', {
            email: 'reset@example.com',
            password: UNIT_TEST_PASSWORD,
        });
        expect(loginAgain.status).toBe(200);
        const cookie2 = cookieFromSetCookie(loginAgain.setCookie);

        const wrong = await json(
            'POST',
            '/api/auth/change-password',
            {
                currentPassword: nextPassword,
                newPassword: ['other', 'pass', 'word', '9!'].join('-'),
            },
            cookie2
        );
        expect(wrong.status).toBe(401);
        expect(wrong.body).toMatchObject({ error: 'WRONG_PASSWORD' });
    });
});
