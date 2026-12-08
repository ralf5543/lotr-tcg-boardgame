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
        `lotr-messages-test-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
    );
}

describe('API messages + présence', () => {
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
        const regBody = (await reg.json()) as { devCode?: string };
        const ver = await fetch(`${baseUrl}/api/auth/verify-email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, code: regBody.devCode }),
        });
        expect(ver.status).toBe(201);
        const cookie = ver.headers.get('set-cookie')!.split(';')[0]!;
        expect(cookie.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
        const me = await fetch(`${baseUrl}/api/auth/me`, {
            headers: { Cookie: cookie },
        });
        const meBody = (await me.json()) as { user: { id: string } };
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
        if (!addr || typeof addr === 'string') throw new Error('port');
        baseUrl = `http://127.0.0.1:${addr.port}`;

        const a = await registerAndLogin('msg-a@example.com', 'Alice');
        const b = await registerAndLogin('msg-b@example.com', 'Bob');
        cookieA = a.cookie;
        cookieB = b.cookie;
        userAId = a.userId;
        userBId = b.userId;

        await fetch(`${baseUrl}/api/contacts`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Cookie: cookieA,
            },
            body: JSON.stringify({ email: 'msg-b@example.com' }),
        });
        await fetch(
            `${baseUrl}/api/contacts/${encodeURIComponent(userAId)}/accept`,
            { method: 'POST', headers: { Cookie: cookieB } }
        );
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

    it('ping présence → contact online', async () => {
        const before = await fetch(`${baseUrl}/api/contacts`, {
            headers: { Cookie: cookieA },
        });
        const beforeBody = (await before.json()) as {
            accepted: Array<{ id: string; online?: boolean }>;
        };
        expect(beforeBody.accepted[0]?.online).toBe(false);

        const ping = await fetch(`${baseUrl}/api/presence/ping`, {
            method: 'POST',
            headers: { Cookie: cookieB },
        });
        expect(ping.status).toBe(204);

        const after = await fetch(`${baseUrl}/api/contacts`, {
            headers: { Cookie: cookieA },
        });
        const afterBody = (await after.json()) as {
            accepted: Array<{ id: string; online?: boolean }>;
        };
        expect(afterBody.accepted[0]?.id).toBe(userBId);
        expect(afterBody.accepted[0]?.online).toBe(true);
    });

    it('envoie / liste / non lus / marquage lus', async () => {
        const send = await fetch(
            `${baseUrl}/api/messages/${encodeURIComponent(userBId)}`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: cookieA,
                },
                body: JSON.stringify({ body: 'Salut Bob' }),
            }
        );
        expect(send.status).toBe(201);

        const listB = await fetch(
            `${baseUrl}/api/messages/${encodeURIComponent(userAId)}`,
            { headers: { Cookie: cookieB } }
        );
        expect(listB.status).toBe(200);
        const listBody = (await listB.json()) as {
            messages: Array<{ body: string; readAt: string | null }>;
        };
        expect(listBody.messages).toHaveLength(1);
        expect(listBody.messages[0]?.body).toBe('Salut Bob');
        expect(listBody.messages[0]?.readAt).toBeNull();

        const contactsB = await fetch(`${baseUrl}/api/contacts`, {
            headers: { Cookie: cookieB },
        });
        const contactsBody = (await contactsB.json()) as {
            totalUnread: number;
            accepted: Array<{ unreadCount?: number }>;
        };
        expect(contactsBody.totalUnread).toBe(1);
        expect(contactsBody.accepted[0]?.unreadCount).toBe(1);

        const read = await fetch(
            `${baseUrl}/api/messages/${encodeURIComponent(userAId)}/read`,
            { method: 'POST', headers: { Cookie: cookieB } }
        );
        expect(read.status).toBe(200);

        const contactsAfter = await fetch(`${baseUrl}/api/contacts`, {
            headers: { Cookie: cookieB },
        });
        const afterBody = (await contactsAfter.json()) as {
            totalUnread: number;
        };
        expect(afterBody.totalUnread).toBe(0);
    });

    it('refuse message si pas amis', async () => {
        const c = await registerAndLogin('msg-c@example.com', 'Cara');
        const send = await fetch(
            `${baseUrl}/api/messages/${encodeURIComponent(c.userId)}`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Cookie: cookieA,
                },
                body: JSON.stringify({ body: 'Nope' }),
            }
        );
        expect(send.status).toBe(403);
    });
});
