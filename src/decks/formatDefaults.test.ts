import { describe, expect, it } from 'vitest';
import { getCardById } from '../game/cardsData';
import { GAME_FORMATS, isCardSetLegal } from './formatRules';
import {
    applyCreationFormatChange,
    defaultRingSetup,
    FORMAT_DEFAULT_RING,
} from './formatDefaults';
import { isLegalRingBearer, isOneRing, validateDeck } from './validateDeck';
import type { DeckConfig } from './types';

function emptyDraft(format: DeckConfig['format']): DeckConfig {
    const setup = defaultRingSetup(format);
    return {
        id: 'new',
        name: 'Nouveau deck',
        format,
        ...setup,
        startingCompanionIds: [],
        freePeople: [],
        shadow: [],
        siteIds: [],
    };
}

describe('formatDefaults', () => {
    it('chaque format a un porteur et un anneau légaux', () => {
        for (const format of GAME_FORMATS) {
            const setup = FORMAT_DEFAULT_RING[format.id];
            const bearer = getCardById(setup.ringBearerId);
            const ring = getCardById(setup.oneRingId);
            expect(isLegalRingBearer(bearer), setup.ringBearerId).toBe(true);
            expect(isOneRing(ring), setup.oneRingId).toBe(true);
            expect(
                isCardSetLegal(Number(bearer?.set) || 0, format.id),
                setup.ringBearerId
            ).toBe(true);
            expect(
                isCardSetLegal(Number(ring?.set) || 0, format.id),
                setup.oneRingId
            ).toBe(true);
            const result = validateDeck(emptyDraft(format.id));
            expect(
                result.errors.filter((e) => e.code === 'FORMAT_SET'),
                format.id
            ).toEqual([]);
        }
    });

    it('création : changer de format reprend porteur et anneau', () => {
        const next = applyCreationFormatChange(
            emptyDraft('expanded'),
            'towers_block',
            true
        );
        expect(next.format).toBe('towers_block');
        expect(next.ringBearerId).toBe('4C302');
        expect(next.oneRingId).toBe('4C2');
    });

    it('après figeage, le format change sans toucher porteur ni anneau', () => {
        const next = applyCreationFormatChange(
            emptyDraft('expanded'),
            'fellowship_block',
            false
        );
        expect(next.format).toBe('fellowship_block');
        expect(next.ringBearerId).toBe('1C290');
        expect(next.oneRingId).toBe('1C2');

        const illegal = applyCreationFormatChange(
            emptyDraft('expanded'),
            'war_of_the_ring_block',
            false
        );
        expect(illegal.ringBearerId).toBe('1C290');
        expect(illegal.oneRingId).toBe('1C2');
        expect(
            validateDeck(illegal).errors.some((e) => e.code === 'FORMAT_SET')
        ).toBe(true);
    });
});
