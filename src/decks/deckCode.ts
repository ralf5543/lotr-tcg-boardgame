import { DEFAULT_GAME_FORMAT } from './formatRules';
import type { DeckConfig } from './types';

/**
 * Préfixe des codes partageables.
 * Contenu = listing binaire (porteur, Anneau, départ, FP, Ombre, sites).
 * Pas de nom, pas de validation de règles — juste la liste minifiée.
 */
export const DECK_CODE_PREFIX = 'LOTR1.';

/** Nom local attribué à l’import (absent du code). */
export const IMPORTED_DECK_DEFAULT_NAME = 'Sans nom';

export type DecodeDeckCodeResult =
    | { ok: true; deck: DeckConfig }
    | { ok: false; error: 'EMPTY' | 'BAD_PREFIX' | 'BAD_ENCODING' | 'BAD_PAYLOAD' };

function bytesToBase64Url(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
        binary += String.fromCharCode(bytes[i]!);
    }
    const b64 =
        typeof btoa === 'function'
            ? btoa(binary)
            : Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(raw: string): Uint8Array | null {
    const padded = raw.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (padded.length % 4)) % 4;
    const b64 = padded + '='.repeat(padLen);
    try {
        if (typeof atob === 'function') {
            const binary = atob(b64);
            const out = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i += 1) {
                out[i] = binary.charCodeAt(i);
            }
            return out;
        }
        return new Uint8Array(Buffer.from(b64, 'base64'));
    } catch {
        return null;
    }
}

/** Regroupe les ids plats en (id, quantité), ordre de première apparition. */
export function idsToQtyEntries(ids: string[]): Array<[string, number]> {
    const order: string[] = [];
    const counts = new Map<string, number>();
    for (const id of ids) {
        if (!counts.has(id)) {
            order.push(id);
            counts.set(id, 0);
        }
        counts.set(id, (counts.get(id) || 0) + 1);
    }
    return order.map((id) => [id, counts.get(id)!]);
}

function expandQtyEntries(entries: Array<[string, number]>): string[] {
    const out: string[] = [];
    for (const [id, qty] of entries) {
        const n = Math.max(0, Math.min(255, qty | 0));
        for (let i = 0; i < n; i += 1) out.push(id);
    }
    return out;
}

class ByteWriter {
    private chunks: number[] = [];

    writeU8(n: number): void {
        this.chunks.push(n & 0xff);
    }

    writeU16(n: number): void {
        this.chunks.push((n >> 8) & 0xff, n & 0xff);
    }

    writeString(s: string): void {
        const bytes = new TextEncoder().encode(s);
        if (bytes.length > 255) {
            throw new Error('CARD_ID_TOO_LONG');
        }
        this.writeU8(bytes.length);
        for (let i = 0; i < bytes.length; i += 1) {
            this.chunks.push(bytes[i]!);
        }
    }

    toBytes(): Uint8Array {
        return new Uint8Array(this.chunks);
    }
}

class ByteReader {
    private offset = 0;
    private readonly bytes: Uint8Array;

    constructor(bytes: Uint8Array) {
        this.bytes = bytes;
    }

    get remaining(): number {
        return this.bytes.length - this.offset;
    }

    readU8(): number | null {
        if (this.offset >= this.bytes.length) return null;
        const v = this.bytes[this.offset]!;
        this.offset += 1;
        return v;
    }

    readU16(): number | null {
        if (this.offset + 1 >= this.bytes.length) return null;
        const v = (this.bytes[this.offset]! << 8) | this.bytes[this.offset + 1]!;
        this.offset += 2;
        return v;
    }

    readString(): string | null {
        const len = this.readU8();
        if (len === null) return null;
        if (this.offset + len > this.bytes.length) return null;
        const slice = this.bytes.subarray(this.offset, this.offset + len);
        this.offset += len;
        return new TextDecoder().decode(slice);
    }
}

/**
 * Layout binaire (après préfixe LOTR1.) :
 * - string ringBearerId
 * - string oneRingId
 * - u16 startingCount + strings
 * - u16 fpUniqueCount + (string id, u8 qty)…
 * - u16 shadowUniqueCount + (string id, u8 qty)…
 * - u16 siteCount + strings
 */
function encodeBinary(deck: DeckConfig): Uint8Array {
    const w = new ByteWriter();
    w.writeString(deck.ringBearerId || '');
    w.writeString(deck.oneRingId || '');

    const starters = deck.startingCompanionIds || [];
    w.writeU16(starters.length);
    for (const id of starters) w.writeString(id);

    const fp = idsToQtyEntries(deck.freePeople || []);
    w.writeU16(fp.length);
    for (const [id, qty] of fp) {
        w.writeString(id);
        w.writeU8(qty);
    }

    const shadow = idsToQtyEntries(deck.shadow || []);
    w.writeU16(shadow.length);
    for (const [id, qty] of shadow) {
        w.writeString(id);
        w.writeU8(qty);
    }

    const sites = deck.siteIds || [];
    w.writeU16(sites.length);
    for (const id of sites) w.writeString(id);

    return w.toBytes();
}

function decodeBinary(bytes: Uint8Array): DeckConfig | null {
    const r = new ByteReader(bytes);
    const ringBearerId = r.readString();
    const oneRingId = r.readString();
    if (ringBearerId === null || oneRingId === null) return null;

    const startingCount = r.readU16();
    if (startingCount === null) return null;
    const startingCompanionIds: string[] = [];
    for (let i = 0; i < startingCount; i += 1) {
        const id = r.readString();
        if (id === null) return null;
        startingCompanionIds.push(id);
    }

    const fpCount = r.readU16();
    if (fpCount === null) return null;
    const fpEntries: Array<[string, number]> = [];
    for (let i = 0; i < fpCount; i += 1) {
        const id = r.readString();
        const qty = r.readU8();
        if (id === null || qty === null) return null;
        fpEntries.push([id, qty]);
    }

    const shadowCount = r.readU16();
    if (shadowCount === null) return null;
    const shadowEntries: Array<[string, number]> = [];
    for (let i = 0; i < shadowCount; i += 1) {
        const id = r.readString();
        const qty = r.readU8();
        if (id === null || qty === null) return null;
        shadowEntries.push([id, qty]);
    }

    const siteCount = r.readU16();
    if (siteCount === null) return null;
    const siteIds: string[] = [];
    for (let i = 0; i < siteCount; i += 1) {
        const id = r.readString();
        if (id === null) return null;
        siteIds.push(id);
    }

    if (r.remaining !== 0) return null;

    return {
        id: `deck-${Date.now()}`,
        name: IMPORTED_DECK_DEFAULT_NAME,
        format: DEFAULT_GAME_FORMAT,
        ringBearerId,
        oneRingId,
        startingCompanionIds,
        freePeople: expandQtyEntries(fpEntries),
        shadow: expandQtyEntries(shadowEntries),
        siteIds,
    };
}

/** Encode un deck en code collable (presse-papiers / chat). */
export function encodeDeckCode(deck: DeckConfig): string {
    return `${DECK_CODE_PREFIX}${bytesToBase64Url(encodeBinary(deck))}`;
}

/** Décode un code ; nouvel id local (à POSTer ensuite sur le compte). */
export function decodeDeckCode(code: string): DecodeDeckCodeResult {
    const trimmed = code.trim().replace(/\s+/g, '');
    if (!trimmed) return { ok: false, error: 'EMPTY' };
    if (!trimmed.startsWith(DECK_CODE_PREFIX)) {
        return { ok: false, error: 'BAD_PREFIX' };
    }
    const body = trimmed.slice(DECK_CODE_PREFIX.length);
    if (!body) return { ok: false, error: 'BAD_ENCODING' };
    const bytes = base64UrlToBytes(body);
    if (!bytes) return { ok: false, error: 'BAD_ENCODING' };
    const deck = decodeBinary(bytes);
    if (!deck) return { ok: false, error: 'BAD_PAYLOAD' };
    return { ok: true, deck };
}
