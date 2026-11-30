import { describe, expect, it } from 'vitest';
import {
    decodeDeckCode,
    encodeDeckCode,
    DECK_CODE_PREFIX,
    IMPORTED_DECK_DEFAULT_NAME,
    idsToQtyEntries,
} from './deckCode';
import { getSeedDecks } from './deckStorage';
import type { DeckConfig } from './types';

const sample: DeckConfig = {
    id: 'local-only',
    name: 'Test deck',
    ringBearerId: '1C290',
    oneRingId: '4R1',
    startingCompanionIds: ['1C290', '1R2'],
    freePeople: ['1C3', '1C3', '2C10'],
    shadow: ['1U100'],
    siteIds: ['11U226', '11U227'],
};

describe('deckCode', () => {
    it('round-trip conserve le listing (sans id ni nom source)', () => {
        const code = encodeDeckCode(sample);
        expect(code.startsWith(DECK_CODE_PREFIX)).toBe(true);
        const decoded = decodeDeckCode(code);
        expect(decoded.ok).toBe(true);
        if (!decoded.ok) return;
        expect(decoded.deck.id).not.toBe(sample.id);
        expect(decoded.deck.name).toBe(IMPORTED_DECK_DEFAULT_NAME);
        expect(decoded.deck.ringBearerId).toBe(sample.ringBearerId);
        expect(decoded.deck.oneRingId).toBe(sample.oneRingId);
        expect(decoded.deck.startingCompanionIds).toEqual(
            sample.startingCompanionIds
        );
        expect(decoded.deck.freePeople).toEqual(sample.freePeople);
        expect(decoded.deck.shadow).toEqual(sample.shadow);
        expect(decoded.deck.siteIds).toEqual(sample.siteIds);
    });

    it('accepte un listing illégal (pas de validation)', () => {
        const illegal: DeckConfig = {
            ...sample,
            ringBearerId: '1C290',
            startingCompanionIds: ['1C1', '1C2', '1C3', '1C4', '1C5'],
            freePeople: ['9R50', '9R50', '9R50', '9R50', '9R50'],
            siteIds: [],
        };
        const decoded = decodeDeckCode(encodeDeckCode(illegal));
        expect(decoded.ok).toBe(true);
        if (!decoded.ok) return;
        expect(decoded.deck.startingCompanionIds).toHaveLength(5);
        expect(decoded.deck.freePeople).toEqual(illegal.freePeople);
        expect(decoded.deck.siteIds).toEqual([]);
    });

    it('compresse les quantités sans perdre l’ordre de première apparition', () => {
        expect(idsToQtyEntries(['A', 'B', 'A', 'A', 'B'])).toEqual([
            ['A', 3],
            ['B', 2],
        ]);
    });

    it('produit un code nettement plus court que l’ancien JSON', () => {
        const code = encodeDeckCode(sample);
        // Ancien JSON base64 de ce sample ~250+ ; binaire < 120 typiquement
        expect(code.length).toBeLessThan(120);
    });

    it('exemple deck réel : ~400 chars au lieu de ~1100', () => {
        const deck: DeckConfig = {
            id: 'x',
            name: 'ignored',
            ringBearerId: '2C102',
            oneRingId: '7R2',
            startingCompanionIds: ['10P122', '19P30', '1C303'],
            freePeople: [
                '18R112',
                '18R112',
                '18R112',
                '18R112',
                '1C317',
                '1C317',
                '9R50',
                '9R50',
                '9R50',
                '9R50',
                '12R128',
                '12R128',
                '12R128',
                '12R128',
                '12S133',
                '0P94',
                '11R173',
                '11R173',
                '1C299',
                '4C306',
                '7C319',
                '15C145',
                '1C296',
                '1C296',
                '1C296',
                '1C296',
                '15R148',
                '15R148',
                '15R148',
                '15R148',
                '4R300',
                '4R300',
            ],
            shadow: [
                '1R237',
                '1R237',
                '12U161',
                '12U161',
                '1R229',
                '1R229',
                '1R230',
                '1R230',
                '17R140',
                '17R140',
                '1U233',
                '1U233',
                '12U180',
                '12U180',
                '1R221',
                '1R221',
                '6R85',
                '6R85',
                '1R216',
                '1R216',
                '1R216',
                '1R216',
                '11R216',
                '11R216',
                '11R216',
                '1U209',
                '1U209',
                '1U209',
                '1U209',
                '12R169',
                '12R169',
                '12R169',
                '7U178',
                '7U178',
                '7U178',
            ],
            siteIds: [
                '11S230',
                '11S234',
                '11S236',
                '11S232',
                '11S242',
                '11S245',
                '12S189',
                '11S248',
                '11S261',
            ],
        };
        const code = encodeDeckCode(deck);
        expect(code.length).toBeLessThan(450);
        expect(code.length).toBeGreaterThan(200);
    });

    it('tolère espaces / retours ligne autour du code', () => {
        const code = encodeDeckCode(sample);
        const wrapped = `  ${code.slice(0, 20)}\n${code.slice(20)}  `;
        const decoded = decodeDeckCode(wrapped);
        expect(decoded.ok).toBe(true);
    });

    it('refuse un préfixe inconnu', () => {
        expect(decodeDeckCode('HS1.abc').ok).toBe(false);
        expect(decodeDeckCode('').ok).toBe(false);
    });

    it('round-trip sur les decks témoins (contenu cartes)', () => {
        const sorted = (ids: string[]) => [...ids].sort();
        for (const seed of getSeedDecks()) {
            const decoded = decodeDeckCode(encodeDeckCode(seed));
            expect(decoded.ok).toBe(true);
            if (!decoded.ok) continue;
            expect(decoded.deck.name).toBe(IMPORTED_DECK_DEFAULT_NAME);
            expect(decoded.deck.ringBearerId).toBe(seed.ringBearerId);
            expect(decoded.deck.oneRingId).toBe(seed.oneRingId);
            expect(decoded.deck.startingCompanionIds).toEqual(
                seed.startingCompanionIds
            );
            // Quantités : les copies d’un même id sont regroupées (ordre du paquet tiré indifférent).
            expect(sorted(decoded.deck.freePeople)).toEqual(
                sorted(seed.freePeople)
            );
            expect(sorted(decoded.deck.shadow)).toEqual(sorted(seed.shadow));
            expect(decoded.deck.siteIds).toEqual(seed.siteIds);
        }
    });
});
