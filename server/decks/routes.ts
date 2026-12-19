import Router from '@koa/router';
import {
    DEFAULT_GAME_FORMAT,
    normalizeDeckFormat,
} from '../../src/decks/formatRules';
import type { DeckConfig } from '../../src/decks/types';
import { getDb } from '../db';
import { readBody, requireUser, type KoaCtx } from '../http';
import {
    deleteDeckForUser,
    getDeckForUser,
    listDecksForUser,
    upsertDeckForUser,
} from './store';

function asDeckConfig(raw: unknown): DeckConfig | null {
    if (!raw || typeof raw !== 'object') return null;
    const d = raw as Partial<DeckConfig>;
    if (typeof d.name !== 'string') return null;
    if (typeof d.ringBearerId !== 'string') return null;
    if (typeof d.oneRingId !== 'string') return null;
    if (!Array.isArray(d.startingCompanionIds)) return null;
    if (!Array.isArray(d.freePeople)) return null;
    if (!Array.isArray(d.shadow)) return null;
    if (!Array.isArray(d.siteIds)) return null;
    return {
        id: typeof d.id === 'string' ? d.id : '',
        name: d.name,
        kind: d.kind === 'starter' ? 'starter' : undefined,
        format: normalizeDeckFormat(d.format ?? DEFAULT_GAME_FORMAT),
        ringBearerId: d.ringBearerId,
        oneRingId: d.oneRingId,
        startingCompanionIds: d.startingCompanionIds.map(String),
        freePeople: d.freePeople.map(String),
        shadow: d.shadow.map(String),
        siteIds: d.siteIds.map(String),
    };
}

export function createDecksRouter(): Router {
    const router = new Router({ prefix: '/api/decks' });

    router.get('/', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const decks = listDecksForUser(getDb(), user.id);
        c.status = 200;
        c.body = { decks };
    });

    router.get('/:id', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const id = String(c.params.id || '');
        const deck = getDeckForUser(getDb(), user.id, id);
        if (!deck) {
            c.status = 404;
            c.body = { error: 'NOT_FOUND' };
            return;
        }
        c.status = 200;
        c.body = { deck };
    });

    router.post('/', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const body = readBody(c);
        // Brouillons OK — validation stricte à la création de partie.
        const deck = asDeckConfig(body.deck ?? body);
        if (!deck) {
            c.status = 400;
            c.body = { error: 'INVALID_DECK' };
            return;
        }
        const saved = upsertDeckForUser(getDb(), user.id, deck);
        c.status = 201;
        c.body = { deck: saved };
    });

    router.put('/:id', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const id = String(c.params.id || '');
        const body = readBody(c);
        const deck = asDeckConfig(body.deck ?? body);
        if (!deck) {
            c.status = 400;
            c.body = { error: 'INVALID_DECK' };
            return;
        }
        const withId = { ...deck, id };
        const saved = upsertDeckForUser(getDb(), user.id, withId);
        c.status = 200;
        c.body = { deck: saved };
    });

    router.delete('/:id', (ctx) => {
        const c = ctx as KoaCtx;
        const user = requireUser(c);
        if (!user) return;
        const id = String(c.params.id || '');
        const ok = deleteDeckForUser(getDb(), user.id, id);
        if (!ok) {
            c.status = 404;
            c.body = { error: 'NOT_FOUND' };
            return;
        }
        c.status = 204;
        c.body = null;
    });

    return router;
}
