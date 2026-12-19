import { describe, expect, it } from 'vitest';
import { getCardById } from '../game/cardsData';
import { applyFormatCardOverrides } from './formatCardOverrides';
import {
    canCancelRingBearerSkirmish,
    isOnRList,
    isOnXList,
} from './formatRules';
import { validateDeck } from './validateDeck';
import gondor from '../game/decks/gondor-uruks.json';
import type { DeckConfig } from './types';
import { getCardText } from '../utils/i18n';

describe('format GEMP lists + overrides', () => {
    it('Expanded : Galadriel X-list ; Open : légale', () => {
        expect(isOnXList('1R45', 'expanded')).toBe(true);
        expect(isOnXList('1R45', 'open')).toBe(false);
        expect(isOnRList('1C248', 'open')).toBe(true);
        expect(isOnRList('1C248', 'expanded')).toBe(true);
        expect(canCancelRingBearerSkirmish('fellowship_block')).toBe(true);
        expect(canCancelRingBearerSkirmish('king_block')).toBe(true);
        expect(canCancelRingBearerSkirmish('towers_block')).toBe(true);
        expect(canCancelRingBearerSkirmish('expanded')).toBe(false);
        expect(canCancelRingBearerSkirmish('movie_block')).toBe(false);
    });

    it('Expanded : 2× Forces of Mordor → R_LIST', () => {
        const deck: DeckConfig = {
            ...(gondor as DeckConfig),
            id: 'r-forces',
            format: 'expanded',
            shadow: ['1C248', '1C248', ...(gondor as DeckConfig).shadow.slice(2)],
        };
        const result = validateDeck(deck);
        expect(result.errors.some((e) => e.code === 'R_LIST')).toBe(true);
    });

    it('1C298 : Fellowship = texte papier ; Expanded = bonus seul', () => {
        const card = getCardById('1C298')!;
        const fellowship = applyFormatCardOverrides(card, 'fellowship_block');
        expect(fellowship.abilities?.some((a) =>
            a.effects?.some((e) => e.type === 'CANCEL_SKIRMISH')
        )).toBe(true);

        const expanded = applyFormatCardOverrides(card, 'expanded');
        expect(expanded.abilities).toHaveLength(1);
        expect(expanded.abilities?.[0]?.effects?.[0]).toEqual(
            expect.objectContaining({
                type: 'ADD_TEMP_STAT',
                value: 2,
            })
        );
        expect(getCardText(card, 'fr', 'expanded').gameText).toMatch(
            /\+2 en force/
        );
        expect(getCardText(card, 'fr', 'expanded').gameText).not.toMatch(
            /annulez/i
        );
    });
});
