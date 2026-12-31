import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getStarterDecks, getStarterThumbnailSrc } from './starters';
import {
    isDeckCompatibleWithFormat,
    validateDeck,
} from './validateDeck';

describe('starters', () => {
    it('catalogue actuel : War of the Ring Block, un seul format, jouable', () => {
        const decks = getStarterDecks();
        expect(decks.map((deck) => deck.name)).toEqual([
            'Shadows - Eowyn',
            'Shadows - Aragorn',
            'Shadows - Gandalf',
            'Shadows - Legolas',
            'Black Rider - The Mouth of Sauron',
            'Black Rider - Saruman',
            'Bloodlines - Arwen',
            'Bloodlines - Boromir',
        ]);
        for (const deck of decks) {
            expect(deck.format).toBe('war_of_the_ring_block');
            const result = validateDeck(deck);
            expect(result.errors, deck.id).toEqual([]);
            expect(result.ok, deck.id).toBe(true);
            expect(
                isDeckCompatibleWithFormat(deck, 'expanded'),
                deck.id
            ).toBe(true);
            expect(isDeckCompatibleWithFormat(deck, 'open'), deck.id).toBe(
                true
            );
            expect(
                isDeckCompatibleWithFormat(deck, 'war_of_the_ring_block'),
                deck.id
            ).toBe(true);
            expect(
                isDeckCompatibleWithFormat(deck, 'fellowship_block'),
                deck.id
            ).toBe(false);
            expect(
                isDeckCompatibleWithFormat(deck, 'movie_block'),
                deck.id
            ).toBe(false);
        }
    });

    it('chaque starter a une vignette boîte sur disque', () => {
        for (const deck of getStarterDecks()) {
            const src = getStarterThumbnailSrc(deck.id);
            expect(src, deck.id).toBeTruthy();
            expect(
                existsSync(resolve('public', src!)),
                src
            ).toBe(true);
        }
    });
});
