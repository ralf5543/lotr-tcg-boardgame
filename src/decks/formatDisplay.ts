import {
    getGameFormatLabel,
    normalizeDeckFormat,
    type GameFormatId,
} from './formatRules';

/** Acronymes d’affichage (EN, non traduits), suffixe des noms de deck. */
const FORMAT_ACRONYM: Record<GameFormatId, string> = {
    expanded: 'Exp',
    open: 'Open',
    fellowship_block: 'FoTR',
    towers_block: 'TTT',
    king_block: 'RotK',
    war_of_the_ring_block: 'WotR',
    hunters_block: 'Hunt',
    movie_block: 'Movie',
};

export function getGameFormatAcronym(
    format: GameFormatId | unknown
): string {
    return FORMAT_ACRONYM[normalizeDeckFormat(format)];
}

/** Nom affiché : jamais écrit dans le deck enregistré. */
export function formatDeckDisplayName(
    name: string,
    format: GameFormatId | unknown
): string {
    return `${name} [${getGameFormatAcronym(format)}]`;
}

export function getGameFormatDisplayTitle(
    format: GameFormatId | unknown
): string {
    return getGameFormatLabel(format);
}
