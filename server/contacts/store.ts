import { randomUUID } from 'node:crypto';
import type { Db } from '../db';
import { findUserById, type UserRow } from '../auth/users';
import { isOnlineFromLastSeen } from '../presence/store';

export type FriendshipStatus = 'pending' | 'accepted';

export type FriendshipRow = {
    id: string;
    requester_id: string;
    addressee_id: string;
    status: FriendshipStatus;
    created_at: string;
    updated_at: string;
};

/** Profil visible dans une liste de contacts (pas l’e-mail). */
export type ContactPublic = {
    id: string;
    displayName: string;
    avatarId: string;
    /** Uniquement renseigné pour les contacts acceptés. */
    online?: boolean;
    unreadCount?: number;
};

export type ContactsList = {
    accepted: ContactPublic[];
    pendingIncoming: ContactPublic[];
    pendingOutgoing: ContactPublic[];
    /** Total non lus (tous contacts). */
    totalUnread: number;
};

function toContactPublic(row: UserRow): ContactPublic {
    return {
        id: row.id,
        displayName: row.display_name,
        avatarId: row.avatar_id,
    };
}

export function findFriendshipBetween(
    db: Db,
    userA: string,
    userB: string
): FriendshipRow | undefined {
    return db
        .prepare(
            `SELECT * FROM friendships
             WHERE (requester_id = ? AND addressee_id = ?)
                OR (requester_id = ? AND addressee_id = ?)`
        )
        .get(userA, userB, userB, userA) as FriendshipRow | undefined;
}

function findFriendshipById(
    db: Db,
    id: string
): FriendshipRow | undefined {
    return db.prepare('SELECT * FROM friendships WHERE id = ?').get(id) as
        | FriendshipRow
        | undefined;
}

function countUnreadFromSender(
    db: Db,
    recipientId: string,
    senderId: string
): number {
    const row = db
        .prepare(
            `SELECT COUNT(*) AS n FROM direct_messages
             WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL`
        )
        .get(recipientId, senderId) as { n: number } | undefined;
    return Number(row?.n || 0);
}

function countTotalUnread(db: Db, recipientId: string): number {
    const row = db
        .prepare(
            `SELECT COUNT(*) AS n FROM direct_messages
             WHERE recipient_id = ? AND read_at IS NULL`
        )
        .get(recipientId) as { n: number } | undefined;
    return Number(row?.n || 0);
}

export function listContactsForUser(db: Db, userId: string): ContactsList {
    const rows = db
        .prepare(
            `SELECT * FROM friendships
             WHERE requester_id = ? OR addressee_id = ?`
        )
        .all(userId, userId) as FriendshipRow[];

    const accepted: ContactPublic[] = [];
    const pendingIncoming: ContactPublic[] = [];
    const pendingOutgoing: ContactPublic[] = [];

    for (const row of rows) {
        const otherId =
            row.requester_id === userId ? row.addressee_id : row.requester_id;
        const other = findUserById(db, otherId);
        if (!other) continue;
        const contact = toContactPublic(other);
        if (row.status === 'accepted') {
            contact.online = isOnlineFromLastSeen(other.last_seen_at);
            contact.unreadCount = countUnreadFromSender(db, userId, otherId);
            accepted.push(contact);
        } else if (row.requester_id === userId) {
            pendingOutgoing.push(contact);
        } else {
            pendingIncoming.push(contact);
        }
    }

    const byName = (a: ContactPublic, b: ContactPublic) =>
        a.displayName.localeCompare(b.displayName, undefined, {
            sensitivity: 'base',
        });
    accepted.sort(byName);
    pendingIncoming.sort(byName);
    pendingOutgoing.sort(byName);

    return {
        accepted,
        pendingIncoming,
        pendingOutgoing,
        totalUnread: countTotalUnread(db, userId),
    };
}

export type RequestContactResult =
    | { ok: true; contact: ContactPublic }
    | {
          ok: false;
          error:
              | 'INVALID_EMAIL'
              | 'NOT_FOUND'
              | 'SELF'
              | 'ALREADY_FRIENDS'
              | 'ALREADY_PENDING'
              | 'ALREADY_PENDING_THEM';
      };

export function requestContactByEmail(
    db: Db,
    requesterId: string,
    targetEmail: string
): RequestContactResult {
    const target = db
        .prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE')
        .get(targetEmail) as UserRow | undefined;
    if (!target) return { ok: false, error: 'NOT_FOUND' };
    if (target.id === requesterId) return { ok: false, error: 'SELF' };

    const existing = findFriendshipBetween(db, requesterId, target.id);
    if (existing) {
        if (existing.status === 'accepted') {
            return { ok: false, error: 'ALREADY_FRIENDS' };
        }
        if (existing.requester_id === requesterId) {
            return { ok: false, error: 'ALREADY_PENDING' };
        }
        return { ok: false, error: 'ALREADY_PENDING_THEM' };
    }

    const now = new Date().toISOString();
    const id = randomUUID();
    db.prepare(
        `INSERT INTO friendships
            (id, requester_id, addressee_id, status, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', ?, ?)`
    ).run(id, requesterId, target.id, now, now);

    return { ok: true, contact: toContactPublic(target) };
}

export type RespondContactResult =
    | { ok: true; contact: ContactPublic }
    | {
          ok: false;
          error: 'NOT_FOUND' | 'NOT_PENDING' | 'FORBIDDEN';
      };

/** Accepte une demande entrante venant de `fromUserId`. */
export function acceptContactRequest(
    db: Db,
    addresseeId: string,
    fromUserId: string
): RespondContactResult {
    const row = findFriendshipBetween(db, addresseeId, fromUserId);
    if (!row) return { ok: false, error: 'NOT_FOUND' };
    if (row.addressee_id !== addresseeId || row.requester_id !== fromUserId) {
        return { ok: false, error: 'FORBIDDEN' };
    }
    if (row.status !== 'pending') return { ok: false, error: 'NOT_PENDING' };

    const now = new Date().toISOString();
    db.prepare(
        `UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?`
    ).run(now, row.id);

    const other = findUserById(db, fromUserId);
    if (!other) return { ok: false, error: 'NOT_FOUND' };
    return { ok: true, contact: toContactPublic(other) };
}

/** Refuse / annule une demande pending (entrant ou sortant). */
export function declineOrCancelContactRequest(
    db: Db,
    userId: string,
    otherUserId: string
): RespondContactResult {
    const row = findFriendshipBetween(db, userId, otherUserId);
    if (!row) return { ok: false, error: 'NOT_FOUND' };
    if (row.status !== 'pending') return { ok: false, error: 'NOT_PENDING' };
    if (row.requester_id !== userId && row.addressee_id !== userId) {
        return { ok: false, error: 'FORBIDDEN' };
    }

    const other =
        row.requester_id === userId ? row.addressee_id : row.requester_id;
    const otherUser = findUserById(db, other);
    db.prepare('DELETE FROM friendships WHERE id = ?').run(row.id);
    if (!otherUser) return { ok: false, error: 'NOT_FOUND' };
    return { ok: true, contact: toContactPublic(otherUser) };
}

export type RemoveContactResult =
    | { ok: true }
    | { ok: false; error: 'NOT_FOUND' | 'NOT_FRIENDS' };

/** Retire une amitié acceptée (bilatéral). */
export function removeAcceptedContact(
    db: Db,
    userId: string,
    otherUserId: string
): RemoveContactResult {
    const row = findFriendshipBetween(db, userId, otherUserId);
    if (!row) return { ok: false, error: 'NOT_FOUND' };
    if (row.status !== 'accepted') return { ok: false, error: 'NOT_FRIENDS' };
    db.prepare('DELETE FROM friendships WHERE id = ?').run(row.id);
    return { ok: true };
}

/** Exposé pour tests / debug. */
export function getFriendshipForTests(
    db: Db,
    id: string
): FriendshipRow | undefined {
    return findFriendshipById(db, id);
}
