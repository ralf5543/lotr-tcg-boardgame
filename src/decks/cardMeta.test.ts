import { describe, expect, it } from 'vitest';
import { getCardById } from '../game/cardsData';
import {
    cardFitsAddTarget,
    isStartingFellowshipCompanion,
} from './cardMeta';

describe('cardFitsAddTarget', () => {
    const companion = getCardById('11U145')!; // Éomer
    const possession = getCardById('11S166')!; // Hobbit Sword
    const ringBearer = getCardById('11S164')!; // Frodo
    const frodoCompanion = getCardById('13R149')!; // Frodon, Combattant Frénétique
    const altBearer = getCardById('13R156')!; // Sam, Porteur
    const ring = getCardById('11S2')!;
    const site = getCardById('11S240')!;

    it('compagnie de départ : compagnons seulement, hors Frodon Porteur', () => {
        expect(isStartingFellowshipCompanion(companion)).toBe(true);
        expect(isStartingFellowshipCompanion(possession)).toBe(false);
        expect(
            cardFitsAddTarget(companion, 'startingCompanionIds')
        ).toBe(true);
        expect(
            cardFitsAddTarget(possession, 'startingCompanionIds')
        ).toBe(false);
        expect(
            cardFitsAddTarget(ringBearer, 'startingCompanionIds')
        ).toBe(false);
        expect(
            cardFitsAddTarget(frodoCompanion, 'startingCompanionIds')
        ).toBe(true);
        expect(cardFitsAddTarget(altBearer, 'startingCompanionIds')).toBe(
            true
        );
    });

    it('Porteur / Anneau / sites restent stricts', () => {
        expect(cardFitsAddTarget(ringBearer, 'ringBearerId')).toBe(true);
        expect(cardFitsAddTarget(frodoCompanion, 'ringBearerId')).toBe(
            false
        );
        expect(cardFitsAddTarget(altBearer, 'ringBearerId')).toBe(true);
        expect(cardFitsAddTarget(companion, 'ringBearerId')).toBe(false);
        expect(cardFitsAddTarget(ring, 'oneRingId')).toBe(true);
        expect(cardFitsAddTarget(companion, 'oneRingId')).toBe(false);
        expect(cardFitsAddTarget(site, 'siteIds')).toBe(true);
        expect(cardFitsAddTarget(companion, 'siteIds')).toBe(false);
    });
});
