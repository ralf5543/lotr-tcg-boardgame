import { describe, expect, it, vi } from 'vitest';
import fumeurs from '../game/decks/fumeurs-gollum-threats.json';
import gondor from '../game/decks/gondor-uruks.json';
import type { DeckConfig } from './types';
import {
    computeStartingFellowshipTwilight,
    pickPlayableDeckId,
    startingCompanionTwilightCost,
    validateDeck,
} from './validateDeck';
import { getCardById } from '../game/cardsData';
import { getSeedDecks } from './deckStorage';
import * as formatRules from './formatRules';
import {
    isCardSetLegal,
    normalizeDeckFormat,
} from './formatRules';

describe('validateDeck', () => {
    it('Gondor / Ourouks : jouable', () => {
        const result = validateDeck({
            ...(gondor as DeckConfig),
            id: 'test-gondor',
        });
        expect(result.errors).toEqual([]);
        expect(result.ok).toBe(true);
    });

    it('Fumeurs : deck jouable (FP = Ombre)', () => {
        const result = validateDeck({
            ...(fumeurs as DeckConfig),
            id: 'test-fumeurs',
        });
        expect(result.errors.filter((e) => e.code === 'BALANCE')).toEqual([]);
        expect(result.ok).toBe(true);
    });

    it('plafond compagnie de départ (réductions SF)', () => {
        const gandalf = getCardById('8R15')!;
        expect(startingCompanionTwilightCost(gandalf)).toBe(2);

        const deck: DeckConfig = {
            id: 'cost-test',
            name: 'Coût',
            ringBearerId: '1C290',
            oneRingId: '4R1',
            // 4+4+3 sans réductions = 11 ; avec SF : Glorfindel 2 + Glorfindel? use high cost
            startingCompanionIds: ['9R+16', '8R15', '4C265'], // 2+2+2 = 6 > 4
            freePeople: [],
            shadow: [],
            siteIds: [],
        };
        const result = validateDeck(deck);
        expect(result.errors.some((e) => e.code === 'STARTING_COST')).toBe(
            true
        );
    });

    it('Éomer 11U145 : –1 seulement si un autre Homme Rohan est déjà posé (CR)', () => {
        const eomer = getCardById('11U145')!;
        const frodo = getCardById('11S164')!;
        const rider = getCardById('4C286')!; // Rider of Rohan, coût 2
        expect(eomer.twilightCost).toBe(3);
        // Seul (ou avec Frodon) : pas de spot → 3
        expect(startingCompanionTwilightCost(eomer, frodo)).toBe(3);
        expect(startingCompanionTwilightCost(eomer, frodo, [frodo])).toBe(3);
        // Après un Homme Rohan : 2
        expect(startingCompanionTwilightCost(eomer, frodo, [frodo, rider])).toBe(
            2
        );
        // Meilleur ordre : Rider (2) puis Éomer (2) = 4
        expect(
            computeStartingFellowshipTwilight([rider, eomer], frodo).total
        ).toBe(4);
        // Sans Homme Rohan (Gondor) : 3+2 = 5
        const gondorRanger = getCardById('7C116')!;
        expect(
            computeStartingFellowshipTwilight([eomer, gondorRanger], frodo)
                .total
        ).toBe(5);

        const sites = [
            '15U187',
            '13U193',
            '15S189',
            '11S237',
            '18U135',
            '11S240',
            '12U194',
            '11S256',
            '13U187',
        ];
        const base = {
            id: 'eomer-cost',
            name: 'Éomer coût',
            ringBearerId: '11S164',
            oneRingId: '4R1',
            freePeople: Array(30).fill('1C106'),
            shadow: Array(30).fill('4C252'),
            siteIds: sites,
        };
        expect(
            validateDeck({
                ...base,
                startingCompanionIds: ['11U145', '4C286'],
            } as DeckConfig).errors.filter((e) => e.code === 'STARTING_COST')
        ).toEqual([]);
        expect(
            validateDeck({
                ...base,
                startingCompanionIds: ['11U145', '7C116'],
            } as DeckConfig).errors.some((e) => e.code === 'STARTING_COST')
        ).toBe(true);
    });

    it('Halbarad : –1 si Porteur résist. ≥ 9 (compagnie de départ)', () => {
        const frodo = getCardById('11S164')!;
        const frodoLow = getCardById('13R149')!; // résist. 8
        const galadriel = getCardById('9R+14')!; // résist. 3
        const halbarad = getCardById('14R9')!;
        expect(frodo.resistance).toBe(10);
        expect(frodoLow.resistance).toBe(8);
        expect(startingCompanionTwilightCost(halbarad, frodo)).toBe(2);
        expect(startingCompanionTwilightCost(halbarad, frodoLow)).toBe(3);
        expect(startingCompanionTwilightCost(halbarad, galadriel)).toBe(3);
        expect(startingCompanionTwilightCost(halbarad)).toBe(3);

        const base = {
            id: 'rangers-test',
            name: 'Rôdeurs',
            oneRingId: '4R1',
            startingCompanionIds: ['7C116', '14R9'], // 2+2 ou 2+3
            freePeople: Array(30).fill('1C106'),
            shadow: Array(30).fill('4C252'),
            siteIds: [
                '15U187',
                '13U193',
                '15S189',
                '11S237',
                '18U135',
                '11S240',
                '12U194',
                '11S256',
                '13U187',
            ],
        };

        expect(
            validateDeck({
                ...base,
                ringBearerId: '11S164',
            } as DeckConfig).errors.filter((e) => e.code === 'STARTING_COST')
        ).toEqual([]);

        expect(
            validateDeck({
                ...base,
                ringBearerId: '9R+14',
            } as DeckConfig).errors.some((e) => e.code === 'STARTING_COST')
        ).toBe(true);

        // Remettre Frodon résist. 10 → plus d’erreur de coût.
        expect(
            validateDeck({
                ...base,
                ringBearerId: '11S164',
            } as DeckConfig).errors.filter((e) => e.code === 'STARTING_COST')
        ).toEqual([]);
    });

    it('Frodon hors 13R149 interdit en compagnie de départ', () => {
        const deck: DeckConfig = {
            ...(gondor as DeckConfig),
            id: 'frodo-starting-test',
            startingCompanionIds: ['11S164'],
        };
        expect(
            validateDeck(deck).errors.some((e) => e.code === 'STARTING_TYPE')
        ).toBe(true);

        const withFrenzied: DeckConfig = {
            ...(gondor as DeckConfig),
            id: 'frodo-frenzied-starting-test',
            startingCompanionIds: ['13R149'],
        };
        expect(
            validateDeck(withFrenzied).errors.filter(
                (e) => e.code === 'STARTING_TYPE'
            )
        ).toEqual([]);

        expect(
            validateDeck({
                ...(gondor as DeckConfig),
                id: 'frodo-frenzied-bearer-test',
                ringBearerId: '13R149',
            }).errors.some((e) => e.code === 'RING_BEARER')
        ).toBe(true);
    });

    it('sites : set et crépuscule', () => {
        const deck: DeckConfig = {
            ...(gondor as DeckConfig),
            id: 'sites-test',
            siteIds: [
                '1C84', // pas un site
                '11S241',
                '11S234',
                '11U227',
                '11S228',
                '11U246',
                '11S233',
                '11S263',
                '11S250',
            ],
        };
        const result = validateDeck(deck);
        expect(result.errors.some((e) => e.code === 'SITE_TYPE')).toBe(true);
    });

    it('seeds exposent les cinq decks du repo (prod / repli API)', () => {
        const seeds = getSeedDecks();
        expect(seeds).toHaveLength(5);
        for (const deck of seeds) {
            expect(deck.ringBearerId).toBeTruthy();
            expect(deck.siteIds).toHaveLength(9);
        }
    });

    it('pickPlayableDeckId : garde le préféré s’il est jouable, sinon voisin', () => {
        const okA = {
            ...(gondor as DeckConfig),
            id: 'ok-a',
            name: 'A',
        };
        const bad = {
            ...(gondor as DeckConfig),
            id: 'bad',
            name: 'Bad',
            startingCompanionIds: ['9R+16', '8R15', '4C265'], // coût > 4
        };
        const okB = {
            ...(gondor as DeckConfig),
            id: 'ok-b',
            name: 'B',
        };
        expect(validateDeck(bad).ok).toBe(false);
        expect(pickPlayableDeckId('ok-a', [okA, bad, okB])).toBe('ok-a');
        expect(pickPlayableDeckId('bad', [okA, bad, okB])).toBe('ok-b');
        expect(pickPlayableDeckId('bad', [okA, bad])).toBe('ok-a');
        expect(pickPlayableDeckId('missing', [okA, bad, okB])).toBe('ok-a');
        expect(pickPlayableDeckId('bad', [bad])).toBe('');
    });

    it('format absent → Expanded ; Fellowship Block refuse un set hors pool', () => {
        expect(normalizeDeckFormat(undefined)).toBe('expanded');
        expect(isCardSetLegal(6, 'fellowship_block')).toBe(false);
        expect(isCardSetLegal(2, 'fellowship_block')).toBe(true);
        expect(isCardSetLegal(19, 'expanded')).toBe(true);

        const deck: DeckConfig = {
            ...(gondor as DeckConfig),
            id: 'format-set-test',
            format: 'fellowship_block',
        };
        const result = validateDeck(deck);
        expect(result.errors.some((e) => e.code === 'FORMAT_SET')).toBe(true);
        expect(result.ok).toBe(false);
    });

    it('R-list : plus d’un exemplaire → erreur', () => {
        const spy = vi
            .spyOn(formatRules, 'isOnRList')
            .mockImplementation((id) => id.toLowerCase() === '1c106');
        try {
            const deck: DeckConfig = {
                ...(gondor as DeckConfig),
                id: 'r-list-test',
                format: 'expanded',
                freePeople: ['1C106', '1C106', ...Array(28).fill('1C290')],
            };
            const result = validateDeck(deck);
            expect(result.errors.some((e) => e.code === 'R_LIST')).toBe(true);
        } finally {
            spy.mockRestore();
        }
    });

    it('sites restent 11–18 même en Fellowship Block', () => {
        const deck: DeckConfig = {
            ...(gondor as DeckConfig),
            id: 'sites-format-test',
            format: 'fellowship_block',
            // Sites Shadows OK pour SITE_SET ; FORMAT_SET ne s’applique pas aux sites.
        };
        const siteErrors = validateDeck(deck).errors.filter(
            (e) => e.code === 'SITE_SET'
        );
        expect(siteErrors).toEqual([]);
    });
});
