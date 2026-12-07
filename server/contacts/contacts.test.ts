import { createServer, type Server } from 'node:http';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Koa from 'koa';
import { resetDbForTests } from '../db';
import { mountAccountsApi } from '../mountAccountsApi';
import { SESSION_COOKIE } from '../auth/sessions';

const UNIT_TEST_PASSWORD = ['unit', 'test', 'password', 'ok', '9!'].join('-');

function tmpDbPath(): string {
    return path.join(
        os.tmpdir(),
        `lotr-contacts-test-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
    );
}

describe('API contacts (compte)', () => {
    let dbPath = '';
    let server: Server | null = null;
    let baseUrl = '';
    let cookieA = '';
    let cookieB = '';
    let userAId = '';
    let userBId = '';

    async function registerAndLogin(
        email: string,
        displayName: string
    ): Promise<{ cookie: string; userId: string }> {
        delete process.env.RESEND_API_KEY;
        const reg = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email,
                password: UNIT_TEST_PASSWORD,
                displayName,
            }),
        });
        expect(reg.status).toBe(201);
        const regBody = (await reg.json()) as {
            needsVerification?: boolean;
            devCode?: string;
        };
        expect(regBody.needsVerification).toBe(true);
        expect(regBody.devCode).toMatch(/^\d{6}$/);

        const ver = await fetch(`${baseUrl}/api/auth/verify-email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, code: regBody.devCode }),
        });
        expect(ver.status).toBe(201);
        const setCookie = ver.headers.get('set-cookie');
        expect(setCookie).toBeTruthy();
        const cookie = setCookie!.split(';')[0]!;
        expect(cookie.startsWith(`${SESSION_COOKIE}=`)).toBe(true);

        const me = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: cookie },
        });
        expect(me.status).toBe(200);
        const meBody = (await me.json()) as {
            user: { id: string; displayName: string };
        };
        expect(meBody.user.displayName).toBe(displayName);
        return { cookie, userId: meBody.user.id };
    }

    beforeEach(async () => {
        dbPath = tmpDbPath();
        process.env.LOTR_DB_PATH = dbPath;
        process.env.COOKIE_SECURE = '0';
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

        const a = await registerAndLogin('alice@example.com', 'Alice');
        const b = await registerAndLogin('bob@example.com', 'Bob');
        cookieA = a.cookie;
        cookieB = b.cookie;
        userAId = a.userId;
        userBId = b.userId;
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
        if (dbPath && fs.existsSync(dbPath)) {
            try {
                fs.unlinkSync(dbPath);
            } catch {
                /* ignore */
            }
        }
    });

    it('refuse sans session', async () => {
        const res = await fetch(`${baseUrl}/api/contacts`);
        expect(res.status).toBe(401);
    });

    it('demande → accepter → liste bilatérale → retirer', async () => {
        const req = await fetch(`${baseUrl}/api/contacts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieA,
            },
            body: JSON.stringify({ email: 'bob@example.com' }),
        });
        expect(req.status).toBe(201);
        const reqBody = (await req.json()) as {
            contact: { id: string; displayName: string };
        };
        expect(reqBody.contact.id).toBe(userBId);
        expect(reqBody.contact.displayName).toBe('Bob');

        const listAPending = await fetch(`${baseUrl}/api/contacts`, {
            headers: { Cookie: cookieA },
        });
        expect(listAPending.status).toBe(200);
        const aPending = (await listAPending.json()) as {
            pendingOutgoing: Array<{ id: string }>;
            pendingIncoming: unknown[];
            accepted: unknown[];
        };
        expect(aPending.pendingOutgoing.map((c) => c.id)).toEqual([userBId]);
        expect(aPending.pendingIncoming).toEqual([]);
        expect(aPending.accepted).toEqual([]);

        const listBPending = await fetch(`${baseUrl}/api/contacts`, {
            headers: { Cookie: cookieB },
        });
        const bPending = (await listBPending.json()) as {
            pendingIncoming: Array<{ id: string }>;
        };
        expect(bPending.pendingIncoming.map((c) => c.id)).toEqual([userAId]);

        const accept = await fetch(
            `${baseUrl}/api/contacts/${encodeURIComponent(userAId)}/accept`,
            { method: 'POST', headers: { Cookie: cookieB } }
        );
        expect(accept.status).toBe(200);

        for (const cookie of [cookieA, cookieB]) {
            const list = await fetch(`${baseUrl}/api/contacts`, {
                headers: { Cookie: cookie },
            });
            const body = (await list.json()) as {
                accepted: Array<{ id: string }>;
                pendingIncoming: unknown[];
                pendingOutgoing: unknown[];
            };
            expect(body.accepted).toHaveLength(1);
            expect(body.pendingIncoming).toEqual([]);
            expect(body.pendingOutgoing).toEqual([]);
        }

        const remove = await fetch(
            `${baseUrl}/api/contacts/${encodeURIComponent(userBId)}`,
            { method: 'DELETE', headers: { Cookie: cookieA } }
        );
        expect(remove.status).toBe(204);

        const listAfter = await fetch(`${baseUrl}/api/contacts`, {
            headers: { Cookie: cookieB },
        });
        const after = (await listAfter.json()) as { accepted: unknown[] };
        expect(after.accepted).toEqual([]);
    });

    it('refuse e-mail inconnu / soi-même / doublon', async () => {
        const missing = await fetch(`${baseUrl}/api/contacts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieA,
            },
            body: JSON.stringify({ email: 'ghost@example.com' }),
        });
        expect(missing.status).toBe(404);

        const self = await fetch(`${baseUrl}/api/contacts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieA,
            },
            body: JSON.stringify({ email: 'alice@example.com' }),
        });
        expect(self.status).toBe(400);
        const selfBody = (await self.json()) as { error: string };
        expect(selfBody.error).toBe('SELF');

        await fetch(`${baseUrl}/api/contacts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieA,
            },
            body: JSON.stringify({ email: 'bob@example.com' }),
        });
        const dup = await fetch(`${baseUrl}/api/contacts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieA,
            },
            body: JSON.stringify({ email: 'Bob@Example.com' }),
        });
        expect(dup.status).toBe(409);
        const dupBody = (await dup.json()) as { error: string };
        expect(dupBody.error).toBe('ALREADY_PENDING');
    });

    it('decline annule la demande', async () => {
        await fetch(`${baseUrl}/api/contacts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieA,
            },
            body: JSON.stringify({ email: 'bob@example.com' }),
        });

        const decline = await fetch(
            `${baseUrl}/api/contacts/${encodeURIComponent(userAId)}/decline`,
            { method: 'POST', headers: { Cookie: cookieB } }
        );
        expect(decline.status).toBe(200);

        const list = await fetch(`${baseUrl}/api/contacts`, {
            headers: { Cookie: cookieA },
        });
        const body = (await list.json()) as {
            pendingOutgoing: unknown[];
            pendingIncoming: unknown[];
            accepted: unknown[];
        };
        expect(body.pendingOutgoing).toEqual([]);
        expect(body.pendingIncoming).toEqual([]);
        expect(body.accepted).toEqual([]);
    });
});
