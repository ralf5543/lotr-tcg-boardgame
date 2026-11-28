import { randomUUID } from 'node:crypto';
import type { DeckConfig } from '../../src/decks/types';
import type { Db } from '../db';

export type DeckRow = {
    id: string;
    user_id: string;
    name: string;
    payload: string;
    created_at: string;
    updated_at: string;
};

function parsePayload(raw: string): DeckConfig | null {
    try {
        const data = JSON.parse(raw) as DeckConfig;
        if (!data || typeof data !== 'object') return null;
        return data;
    } catch {
        return null;
    }
}

export function listDecksForUser(db: Db, userId: string): DeckConfig[] {
    const rows = db
        .prepare(
            `SELECT * FROM decks WHERE user_id = ? ORDER BY updated_at DESC`
        )
        .all(userId) as DeckRow[];
    return rows
        .map((row) => parsePayload(row.payload))
        .filter((d): d is DeckConfig => Boolean(d));
}

export function getDeckForUser(
    db: Db,
    userId: string,
    deckId: string
): DeckConfig | null {
    const row = db
        .prepare(`SELECT * FROM decks WHERE id = ? AND user_id = ?`)
        .get(deckId, userId) as DeckRow | undefined;
    if (!row) return null;
    return parsePayload(row.payload);
}

export function upsertDeckForUser(
    db: Db,
    userId: string,
    deck: DeckConfig
): DeckConfig {
    const now = new Date().toISOString();
    const id = deck.id?.trim() || `deck-${randomUUID()}`;
    const name = (deck.name || 'Sans nom').trim().slice(0, 120) || 'Sans nom';
    const stored: DeckConfig = { ...deck, id, name };
    const payload = JSON.stringify(stored);

    const existing = db
        .prepare(`SELECT id FROM decks WHERE id = ? AND user_id = ?`)
        .get(id, userId) as { id: string } | undefined;

    if (existing) {
        db.prepare(
            `UPDATE decks SET name = ?, payload = ?, updated_at = ? WHERE id = ? AND user_id = ?`
        ).run(name, payload, now, id, userId);
    } else {
        // Empêche d’écraser le deck d’un autre compte avec le même id.
        const other = db
            .prepare(`SELECT id FROM decks WHERE id = ?`)
            .get(id) as { id: string } | undefined;
        if (other) {
            const freshId = `deck-${randomUUID()}`;
            const fresh = { ...stored, id: freshId };
            db.prepare(
                `INSERT INTO decks (id, user_id, name, payload, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?)`
            ).run(
                freshId,
                userId,
                fresh.name,
                JSON.stringify(fresh),
                now,
                now
            );
            return fresh;
        }
        db.prepare(
            `INSERT INTO decks (id, user_id, name, payload, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)`
        ).run(id, userId, name, payload, now, now);
    }
    return stored;
}

export function deleteDeckForUser(
    db: Db,
    userId: string,
    deckId: string
): boolean {
    const info = db
        .prepare(`DELETE FROM decks WHERE id = ? AND user_id = ?`)
        .run(deckId, userId);
    return info.changes > 0;
}
