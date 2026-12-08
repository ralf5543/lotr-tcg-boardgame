import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export type Db = Database.Database;

let dbSingleton: Db | null = null;

/** Chemin BDD : `LOTR_DB_PATH` ou `data/lotr.sqlite` à la racine du repo. */
export function resolveDbPath(): string {
    const fromEnv = process.env.LOTR_DB_PATH?.trim();
    if (fromEnv) return path.resolve(fromEnv);
    return path.resolve(process.cwd(), 'data', 'lotr.sqlite');
}

export function openDb(dbPath = resolveDbPath()): Db {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    migrate(db);
    return db;
}

export function getDb(): Db {
    if (!dbSingleton) {
        dbSingleton = openDb();
    }
    return dbSingleton;
}

/** Tests : BDD isolée (fichier ou `:memory:`). */
export function resetDbForTests(dbPath: string): Db {
    if (dbSingleton) {
        try {
            dbSingleton.close();
        } catch {
            /* ignore */
        }
        dbSingleton = null;
    }
    if (dbPath !== ':memory:' && fs.existsSync(dbPath)) {
        fs.unlinkSync(dbPath);
    }
    dbSingleton = openDb(dbPath);
    return dbSingleton;
}

function columnExists(db: Db, table: string, column: string): boolean {
    const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
        name: string;
    }>;
    return rows.some((row) => row.name === column);
}

function migrate(db: Db): void {
    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL COLLATE NOCASE,
            password_hash TEXT,
            google_id TEXT,
            display_name TEXT NOT NULL DEFAULT '',
            avatar_id TEXT NOT NULL DEFAULT '',
            email_verified INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique
            ON users (email COLLATE NOCASE);

        CREATE UNIQUE INDEX IF NOT EXISTS users_google_id_unique
            ON users (google_id)
            WHERE google_id IS NOT NULL;

        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS sessions_user_id
            ON sessions (user_id);

        CREATE INDEX IF NOT EXISTS sessions_expires_at
            ON sessions (expires_at);

        CREATE TABLE IF NOT EXISTS decks (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            payload TEXT NOT NULL,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS decks_user_id
            ON decks (user_id);

        CREATE TABLE IF NOT EXISTS pending_registrations (
            email TEXT PRIMARY KEY COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            display_name TEXT NOT NULL DEFAULT '',
            avatar_id TEXT NOT NULL DEFAULT '',
            code_hash TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            last_sent_at TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS password_resets (
            email TEXT PRIMARY KEY COLLATE NOCASE,
            code_hash TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            last_sent_at TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS friendships (
            id TEXT PRIMARY KEY,
            requester_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            addressee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            status TEXT NOT NULL CHECK (status IN ('pending', 'accepted')),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            UNIQUE (requester_id, addressee_id)
        );

        CREATE INDEX IF NOT EXISTS friendships_requester_id
            ON friendships (requester_id);

        CREATE INDEX IF NOT EXISTS friendships_addressee_id
            ON friendships (addressee_id);

        CREATE INDEX IF NOT EXISTS friendships_status
            ON friendships (status);

        CREATE TABLE IF NOT EXISTS direct_messages (
            id TEXT PRIMARY KEY,
            sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            body TEXT NOT NULL,
            created_at TEXT NOT NULL,
            read_at TEXT
        );

        CREATE INDEX IF NOT EXISTS direct_messages_recipient_read
            ON direct_messages (recipient_id, read_at);

        CREATE INDEX IF NOT EXISTS direct_messages_thread
            ON direct_messages (sender_id, recipient_id, created_at);
    `);

    // Comptes déjà créés avant l’étape 9 : considérés vérifiés.
    if (!columnExists(db, 'users', 'email_verified')) {
        db.exec(
            `ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1`
        );
    }

    if (!columnExists(db, 'users', 'last_seen_at')) {
        db.exec(`ALTER TABLE users ADD COLUMN last_seen_at TEXT`);
    }
}
