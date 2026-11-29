import type { DeckConfig } from './types';

/** Préfixe versionné des codes partageables (contenu deck, sans id serveur). */
export const DECK_CODE_PREFIX = 'LOTR1.';

export type DeckCodePayloadV1 = {
    v: 1;
    name: string;
    ringBearerId: string;
    oneRingId: string;
    startingCompanionIds: string[];
    freePeople: string[];
    shadow: string[];
    siteIds: string[];
};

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

function asStringArray(value: unknown): string[] | null {
    if (!Array.isArray(value)) return null;
    if (!value.every((item) => typeof item === 'string')) return null;
    return value.map(String);
}

function parsePayload(data: unknown): DeckCodePayloadV1 | null {
    if (!data || typeof data !== 'object') return null;
    const raw = data as Record<string, unknown>;
    if (raw.v !== 1) return null;
    if (typeof raw.name !== 'string') return null;
    if (typeof raw.ringBearerId !== 'string') return null;
    if (typeof raw.oneRingId !== 'string') return null;
    const startingCompanionIds = asStringArray(raw.startingCompanionIds);
    const freePeople = asStringArray(raw.freePeople);
    const shadow = asStringArray(raw.shadow);
    const siteIds = asStringArray(raw.siteIds);
    if (!startingCompanionIds || !freePeople || !shadow || !siteIds) {
        return null;
    }
    return {
        v: 1,
        name: raw.name.trim().slice(0, 120) || 'Sans nom',
        ringBearerId: raw.ringBearerId,
        oneRingId: raw.oneRingId,
        startingCompanionIds,
        freePeople,
        shadow,
        siteIds,
    };
}

/** Contenu partageable (sans id serveur). */
export function deckToSharePayload(deck: DeckConfig): DeckCodePayloadV1 {
    return {
        v: 1,
        name: deck.name,
        ringBearerId: deck.ringBearerId,
        oneRingId: deck.oneRingId,
        startingCompanionIds: [...deck.startingCompanionIds],
        freePeople: [...deck.freePeople],
        shadow: [...deck.shadow],
        siteIds: [...deck.siteIds],
    };
}

export function sharePayloadToDeck(
    payload: DeckCodePayloadV1,
    id = `deck-${Date.now()}`
): DeckConfig {
    return {
        id,
        name: payload.name,
        ringBearerId: payload.ringBearerId,
        oneRingId: payload.oneRingId,
        startingCompanionIds: [...payload.startingCompanionIds],
        freePeople: [...payload.freePeople],
        shadow: [...payload.shadow],
        siteIds: [...payload.siteIds],
    };
}

/** Encode un deck en code collable (presse-papiers / chat). */
export function encodeDeckCode(deck: DeckConfig): string {
    const json = JSON.stringify(deckToSharePayload(deck));
    const bytes = new TextEncoder().encode(json);
    return `${DECK_CODE_PREFIX}${bytesToBase64Url(bytes)}`;
}

/** Décode un code ; nouvel id local (à POSTer ensuite sur le compte). */
export function decodeDeckCode(code: string): DecodeDeckCodeResult {
    const trimmed = code.trim().replace(/\s+/g, '');
    if (!trimmed) return { ok: false, error: 'EMPTY' };
    if (!trimmed.startsWith(DECK_CODE_PREFIX)) {
        return { ok: false, error: 'BAD_PREFIX' };
    }
    const body = trimmed.slice(DECK_CODE_PREFIX.length);
    const bytes = base64UrlToBytes(body);
    if (!bytes) return { ok: false, error: 'BAD_ENCODING' };
    let parsed: unknown;
    try {
        parsed = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
        return { ok: false, error: 'BAD_ENCODING' };
    }
    const payload = parsePayload(parsed);
    if (!payload) return { ok: false, error: 'BAD_PAYLOAD' };
    return { ok: true, deck: sharePayloadToDeck(payload) };
}
