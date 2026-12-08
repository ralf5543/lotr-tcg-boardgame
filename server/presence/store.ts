import type { Db } from '../db';

/** Fenêtre « en ligne » (ms) — alignée client / serveur. */
export const ONLINE_WINDOW_MS = 90_000;

export function touchLastSeen(db: Db, userId: string, at = new Date()): void {
    db.prepare(`UPDATE users SET last_seen_at = ? WHERE id = ?`).run(
        at.toISOString(),
        userId
    );
}

export function isOnlineFromLastSeen(
    lastSeenAt: string | null | undefined,
    now = Date.now()
): boolean {
    if (!lastSeenAt) return false;
    const t = Date.parse(lastSeenAt);
    if (Number.isNaN(t)) return false;
    return now - t <= ONLINE_WINDOW_MS;
}
