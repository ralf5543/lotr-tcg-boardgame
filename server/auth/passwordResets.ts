import type { Db } from '../db';
import {
    CODE_TTL_MS,
    RESEND_COOLDOWN_MS,
    codesMatch,
    generateVerificationCode,
    hashVerificationCode,
} from './pending';

export type PasswordResetRow = {
    email: string;
    code_hash: string;
    expires_at: string;
    last_sent_at: string;
    created_at: string;
};

export {
    CODE_TTL_MS,
    codesMatch,
    generateVerificationCode,
};

export function resetResendAllowed(row: PasswordResetRow): boolean {
    const last = Date.parse(row.last_sent_at);
    if (Number.isNaN(last)) return true;
    return Date.now() - last >= RESEND_COOLDOWN_MS;
}

export function resetIsExpired(row: PasswordResetRow): boolean {
    const exp = Date.parse(row.expires_at);
    if (Number.isNaN(exp)) return true;
    return Date.now() > exp;
}

export function findPasswordReset(
    db: Db,
    email: string
): PasswordResetRow | undefined {
    return db
        .prepare(
            'SELECT * FROM password_resets WHERE email = ? COLLATE NOCASE'
        )
        .get(email) as PasswordResetRow | undefined;
}

export function upsertPasswordReset(
    db: Db,
    email: string,
    code: string
): PasswordResetRow {
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + CODE_TTL_MS).toISOString();
    const codeHash = hashVerificationCode(code);

    db.prepare(
        `INSERT INTO password_resets
            (email, code_hash, expires_at, last_sent_at, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET
            code_hash = excluded.code_hash,
            expires_at = excluded.expires_at,
            last_sent_at = excluded.last_sent_at`
    ).run(email, codeHash, expiresAt, nowIso, nowIso);

    const row = findPasswordReset(db, email);
    if (!row) throw new Error('Password reset insert failed');
    return row;
}

export function deletePasswordReset(db: Db, email: string): void {
    db.prepare(
        'DELETE FROM password_resets WHERE email = ? COLLATE NOCASE'
    ).run(email);
}
