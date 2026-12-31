import {
    DEFAULT_GAME_FORMAT,
    normalizeDeckFormat,
    type GameFormatId,
} from './formatRules';
import type { DeckConfig } from './types';

export type DefaultRingSetup = {
    ringBearerId: string;
    oneRingId: string;
};

/** Porteur + Anneau de départ, par format de construction. */
export const FORMAT_DEFAULT_RING: Record<GameFormatId, DefaultRingSetup> = {
    expanded: { ringBearerId: '1C290', oneRingId: '1C2' },
    open: { ringBearerId: '1C290', oneRingId: '1C2' },
    fellowship_block: { ringBearerId: '1C290', oneRingId: '1C2' },
    towers_block: { ringBearerId: '4C302', oneRingId: '4C2' },
    king_block: { ringBearerId: '7C317', oneRingId: '7C1' },
    war_of_the_ring_block: { ringBearerId: '11S164', oneRingId: '11S2' },
    hunters_block: { ringBearerId: '15C144', oneRingId: '15S2' },
    movie_block: { ringBearerId: '1C290', oneRingId: '1C2' },
};

export function defaultRingSetup(
    format: GameFormatId | unknown = DEFAULT_GAME_FORMAT
): DefaultRingSetup {
    return FORMAT_DEFAULT_RING[normalizeDeckFormat(format)];
}

/**
 * À la création, tant que le porteur / l’Anneau n’ont pas été figés
 * (carte ajoutée ou sauvegarde), un changement de format reprend
 * les cartes par défaut du nouveau format.
 */
export function applyCreationFormatChange(
    deck: DeckConfig,
    nextFormat: GameFormatId | unknown,
    creationDefaultsOpen: boolean
): DeckConfig {
    const format = normalizeDeckFormat(nextFormat);
    if (!creationDefaultsOpen) {
        return { ...deck, format };
    }
    return {
        ...deck,
        format,
        ...defaultRingSetup(format),
    };
}
