import { randomUUID } from 'node:crypto';
import type { Db } from '../db';
import { findFriendshipBetween } from '../contacts/store';

export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_MESSAGES_PAGE = 100;

export type DirectMessageRow = {
    id: string;
    sender_id: string;
    recipient_id: string;
    body: string;
    created_at: string;
    read_at: string | null;
};

export type DirectMessagePublic = {
    id: string;
    senderId: string;
    recipientId: string;
    body: string;
    createdAt: string;
    readAt: string | null;
};

function toPublic(row: DirectMessageRow): DirectMessagePublic {
    return {
        id: row.id,
        senderId: row.sender_id,
        recipientId: row.recipient_id,
        body: row.body,
        createdAt: row.created_at,
        readAt: row.read_at,
    };
}

export function areAcceptedFriends(
    db: Db,
    userA: string,
    userB: string
): boolean {
    const row = findFriendshipBetween(db, userA, userB);
    return Boolean(row && row.status === 'accepted');
}

export function countUnreadFromSender(
    db: Db,
    recipientId: string,
    senderId: string
): number {
    const row = db
        .prepare(
            `SELECT COUNT(*) AS n FROM direct_messages
             WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL`
        )
        .get(recipientId, senderId) as { n: number };
    return Number(row?.n || 0);
}

export function countTotalUnread(db: Db, recipientId: string): number {
    const row = db
        .prepare(
            `SELECT COUNT(*) AS n FROM direct_messages
             WHERE recipient_id = ? AND read_at IS NULL`
        )
        .get(recipientId) as { n: number };
    return Number(row?.n || 0);
}

export type SendMessageResult =
    | { ok: true; message: DirectMessagePublic }
    | {
          ok: false;
          error: 'NOT_FRIENDS' | 'EMPTY' | 'TOO_LONG' | 'SELF';
      };

export function sendDirectMessage(
    db: Db,
    senderId: string,
    recipientId: string,
    rawBody: string
): SendMessageResult {
    if (senderId === recipientId) return { ok: false, error: 'SELF' };
    if (!areAcceptedFriends(db, senderId, recipientId)) {
        return { ok: false, error: 'NOT_FRIENDS' };
    }
    const body = rawBody.replace(/\s+/g, ' ').trim();
    if (!body) return { ok: false, error: 'EMPTY' };
    if (body.length > MAX_MESSAGE_LENGTH) return { ok: false, error: 'TOO_LONG' };

    const now = new Date().toISOString();
    const id = randomUUID();
    db.prepare(
        `INSERT INTO direct_messages
            (id, sender_id, recipient_id, body, created_at, read_at)
         VALUES (?, ?, ?, ?, ?, NULL)`
    ).run(id, senderId, recipientId, body, now);

    return {
        ok: true,
        message: {
            id,
            senderId,
            recipientId,
            body,
            createdAt: now,
            readAt: null,
        },
    };
}

export type ListMessagesResult =
    | { ok: true; messages: DirectMessagePublic[] }
    | { ok: false; error: 'NOT_FRIENDS' };

export function listDirectMessages(
    db: Db,
    userId: string,
    otherUserId: string,
    limit = MAX_MESSAGES_PAGE
): ListMessagesResult {
    if (!areAcceptedFriends(db, userId, otherUserId)) {
        return { ok: false, error: 'NOT_FRIENDS' };
    }
    const take = Math.min(Math.max(1, limit), MAX_MESSAGES_PAGE);
    const rows = db
        .prepare(
            `SELECT * FROM direct_messages
             WHERE (sender_id = ? AND recipient_id = ?)
                OR (sender_id = ? AND recipient_id = ?)
             ORDER BY created_at ASC
             LIMIT ?`
        )
        .all(userId, otherUserId, otherUserId, userId, take) as DirectMessageRow[];

    return { ok: true, messages: rows.map(toPublic) };
}

export type MarkReadResult =
    | { ok: true; marked: number }
    | { ok: false; error: 'NOT_FRIENDS' };

export function markMessagesRead(
    db: Db,
    readerId: string,
    otherUserId: string
): MarkReadResult {
    if (!areAcceptedFriends(db, readerId, otherUserId)) {
        return { ok: false, error: 'NOT_FRIENDS' };
    }
    const now = new Date().toISOString();
    const info = db
        .prepare(
            `UPDATE direct_messages
             SET read_at = ?
             WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL`
        )
        .run(now, readerId, otherUserId);
    return { ok: true, marked: Number(info.changes || 0) };
}
