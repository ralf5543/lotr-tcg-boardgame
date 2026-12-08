import { randomUUID } from 'node:crypto';
import type { Db } from '../db';

export type UserRow = {
    id: string;
    email: string;
    password_hash: string | null;
    google_id: string | null;
    display_name: string;
    avatar_id: string;
    /** 1 = vérifié (Google / comptes legacy / après code). */
    email_verified: number;
    /** ISO — dernière activité client (présence). */
    last_seen_at: string | null;
    created_at: string;
    updated_at: string;
};

export type PublicUser = {
    id: string;
    email: string;
    displayName: string;
    avatarId: string;
    /** false = compte Google seul (pas de MDP à changer). */
    hasPassword: boolean;
};

export function toPublicUser(row: UserRow): PublicUser {
    return {
        id: row.id,
        email: row.email,
        displayName: row.display_name,
        avatarId: row.avatar_id,
        hasPassword: Boolean(row.password_hash),
    };
}

export function normalizeEmail(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const email = raw.trim().toLowerCase();
    if (!email || email.length > 254) return null;
    // Basique : doit contenir un @ avec un domaine.
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return email;
}

export function findUserByEmail(db: Db, email: string): UserRow | undefined {
    return db
        .prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE')
        .get(email) as UserRow | undefined;
}

export function findUserById(db: Db, id: string): UserRow | undefined {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
        | UserRow
        | undefined;
}

export function findUserByGoogleId(
    db: Db,
    googleId: string
): UserRow | undefined {
    return db
        .prepare('SELECT * FROM users WHERE google_id = ?')
        .get(googleId) as UserRow | undefined;
}

export function createUserWithPassword(
    db: Db,
    input: {
        email: string;
        passwordHash: string;
        displayName?: string;
        avatarId?: string;
    }
): UserRow {
    const now = new Date().toISOString();
    const id = randomUUID();
    const displayName = (input.displayName || '').trim().slice(0, 24);
    const avatarId = (input.avatarId || '').trim().slice(0, 64);

    db.prepare(
        `INSERT INTO users
            (id, email, password_hash, google_id, display_name, avatar_id, email_verified, created_at, updated_at)
         VALUES (?, ?, ?, NULL, ?, ?, 1, ?, ?)`
    ).run(
        id,
        input.email,
        input.passwordHash,
        displayName,
        avatarId,
        now,
        now
    );

    const row = findUserById(db, id);
    if (!row) throw new Error('User insert failed');
    return row;
}

export function createUserWithGoogle(
    db: Db,
    input: {
        email: string;
        googleId: string;
        displayName?: string;
        avatarId?: string;
    }
): UserRow {
    const now = new Date().toISOString();
    const id = randomUUID();
    const displayName = (input.displayName || '').trim().slice(0, 24);
    const avatarId = (input.avatarId || '').trim().slice(0, 64);

    db.prepare(
        `INSERT INTO users
            (id, email, password_hash, google_id, display_name, avatar_id, email_verified, created_at, updated_at)
         VALUES (?, ?, NULL, ?, ?, ?, 1, ?, ?)`
    ).run(
        id,
        input.email,
        input.googleId,
        displayName,
        avatarId,
        now,
        now
    );

    const row = findUserById(db, id);
    if (!row) throw new Error('User insert failed');
    return row;
}

export function updateUserProfile(
    db: Db,
    userId: string,
    input: { displayName: string; avatarId: string }
): UserRow {
    const now = new Date().toISOString();
    const displayName = input.displayName.trim().slice(0, 24);
    const avatarId = input.avatarId.trim().slice(0, 64);
    db.prepare(
        `UPDATE users
         SET display_name = ?, avatar_id = ?, updated_at = ?
         WHERE id = ?`
    ).run(displayName, avatarId, now, userId);
    const row = findUserById(db, userId);
    if (!row) throw new Error('User update failed');
    return row;
}

export function updateUserPassword(
    db: Db,
    userId: string,
    passwordHash: string
): UserRow {
    const now = new Date().toISOString();
    db.prepare(
        `UPDATE users
         SET password_hash = ?, updated_at = ?
         WHERE id = ?`
    ).run(passwordHash, now, userId);
    const row = findUserById(db, userId);
    if (!row) throw new Error('User update failed');
    return row;
}

/** Lie un compte e-mail existant à Google (même adresse). */
export function linkGoogleId(
    db: Db,
    userId: string,
    googleId: string
): UserRow {
    const now = new Date().toISOString();
    db.prepare(
        `UPDATE users
         SET google_id = ?, updated_at = ?
         WHERE id = ?`
    ).run(googleId, now, userId);
    const row = findUserById(db, userId);
    if (!row) throw new Error('User update failed');
    return row;
}

/**
 * Connexion / inscription Google : retrouve par google_id, sinon e-mail
 * (lie le compte), sinon crée.
 */
export function upsertGoogleUser(
    db: Db,
    input: {
        email: string;
        googleId: string;
        displayName?: string;
    }
): UserRow {
    const byGoogle = findUserByGoogleId(db, input.googleId);
    if (byGoogle) return byGoogle;

    const byEmail = findUserByEmail(db, input.email);
    if (byEmail) {
        if (byEmail.google_id && byEmail.google_id !== input.googleId) {
            throw new Error('EMAIL_LINKED_OTHER_GOOGLE');
        }
        return linkGoogleId(db, byEmail.id, input.googleId);
    }

    return createUserWithGoogle(db, {
        email: input.email,
        googleId: input.googleId,
        displayName: input.displayName,
    });
}
