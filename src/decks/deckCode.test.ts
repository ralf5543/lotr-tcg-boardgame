import { describe, expect, it } from 'vitest';
import {
    decodeDeckCode,
    encodeDeckCode,
    DECK_CODE_PREFIX,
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
    it('round-trip conserve le contenu (sans l’id serveur)', () => {
        const code = encodeDeckCode(sample);
        expect(code.startsWith(DECK_CODE_PREFIX)).toBe(true);
        const decoded = decodeDeckCode(code);
        expect(decoded.ok).toBe(true);
        if (!decoded.ok) return;
        expect(decoded.deck.id).not.toBe(sample.id);
        expect(decoded.deck.name).toBe(sample.name);
        expect(decoded.deck.ringBearerId).toBe(sample.ringBearerId);
        expect(decoded.deck.oneRingId).toBe(sample.oneRingId);
        expect(decoded.deck.startingCompanionIds).toEqual(
            sample.startingCompanionIds
        );
        expect(decoded.deck.freePeople).toEqual(sample.freePeople);
        expect(decoded.deck.shadow).toEqual(sample.shadow);
        expect(decoded.deck.siteIds).toEqual(sample.siteIds);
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

    it('round-trip sur les decks témoins', () => {
        for (const seed of getSeedDecks()) {
            const decoded = decodeDeckCode(encodeDeckCode(seed));
            expect(decoded.ok).toBe(true);
            if (!decoded.ok) continue;
            expect(decoded.deck.name).toBe(seed.name);
            expect(decoded.deck.freePeople).toEqual(seed.freePeople);
            expect(decoded.deck.shadow).toEqual(seed.shadow);
            expect(decoded.deck.siteIds).toEqual(seed.siteIds);
        }
    });
});
