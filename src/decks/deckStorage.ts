import fumeurs from '../game/decks/fumeurs-gollum-threats.json';
import gondorUruks from '../game/decks/gondor-uruks.json';
import hobbitsIsengard from '../game/decks/deck-1793794343693.json';
import hobbitsNazgul from '../game/decks/deck-1793993637649.json';
import rangersMumaks from '../game/decks/deck-1794768991010.json';
import { decodeDeckCode, encodeDeckCode } from './deckCode';
import {
    DEFAULT_GAME_FORMAT,
    normalizeDeckFormat,
} from './formatRules';
import { defaultRingSetup } from './formatDefaults';
import { rememberCreatedDeck } from './playMemory';
import type { DeckConfig, SelectedDecks } from './types';

/** Ancienne clé contenu decks — nettoyée au profit des fichiers JSON. */
const LEGACY_DECKS_KEY = 'lotr.decks';
const SELECTED_KEY = 'lotr.selectedDecks';

export const SEED_DECK_FUMEURS_ID = 'fumeurs-gollum-threats';
export const SEED_DECK_GONDOR_ID = 'gondor-uruks';
export const SEED_DECK_HOBBITS_ISENGARD_ID = 'deck-1793794343693';
/** Deck playtest en cours (hobbits / Nazgûl) — défaut historique. */
export const PLAYTEST_DECK_HOBBITS_ID = 'deck-1793993637649';
export const SEED_DECK_RANGERS_MUMAKS_ID = 'deck-1794768991010';

/** Compte (SQLite) vs fichiers JSON locaux (Vite `/api/dev-decks`, DEV only). */
export type DeckSource = 'account' | 'local';

const ACCOUNT_API = '/api/decks';
const LOCAL_DEV_API = '/api/dev-decks';

const LEGACY_SELECTED_IDS: Record<string, string> = {
    'seed-fumeurs-gollum': SEED_DECK_FUMEURS_ID,
    'seed-gondor-uruks': SEED_DECK_GONDOR_ID,
};

/**
 * Vite injecte `import.meta.env` ; sous Node (tsx / serveur) il n’existe pas.
 */
function isViteDevClient(): boolean {
    const env = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
    return Boolean(env?.DEV);
}

let accountCache: DeckConfig[] | null = null;
let localCache: DeckConfig[] | null = null;

function cloneDeck(raw: DeckConfig, id?: string, name?: string): DeckConfig {
    return {
        ...raw,
        id: id ?? raw.id,
        name: name ?? raw.name,
        format: normalizeDeckFormat(raw.format),
        startingCompanionIds: [...(raw.startingCompanionIds || [])],
        freePeople: [...(raw.freePeople || [])],
        shadow: [...(raw.shadow || [])],
        siteIds: [...(raw.siteIds || [])],
    };
}

/**
 * Decks JSON du repo — tests, fallback serveur, liste locale DEV.
 * Plus d’amorçage auto sur les comptes.
 */
export function getSeedDecks(): DeckConfig[] {
    return [
        cloneDeck(
            fumeurs as DeckConfig,
            SEED_DECK_FUMEURS_ID,
            'Fumeurs / Gollum (témoin)'
        ),
        cloneDeck(
            gondorUruks as DeckConfig,
            SEED_DECK_GONDOR_ID,
            'Gondor / Ourouks (témoin)'
        ),
        cloneDeck(
            hobbitsIsengard as DeckConfig,
            SEED_DECK_HOBBITS_ISENGARD_ID,
            'Hobbits résistants / Hommes Isengard'
        ),
        cloneDeck(
            hobbitsNazgul as DeckConfig,
            PLAYTEST_DECK_HOBBITS_ID,
            'Hobbits qui tachent / Nazgûl possessions'
        ),
        cloneDeck(
            rangersMumaks as DeckConfig,
            SEED_DECK_RANGERS_MUMAKS_ID,
            'Rôdeurs divers / Mumaks'
        ),
    ];
}

function clearLegacyStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
        localStorage.removeItem(LEGACY_DECKS_KEY);
    } catch {
        /* ignore */
    }
}

function mapLegacyId(id: string): string {
    return LEGACY_SELECTED_IDS[id] || id;
}

function apiBase(source: DeckSource): string {
    return source === 'local' ? LOCAL_DEV_API : ACCOUNT_API;
}

async function apiJson<T>(
    path: string,
    init?: RequestInit
): Promise<T> {
    const res = await fetch(path, {
        credentials: 'include',
        ...init,
        headers: {
            ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
            ...init?.headers,
        },
    });
    if (res.status === 204) {
        return undefined as T;
    }
    const text = await res.text();
    let body: unknown = null;
    if (text) {
        try {
            body = JSON.parse(text) as unknown;
        } catch {
            body = { error: text };
        }
    }
    if (!res.ok) {
        const err =
            body &&
            typeof body === 'object' &&
            'error' in body &&
            typeof (body as { error: unknown }).error === 'string'
                ? (body as { error: string }).error
                : `HTTP ${res.status}`;
        throw new Error(err);
    }
    return body as T;
}

function emptyDeckStub(name: string): DeckConfig {
    return {
        id: `deck-${Date.now()}`,
        name,
        format: DEFAULT_GAME_FORMAT,
        ...defaultRingSetup(DEFAULT_GAME_FORMAT),
        startingCompanionIds: [],
        freePeople: [],
        shadow: [],
        siteIds: [],
    };
}

function cacheFor(source: DeckSource): DeckConfig[] | null {
    return source === 'local' ? localCache : accountCache;
}

function setCache(source: DeckSource, decks: DeckConfig[]): void {
    if (source === 'local') localCache = decks;
    else accountCache = decks;
}

function upsertInCache(source: DeckSource, deck: DeckConfig): void {
    const prev = cacheFor(source) ?? [];
    const index = prev.findIndex((d) => d.id === deck.id);
    const next = [...prev];
    if (index >= 0) next[index] = deck;
    else next.push(deck);
    setCache(source, next);
}

/** POST body : compte = `{ deck }` ; local DEV = deck brut. */
function postBody(source: DeckSource, deck: DeckConfig): string {
    return JSON.stringify(source === 'local' ? deck : { deck });
}

/** Liste des decks du compte (DEV + prod). */
export async function listDecks(): Promise<DeckConfig[]> {
    clearLegacyStorage();
    const data = await apiJson<{ decks: DeckConfig[] }>(ACCOUNT_API);
    const decks = data.decks.map((d) => cloneDeck(d));
    accountCache = decks;
    return decks;
}

/**
 * Fichiers JSON locaux (`src/game/decks/`) — uniquement en client Vite DEV.
 * Utilisables en plus des decks compte pour les tests.
 */
export async function listLocalDevDecks(): Promise<DeckConfig[]> {
    if (!isViteDevClient()) {
        localCache = [];
        return [];
    }
    const data = await apiJson<{ decks: DeckConfig[] }>(LOCAL_DEV_API);
    const decks = data.decks.map((d) => cloneDeck(d));
    localCache = decks;
    return decks;
}

export function resolveDeckSource(
    id: string,
    accountDecks: DeckConfig[],
    localDecks: DeckConfig[]
): DeckSource | null {
    if (accountDecks.some((d) => d.id === id)) return 'account';
    if (localDecks.some((d) => d.id === id)) return 'local';
    return null;
}

export async function getDeckById(
    id: string
): Promise<DeckConfig | undefined> {
    const account = accountCache ?? (await listDecks().catch(() => []));
    const fromAccount = account.find((d) => d.id === id);
    if (fromAccount) return fromAccount;
    if (isViteDevClient()) {
        const local =
            localCache ?? (await listLocalDevDecks().catch(() => []));
        return local.find((d) => d.id === id);
    }
    return undefined;
}

export async function saveDeck(
    deck: DeckConfig,
    source: DeckSource = 'account'
): Promise<void> {
    if (source === 'local' && !isViteDevClient()) {
        throw new Error('LOCAL_DEV_ONLY');
    }
    const saved = await apiJson<{ deck: DeckConfig }>(
        `${apiBase(source)}/${encodeURIComponent(deck.id)}`,
        {
            method: 'PUT',
            body: JSON.stringify(deck),
        }
    );
    const next = cloneDeck(saved.deck ?? deck);
    upsertInCache(source, next);
}

export async function deleteDeck(
    id: string,
    source: DeckSource = 'account'
): Promise<void> {
    if (source === 'local' && !isViteDevClient()) {
        throw new Error('LOCAL_DEV_ONLY');
    }
    await apiJson(`${apiBase(source)}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
    const next = (cacheFor(source) ?? []).filter((d) => d.id !== id);
    setCache(source, next);

    const selected = getSelectedDeckIds();
    let changed = false;
    const updated: SelectedDecks = { ...selected };
    const fallback =
        (accountCache ?? [])[0]?.id ||
        (localCache ?? [])[0]?.id ||
        '';
    if (selected['0'] === id) {
        updated['0'] = fallback;
        changed = true;
    }
    if (selected['1'] === id) {
        updated['1'] =
            [...(accountCache ?? []), ...(localCache ?? [])].find(
                (d) => d.id !== updated['0']
            )?.id ||
            fallback;
        changed = true;
    }
    if (changed) setSelectedDeckIds(updated);
}

export async function duplicateDeck(
    id: string,
    source: DeckSource = 'account'
): Promise<DeckConfig | undefined> {
    const fromCache = cacheFor(source)?.find((d) => d.id === id);
    const original = fromCache ?? (await getDeckById(id));
    if (!original) return undefined;
    const copy = cloneDeck(
        original,
        `deck-${Date.now()}`,
        `${original.name} (copie)`
    );
    return postNewDeck(copy, source);
}

export async function createEmptyDeck(
    name = 'Nouveau deck',
    source: DeckSource = 'account'
): Promise<DeckConfig> {
    return postNewDeck(emptyDeckStub(name), source);
}

async function postNewDeck(
    deck: DeckConfig,
    source: DeckSource = 'account'
): Promise<DeckConfig> {
    if (source === 'local' && !isViteDevClient()) {
        throw new Error('LOCAL_DEV_ONLY');
    }
    const created = await apiJson<{ deck: DeckConfig }>(apiBase(source), {
        method: 'POST',
        body: postBody(source, deck),
    });
    const saved = cloneDeck(created.deck);
    upsertInCache(source, saved);
    rememberCreatedDeck(saved.id);
    return saved;
}

/** Code presse-papiers pour le deck courant. */
export function exportDeckCode(deck: DeckConfig): string {
    return encodeDeckCode(deck);
}

/**
 * Importe un code → nouveau deck **sur le compte**.
 * Nouvel id : on ne réutilise jamais l’id embarqué dans un code.
 */
export async function importDeckFromCode(
    code: string
): Promise<
    | { ok: true; deck: DeckConfig }
    | { ok: false; error: string }
> {
    const decoded = decodeDeckCode(code);
    if (!decoded.ok) return { ok: false, error: decoded.error };
    const fresh = cloneDeck(decoded.deck, `deck-${Date.now()}`);
    try {
        const saved = await postNewDeck(fresh, 'account');
        return { ok: true, deck: saved };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? err.message : 'SAVE_FAILED',
        };
    }
}

export function getSelectedDeckIds(): SelectedDecks {
    if (typeof localStorage === 'undefined') {
        return { '0': '', '1': '' };
    }
    try {
        const raw = localStorage.getItem(SELECTED_KEY);
        if (!raw) return { '0': '', '1': '' };
        const parsed = JSON.parse(raw) as SelectedDecks;
        return {
            '0': mapLegacyId(parsed['0'] || ''),
            '1': mapLegacyId(parsed['1'] || ''),
        };
    } catch {
        return { '0': '', '1': '' };
    }
}

export function setSelectedDeckIds(selected: SelectedDecks): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SELECTED_KEY, JSON.stringify(selected));
}

export function assignDeckToPlayer(
    playerId: '0' | '1',
    deckId: string
): void {
    const selected = getSelectedDeckIds();
    selected[playerId] = deckId;
    setSelectedDeckIds(selected);
}

/**
 * Deck pour créer une partie (async — lit le cache / API).
 * Le contenu part ensuite dans setupData.
 */
export async function loadDeckForPlayer(
    playerId: string
): Promise<DeckConfig> {
    const selected = getSelectedDeckIds();
    const key = playerId === '1' ? '1' : '0';
    const id = selected[key];
    if (id) {
        const deck = await getDeckById(id);
        if (deck) return deck;
    }
    const seeds = getSeedDecks();
    return key === '1' ? seeds[1]! : seeds[0]!;
}

/**
 * Fallback sync pour setupGame sans setupData (serveur / partie par défaut).
 * Seeds uniquement — les decks custom passent par setupData.
 */
export function loadSeedDeckForPlayer(playerId: string): DeckConfig {
    const seeds = getSeedDecks();
    return playerId === '1' ? seeds[1]! : seeds[0]!;
}
