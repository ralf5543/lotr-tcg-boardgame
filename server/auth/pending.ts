import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import type { Db } from '../db';

export const CODE_TTL_MS = 15 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;

export type PendingRegistration = {
    email: string;
    password_hash: string;
    display_name: string;
    avatar_id: string;
    code_hash: string;
    expires_at: string;
    last_sent_at: string;
    created_at: string;
};

export function generateVerificationCode(): string {
    return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashVerificationCode(code: string): string {
    return createHash('sha256').update(code.trim()).digest('hex');
}

export function codesMatch(code: string, codeHash: string): boolean {
    const a = Buffer.from(hashVerificationCode(code), 'utf8');
    const b = Buffer.from(codeHash, 'utf8');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
}

export function findPendingByEmail(
    db: Db,
    email: string
): PendingRegistration | undefined {
    return db
        .prepare(
            'SELECT * FROM pending_registrations WHERE email = ? COLLATE NOCASE'
        )
        .get(email) as PendingRegistration | undefined;
}

export function upsertPendingRegistration(
    db: Db,
    input: {
        email: string;
        passwordHash: string;
        displayName: string;
        avatarId: string;
        code: string;
    }
): PendingRegistration {
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + CODE_TTL_MS).toISOString();
    const codeHash = hashVerificationCode(input.code);
    const displayName = input.displayName.trim().slice(0, 24);
    const avatarId = input.avatarId.trim().slice(0, 64);

    db.prepare(
        `INSERT INTO pending_registrations
            (email, password_hash, display_name, avatar_id, code_hash, expires_at, last_sent_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
            password_hash = excluded.password_hash,
            display_name = excluded.display_name,
            avatar_id = excluded.avatar_id,
            code_hash = excluded.code_hash,
            expires_at = excluded.expires_at,
            last_sent_at = excluded.last_sent_at`
    ).run(
        input.email,
        input.passwordHash,
        displayName,
        avatarId,
        codeHash,
        expiresAt,
        nowIso,
        nowIso
    );

    const row = findPendingByEmail(db, input.email);
    if (!row) throw new Error('Pending insert failed');
    return row;
}

/** Rafraîchit uniquement le code (renvoi) — conserve MDP / profil. */
export function refreshPendingCode(
    db: Db,
    email: string,
    code: string
): PendingRegistration {
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + CODE_TTL_MS).toISOString();
    const codeHash = hashVerificationCode(code);

    const result = db
        .prepare(
            `UPDATE pending_registrations
             SET code_hash = ?, expires_at = ?, last_sent_at = ?
             WHERE email = ? COLLATE NOCASE`
        )
        .run(codeHash, expiresAt, nowIso, email);

    if (result.changes === 0) {
        throw new Error('PENDING_NOT_FOUND');
    }
    const row = findPendingByEmail(db, email);
    if (!row) throw new Error('PENDING_NOT_FOUND');
    return row;
}

export function deletePending(db: Db, email: string): void {
    db.prepare(
        'DELETE FROM pending_registrations WHERE email = ? COLLATE NOCASE'
    ).run(email);
}

export function pendingResendAllowed(
    pending: PendingRegistration
): boolean {
    const last = Date.parse(pending.last_sent_at);
    if (Number.isNaN(last)) return true;
    return Date.now() - last >= RESEND_COOLDOWN_MS;
}

export function pendingIsExpired(pending: PendingRegistration): boolean {
    const exp = Date.parse(pending.expires_at);
    if (Number.isNaN(exp)) return true;
    return Date.now() > exp;
}
