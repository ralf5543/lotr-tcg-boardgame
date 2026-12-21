import { describe, expect, it } from 'vitest';
import { getStarterDecks } from './starters';
import { validateDeck } from './validateDeck';

describe('starters', () => {
    it('catalogue actuel : War of the Ring Block, un seul format, jouable', () => {
        const decks = getStarterDecks();
        expect(decks.length).toBeGreaterThan(0);
        for (const deck of decks) {
            expect(deck.format).toBe('war_of_the_ring_block');
            const result = validateDeck(deck);
            expect(result.errors, deck.id).toEqual([]);
            expect(result.ok, deck.id).toBe(true);
        }
    });
});
