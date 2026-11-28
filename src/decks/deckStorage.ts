import fumeurs from '../game/decks/fumeurs-gollum-threats.json';
import gondorUruks from '../game/decks/gondor-uruks.json';
import hobbitsIsengard from '../game/decks/deck-1793794343693.json';
import hobbitsNazgul from '../game/decks/deck-1793993637649.json';
import rangersMumaks from '../game/decks/deck-1794768991010.json';
import type { DeckConfig, SelectedDecks } from './types';

/** Ancienne clé contenu decks — nettoyée au profit des fichiers JSON. */
const LEGACY_DECKS_KEY = 'lotr.decks';
const SELECTED_KEY = 'lotr.selectedDecks';

export const SEED_DECK_FUMEURS_ID = 'fumeurs-gollum-threats';
export const SEED_DECK_GONDOR_ID = 'gondor-uruks';
export const SEED_DECK_HOBBITS_ISENGARD_ID = 'deck-1793794343693';
/** Deck playtest en cours (hobbits / Nazgûl) — défaut des deux camps. */
export const PLAYTEST_DECK_HOBBITS_ID = 'deck-1793993637649';
export const SEED_DECK_RANGERS_MUMAKS_ID = 'deck-1794768991010';

/**
 * Vite injecte `import.meta.env` ; sous Node (tsx / serveur) il n’existe pas.
 * DEV navigateur → fichiers JSON ; sinon → API compte.
 */
function isViteDevClient(): boolean {
    const env = (import.meta as ImportMeta & { env?: { DEV?: boolean } }).env;
    return Boolean(env?.DEV);
}

const DECKS_API_BASE = isViteDevClient()
    ? '/api/dev-decks'
    : '/api/decks';

const LEGACY_SELECTED_IDS: Record<string, string> = {
    'seed-fumeurs-gollum': SEED_DECK_FUMEURS_ID,
    'seed-gondor-uruks': SEED_DECK_GONDOR_ID,
};

let decksCache: DeckConfig[] | null = null;

function cloneDeck(raw: DeckConfig, id?: string, name?: string): DeckConfig {
    return {
        ...raw,
        id: id ?? raw.id,
        name: name ?? raw.name,
        startingCompanionIds: [...(raw.startingCompanionIds || [])],
        freePeople: [...(raw.freePeople || [])],
        shadow: [...(raw.shadow || [])],
        siteIds: [...(raw.siteIds || [])],
    };
}

/**
 * Decks embarqués dans le bundle (repli / amorçage compte vide).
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
        ringBearerId: '1C290',
        oneRingId: '4R1',
        startingCompanionIds: [],
        freePeople: [],
        shadow: [],
        siteIds: [],
    };
}

/** Premier compte vide (prod) : copie les decks témoins sur le compte. */
async function seedAccountIfEmpty(
    decks: DeckConfig[]
): Promise<DeckConfig[]> {
    if (isViteDevClient() || decks.length > 0) return decks;
    const seeds = getSeedDecks();
    const saved: DeckConfig[] = [];
    for (const seed of seeds) {
        const res = await apiJson<{ deck: DeckConfig }>(DECKS_API_BASE, {
            method: 'POST',
            body: JSON.stringify({ deck: seed }),
        });
        saved.push(cloneDeck(res.deck));
    }
    return saved;
}

/** Liste des decks (DEV = JSON repo ; prod = compte). */
export async function listDecks(): Promise<DeckConfig[]> {
    clearLegacyStorage();
    try {
        const data = await apiJson<{ decks: DeckConfig[] }>(DECKS_API_BASE);
        let decks = data.decks.map((d) => cloneDeck(d));
        decks = await seedAccountIfEmpty(decks);
        decksCache = decks;
        return decksCache;
    } catch {
        // Hors session / API down : seeds lecture seule.
        decksCache = getSeedDecks();
        return decksCache;
    }
}

export async function getDeckById(
    id: string
): Promise<DeckConfig | undefined> {
    const decks = decksCache ?? (await listDecks());
    return decks.find((d) => d.id === id);
}

export async function saveDeck(deck: DeckConfig): Promise<void> {
    const saved = await apiJson<{ deck: DeckConfig }>(
        `${DECKS_API_BASE}/${encodeURIComponent(deck.id)}`,
        {
            method: 'PUT',
            body: JSON.stringify(deck),
        }
    );
    const next = cloneDeck(saved.deck);
    if (!decksCache) {
        decksCache = [next];
        return;
    }
    const index = decksCache.findIndex((d) => d.id === next.id);
    if (index >= 0) decksCache[index] = next;
    else decksCache.push(next);
}

export async function deleteDeck(id: string): Promise<void> {
    await apiJson(`${DECKS_API_BASE}/${encodeURIComponent(id)}`, {
        method: 'DELETE',
    });
    decksCache = (decksCache ?? []).filter((d) => d.id !== id);

    const selected = getSelectedDeckIds();
    let changed = false;
    const next: SelectedDecks = { ...selected };
    const fallback = decksCache[0]?.id || SEED_DECK_FUMEURS_ID;
    if (selected['0'] === id) {
        next['0'] = fallback;
        changed = true;
    }
    if (selected['1'] === id) {
        next['1'] =
            decksCache.find((d) => d.id !== next['0'])?.id ||
            decksCache[0]?.id ||
            SEED_DECK_GONDOR_ID;
        changed = true;
    }
    if (changed) setSelectedDeckIds(next);
}

export async function duplicateDeck(
    id: string
): Promise<DeckConfig | undefined> {
    const source = await getDeckById(id);
    if (!source) return undefined;
    const copy = cloneDeck(
        source,
        `deck-${Date.now()}`,
        `${source.name} (copie)`
    );
    await saveDeck(copy);
    return copy;
}

export async function createEmptyDeck(
    name = 'Nouveau deck'
): Promise<DeckConfig> {
    const stub = emptyDeckStub(name);
    const created = await apiJson<{ deck: DeckConfig }>(DECKS_API_BASE, {
        method: 'POST',
        body: JSON.stringify(
            isViteDevClient() ? stub : { deck: stub }
        ),
    });
    const deck = cloneDeck(created.deck);
    if (!decksCache) decksCache = [deck];
    else decksCache.push(deck);
    return deck;
}

export function getSelectedDeckIds(): SelectedDecks {
    if (typeof localStorage === 'undefined') {
        return {
            '0': PLAYTEST_DECK_HOBBITS_ID,
            '1': PLAYTEST_DECK_HOBBITS_ID,
        };
    }
    try {
        const raw = localStorage.getItem(SELECTED_KEY);
        if (!raw) {
            return {
                '0': PLAYTEST_DECK_HOBBITS_ID,
                '1': PLAYTEST_DECK_HOBBITS_ID,
            };
        }
        const parsed = JSON.parse(raw) as SelectedDecks;
        return {
            '0': mapLegacyId(parsed['0'] || PLAYTEST_DECK_HOBBITS_ID),
            '1': mapLegacyId(parsed['1'] || PLAYTEST_DECK_HOBBITS_ID),
        };
    } catch {
        return {
            '0': PLAYTEST_DECK_HOBBITS_ID,
            '1': PLAYTEST_DECK_HOBBITS_ID,
        };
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
    const deck = await getDeckById(id);
    if (deck) return deck;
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
