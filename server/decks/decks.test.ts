import { createServer, type Server } from 'node:http';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Koa from 'koa';
import { getSeedDecks } from '../../src/decks/deckStorage';
import { resetDbForTests } from '../db';
import { mountAccountsApi } from '../mountAccountsApi';
import { SESSION_COOKIE } from '../auth/sessions';

const UNIT_TEST_PASSWORD = ['unit', 'test', 'password', 'ok', '9!'].join('-');

function tmpDbPath(): string {
    return path.join(
        os.tmpdir(),
        `lotr-decks-test-${Date.now()}-${Math.random().toString(16).slice(2)}.sqlite`
    );
}

describe('API decks (compte)', () => {
    let dbPath = '';
    let server: Server | null = null;
    let baseUrl = '';
    let cookie = '';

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

        delete process.env.RESEND_API_KEY;
        const reg = await fetch(`${baseUrl}/api/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: 'decks@example.com',
                password: UNIT_TEST_PASSWORD,
            }),
        });
        expect(reg.status).toBe(201);
        const regBody = (await reg.json()) as {
            needsVerification?: boolean;
            email?: string;
            devCode?: string;
        };
        expect(regBody.needsVerification).toBe(true);
        expect(regBody.devCode).toMatch(/^\d{6}$/);

        const ver = await fetch(`${baseUrl}/api/auth/verify-email`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: 'decks@example.com',
                code: regBody.devCode,
            }),
        });
        expect(ver.status).toBe(201);
        const setCookie = ver.headers.get('set-cookie');
        expect(setCookie).toBeTruthy();
        cookie = setCookie!.split(';')[0]!;
        expect(cookie.startsWith(`${SESSION_COOKIE}=`)).toBe(true);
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
        body?: unknown
    ): Promise<{ status: number; body: unknown }> {
        const res = await fetch(`${baseUrl}${urlPath}`, {
            method,
            headers: {
                Cookie: cookie,
                ...(body !== undefined
                    ? { 'Content-Type': 'application/json' }
                    : {}),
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
        return { status: res.status, body: parsed };
    }

    it('CRUD deck seed valide', async () => {
        const [seed] = getSeedDecks();
        expect(seed).toBeTruthy();

        const created = await json('POST', '/api/decks', { deck: seed });
        expect(created.status).toBe(201);
        const createdDeck = (created.body as { deck: { id: string; name: string } })
            .deck;
        expect(createdDeck.id).toBeTruthy();
        expect(createdDeck.name).toBe(seed!.name);

        const list = await json('GET', '/api/decks');
        expect(list.status).toBe(200);
        expect((list.body as { decks: unknown[] }).decks).toHaveLength(1);

        const one = await json('GET', `/api/decks/${createdDeck.id}`);
        expect(one.status).toBe(200);

        const renamed = {
            ...seed!,
            id: createdDeck.id,
            name: 'Deck renommé test',
        };
        const updated = await json('PUT', `/api/decks/${createdDeck.id}`, {
            deck: renamed,
        });
        expect(updated.status).toBe(200);
        expect(
            (updated.body as { deck: { name: string } }).deck.name
        ).toBe('Deck renommé test');

        const del = await json('DELETE', `/api/decks/${createdDeck.id}`);
        expect(del.status).toBe(204);

        const list2 = await json('GET', '/api/decks');
        expect((list2.body as { decks: unknown[] }).decks).toHaveLength(0);
    });

    it('refuse sans session', async () => {
        const res = await fetch(`${baseUrl}/api/decks`);
        expect(res.status).toBe(401);
    });
});
