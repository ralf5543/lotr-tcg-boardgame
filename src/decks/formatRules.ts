/**
 * Formats de deck (légalité) — distinct des règles de plateau modernes
 * (sites 11–18 pour tous en v1). Listes X/R : source GEMP (wiki communautaire).
 */

/** Sets de sites autorisés sur le chemin d’aventure (tous formats, v1). */
export const STANDARD_SITE_SETS = [11, 12, 13, 14, 15, 16, 17, 18] as const;

/** Plafond de coût crépuscule des compagnons de départ (hors Porteur). */
export const STARTING_FELLOWSHIP_TWILIGHT_CAP = 4;

/** Taille mini de la pioche (FP + Ombre, hors Porteur / Anneau / sites). */
export const MIN_DRAW_DECK_SIZE = 60;

/** Copies max d’un même titre dans la pioche (+ départ). */
export const MAX_COPIES_PER_TITLE = 4;

/** Copies max du titre du Porteur dans la pioche (+ départ). */
export const MAX_RING_BEARER_COPIES_IN_DECK = 3;

/** Max de sites avec le même crépuscule imprimé. */
export const MAX_SITES_SAME_TWILIGHT = 3;

/** Format deck par défaut (création, import, decks sans champ). */
export const DEFAULT_GAME_FORMAT = 'expanded' as const;

export type GameFormatId =
    | 'expanded'
    | 'open'
    | 'fellowship_block'
    | 'towers_block'
    | 'king_block'
    | 'war_of_the_ring_block'
    | 'hunters_block'
    | 'movie_block';

export interface GameFormatDef {
    id: GameFormatId;
    /** Libellé UI (EN, non traduit). */
    label: string;
    /**
     * Sets autorisés pour les cartes hors sites.
     * `null` = tous les sets (Open / Expanded).
     */
    allowedSets: readonly number[] | null;
    xList: readonly string[];
    rList: readonly string[];
    /**
     * GEMP « Ring-bearer skirmish cancel ».
     * Non : un combat impliquant le Porteur ne peut pas être annulé.
     */
    canCancelRingBearerSkirmish: boolean;
}

const ALL_SETS_NULL = null;

/** Sets 1–19 pour doc / tests ; Open & Expanded n’imposent pas de filtre. */
export const ALL_CARD_SETS = [
    1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
] as const;

/** Expanded — GEMP X-list (23). */
const EXPANDED_X_LIST = [
    '1R45',
    '1C138',
    '1U234',
    '1C311',
    '1R313',
    '1U316',
    '2P121',
    '3R17',
    '3R38',
    '3R42',
    '3R67',
    '3R68',
    '3C108',
    '3R113',
    '4R73',
    '7U49',
    '8C1',
    '10U2',
    '10R11',
    '10C91',
    '11C31',
    '11R100',
    '11C132',
] as const;

/** Expanded — GEMP R-list (11). */
const EXPANDED_R_LIST = [
    '1R40',
    '1R80',
    '1U108',
    '1R139',
    '1R195',
    '1C248',
    '2R32',
    '2R75',
    '3U106',
    '4U276',
    '4R304',
] as const;

/** Open — GEMP R-list (6). */
const OPEN_R_LIST = [
    '1C248',
    '7U49',
    '10U2',
    '10C91',
    '11R100',
    '11C132',
] as const;

/** King Block — GEMP R-list (1). */
const KING_BLOCK_R_LIST = ['7U49'] as const;

/** War of the Ring Block — GEMP R-list (2). */
const WOTR_BLOCK_R_LIST = ['11R100', '11C132'] as const;

/** Movie Block — GEMP X-list (21). */
const MOVIE_BLOCK_X_LIST = [
    '1R40',
    '1R45',
    '1R80',
    '1U108',
    '1R139',
    '1R195',
    '1U234',
    '1C248',
    '1R313',
    '2R32',
    '3R38',
    '3R42',
    '3R67',
    '3R68',
    '3U106',
    '3C108',
    '7U49',
    '7C96',
    '8C1',
    '10U2',
    '10C91',
] as const;

export const GAME_FORMATS: readonly GameFormatDef[] = [
    {
        id: 'expanded',
        label: 'Expanded',
        allowedSets: ALL_SETS_NULL,
        xList: EXPANDED_X_LIST,
        rList: EXPANDED_R_LIST,
        canCancelRingBearerSkirmish: false,
    },
    {
        id: 'open',
        label: 'Open',
        allowedSets: ALL_SETS_NULL,
        xList: [],
        rList: OPEN_R_LIST,
        canCancelRingBearerSkirmish: false,
    },
    {
        id: 'fellowship_block',
        label: 'Fellowship Block',
        allowedSets: [1, 2, 3],
        xList: [],
        rList: [],
        canCancelRingBearerSkirmish: true,
    },
    {
        id: 'towers_block',
        label: 'Towers Block',
        allowedSets: [4, 5, 6],
        xList: [],
        rList: [],
        canCancelRingBearerSkirmish: true,
    },
    {
        id: 'king_block',
        label: 'King Block',
        allowedSets: [7, 8, 10],
        xList: [],
        rList: KING_BLOCK_R_LIST,
        canCancelRingBearerSkirmish: true,
    },
    {
        id: 'war_of_the_ring_block',
        label: 'War of the Ring Block',
        allowedSets: [11, 12, 13],
        xList: [],
        rList: WOTR_BLOCK_R_LIST,
        canCancelRingBearerSkirmish: false,
    },
    {
        id: 'hunters_block',
        label: 'Hunters Block',
        // GEMP : 15, 17, 18 (pas le 16).
        allowedSets: [15, 17, 18],
        xList: [],
        rList: [],
        canCancelRingBearerSkirmish: false,
    },
    {
        id: 'movie_block',
        label: 'Movie Block',
        allowedSets: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        xList: MOVIE_BLOCK_X_LIST,
        rList: [],
        canCancelRingBearerSkirmish: false,
    },
];

const FORMAT_BY_ID = new Map<GameFormatId, GameFormatDef>(
    GAME_FORMATS.map((f) => [f.id, f])
);

export function isGameFormatId(value: unknown): value is GameFormatId {
    return typeof value === 'string' && FORMAT_BY_ID.has(value as GameFormatId);
}

/** Lit un id de format ; inconnu / absent → Expanded. */
export function normalizeDeckFormat(value: unknown): GameFormatId {
    return isGameFormatId(value) ? value : DEFAULT_GAME_FORMAT;
}

export function getGameFormat(id: GameFormatId | unknown): GameFormatDef {
    const normalized = normalizeDeckFormat(id);
    return FORMAT_BY_ID.get(normalized)!;
}

export function getGameFormatLabel(id: GameFormatId | unknown): string {
    return getGameFormat(id).label;
}

/** GEMP : le format autorise-t-il d’annuler un combat du Porteur ? */
export function canCancelRingBearerSkirmish(
    format: GameFormatId | unknown = DEFAULT_GAME_FORMAT
): boolean {
    return getGameFormat(format).canCancelRingBearerSkirmish;
}

/** Deux decks (ou ids de format) pour le même format de légalité. */
export function sameDeckFormat(
    a: GameFormatId | { format?: GameFormatId } | unknown,
    b: GameFormatId | { format?: GameFormatId } | unknown
): boolean {
    const formatOf = (v: unknown): GameFormatId => {
        if (v && typeof v === 'object' && 'format' in v) {
            return normalizeDeckFormat(
                (v as { format?: unknown }).format
            );
        }
        return normalizeDeckFormat(v);
    };
    return formatOf(a) === formatOf(b);
}

function listHasId(list: readonly string[], cardId: string): boolean {
    const needle = cardId.toLowerCase();
    return list.some((id) => id.toLowerCase() === needle);
}

export function isOnXList(
    cardId: string,
    format: GameFormatId | unknown = DEFAULT_GAME_FORMAT
): boolean {
    return listHasId(getGameFormat(format).xList, cardId);
}

export function isOnRList(
    cardId: string,
    format: GameFormatId | unknown = DEFAULT_GAME_FORMAT
): boolean {
    return listHasId(getGameFormat(format).rList, cardId);
}

/**
 * Set légal pour une carte hors site.
 * Sites : utiliser `isStandardSiteSet` (indépendant du format en v1).
 */
export function isCardSetLegal(
    set: number,
    format: GameFormatId | unknown = DEFAULT_GAME_FORMAT
): boolean {
    const allowed = getGameFormat(format).allowedSets;
    if (allowed === null) return true;
    return allowed.includes(set);
}

export function isStandardSiteSet(set: number): boolean {
    return (STANDARD_SITE_SETS as readonly number[]).includes(set);
}

/**
 * Plafond de copies pour un id de carte dans ce format.
 * R-list → 1 ; sinon plafond titre générique (porteur géré à part).
 */
export function maxCopiesForCardId(
    cardId: string,
    format: GameFormatId | unknown = DEFAULT_GAME_FORMAT
): number {
    if (isOnRList(cardId, format)) return 1;
    return MAX_COPIES_PER_TITLE;
}

/** X-list Expanded (repli historique). Préférer isOnXList(id, format). */
export const X_LIST: readonly string[] = EXPANDED_X_LIST;
