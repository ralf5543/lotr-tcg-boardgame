import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { abilityMeetsPlayRestrictions } from '../engine/abilities/abilityRestrictions';
import { resolveWhenAssigned } from '../engine/abilities/whenAssigned';
import { resolveForcedChoice } from '../engine/abilities/startOfSkirmish';
import { getKeywordValue } from '../engine/keywords/keywordUtils';
import {
    canPayAbilityCost,
    payAbilityCost,
} from '../engine/abilities/payAbilityCost';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';
import type { Ability, CardState } from '../types';

describe('Starter Mouth of Sauron — vague 3', () => {
    it('12C78 Wrathful Hillman : pas plaines → CHOOSE_ONE crépuscule / défausse', () => {
        const text =
            'Each time this minion is assigned to a skirmish, if it is not at a plains site, remove <symbol>twilight2</symbol> or discard this minion.';
        const parsed = parseAbilities(text, 'Wrathful Hillman', '12C78');
        expect(parsed).toEqual([
            expect.objectContaining({
                trigger: { type: 'WHEN_ASSIGNED' },
                requiresNotAtSiteKeyword: 'PLAINS',
                effects: [
                    expect.objectContaining({
                        type: 'CHOOSE_ONE',
                        options: [
                            expect.objectContaining({
                                effects: [
                                    {
                                        type: 'REMOVE_TWILIGHT',
                                        count: 2,
                                    },
                                ],
                            }),
                            expect.objectContaining({
                                effects: [
                                    {
                                        type: 'DISCARD',
                                        count: 1,
                                        target: 'SELF',
                                    },
                                ],
                            }),
                        ],
                    }),
                ],
            }),
        ]);

        const card = getCardById('12C78')!;
        expect(card.abilities?.[0]).toMatchObject(parsed![0]!);

        const hillman = {
            ...card,
            instanceId: 'hillman',
        } as CardState;
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            keywords: ['RING-BEARER'],
        });
        const G = createGameState({
            path: [
                createSite({
                    id: 'site',
                    siteNumber: 1,
                    keywords: ['BATTLEGROUND'],
                }),
            ],
            twilightPool: 4,
            battlefield: [hillman],
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 0,
                    fellowshipArea: [frodo],
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });

        resolveWhenAssigned(G, hillman, 'FREE_PEOPLE', frodo);
        expect(G.pendingForcedChoice?.playerId).toBe('1');
        expect(G.pendingForcedChoice?.options).toHaveLength(2);

        expect(resolveForcedChoice(G, '1', 0)).toBe(true);
        expect(G.twilightPool).toBe(2);
        expect(G.battlefield).toContainEqual(
            expect.objectContaining({ instanceId: 'hillman' })
        );
    });

    it('12C78 : sur plaines → pas d’effet ; crépuscule insuffisant → défausse seule', () => {
        const card = getCardById('12C78')!;
        const ability = card.abilities![0]! as Ability;
        const hillman = {
            ...card,
            instanceId: 'hillman',
        } as CardState;
        const frodo = createCompanion({ id: 'frodo', instanceId: 'frodo' });

        const plains = createGameState({
            path: [
                createSite({
                    id: 'plains',
                    siteNumber: 1,
                    keywords: ['PLAINS'],
                }),
            ],
            twilightPool: 4,
            battlefield: [hillman],
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 0,
                    fellowshipArea: [frodo],
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });
        expect(
            abilityMeetsPlayRestrictions(plains, hillman, ability)
        ).toBe(false);
        resolveWhenAssigned(plains, hillman, 'SHADOW', frodo);
        expect(plains.pendingForcedChoice).toBeUndefined();
        expect(plains.twilightPool).toBe(4);

        const dry = createGameState({
            path: [
                createSite({
                    id: 'fort',
                    siteNumber: 1,
                    keywords: ['BATTLEGROUND'],
                }),
            ],
            twilightPool: 1,
            battlefield: [hillman],
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 0,
                    fellowshipArea: [frodo],
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });
        resolveWhenAssigned(dry, hillman, 'FREE_PEOPLE', frodo);
        // Crépuscule insuffisant : toaster avec la défausse seule (pas d’auto).
        expect(dry.pendingForcedChoice?.playerId).toBe('1');
        expect(dry.pendingForcedChoice?.options).toHaveLength(1);
        expect(dry.battlefield).toContainEqual(
            expect.objectContaining({ instanceId: 'hillman' })
        );
    });

    it('12C160 Worthy of Mordor : −1 crépuscule → Uruk muster jusqu’au ralliement', () => {
        const text =
            'At the start of the regroup phase, you may remove <symbol>twilight1</symbol> to make an <symbol>urukhai</symbol> minion gain **muster** until the end of the regroup phase.';
        const parsed = parseAbilities(text, 'Worthy of Mordor', '12C160');
        expect(parsed).toEqual([
            expect.objectContaining({
                phases: ['START_OF_REGROUP'],
                optional: true,
                cost: [{ removeTwilight: 1 }],
                effects: [
                    expect.objectContaining({
                        type: 'ADD_TEMP_KEYWORD',
                        keyword: 'MUSTER',
                        target: [['URUK-HAI', 'MINION']],
                        expiresAtPhase: 'REGROUP',
                    }),
                ],
            }),
        ]);

        const condition = {
            ...getCardById('12C160')!,
            instanceId: 'worthy',
        } as CardState;
        const ability = condition.abilities![0]! as Ability;
        const uruk = createMinion({
            id: 'uruk',
            instanceId: 'uruk',
            culture: 'URUK-HAI',
            race: 'URUK-HAI',
            keywords: ['URUK-HAI'],
        });
        const G = createGameState({
            twilightPool: 3,
            battlefield: [uruk],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', { supportArea: [condition] }),
            },
        });

        expect(canPayAbilityCost(G, condition, ability.cost)).toBe(true);
        expect(payAbilityCost(G, condition, ability.cost)).toBe(true);
        expect(G.twilightPool).toBe(2);
        expect(
            applyAbilityEffect(G, condition, ability, 'uruk')
        ).toBe(true);
        expect(getKeywordValue(uruk, 'MUSTER')).toBeGreaterThanOrEqual(0);
        expect(uruk.tempKeywords).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    keyword: 'MUSTER',
                    expiresAtPhase: 'REGROUP',
                }),
            ])
        );
    });

    it('11S97 Raging Dunlending : when played may exert → acharné ; WHILE 6 inchangé', () => {
        const text =
            'When you play this minion, you may exert it to make it fierce until the regroup phase.  While you can spot 6 companions, each <symbol>men</symbol> minion is **Fierce.**';
        const parsed = parseAbilities(text, 'Raging Dunlending', '11S97');
        expect(parsed).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    optional: true,
                    trigger: { type: 'WHEN_PLAYED' },
                    cost: [
                        {
                            exert: [{ count: 1, target: 'SELF' }],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_KEYWORD',
                            keyword: 'FIERCE',
                            target: 'SELF',
                            expiresAtPhase: 'REGROUP',
                        }),
                    ],
                }),
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        spot: [{ count: 6, target: [['COMPANION']] }],
                    },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_KEYWORD',
                            keyword: 'FIERCE',
                            target: [['MEN', 'MINION']],
                        }),
                    ],
                }),
            ])
        );

        const card = getCardById('11S97')!;
        const whenPlayed = card.abilities?.find(
            (ab) => ab.trigger?.type === 'WHEN_PLAYED'
        );
        expect(whenPlayed).toMatchObject({
            optional: true,
            cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
        });

        const raging = {
            ...card,
            instanceId: 'raging',
            wounds: 0,
            vitality: 3,
        } as CardState;
        const G = createGameState({
            battlefield: [raging],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        expect(payAbilityCost(G, raging, whenPlayed!.cost)).toBe(true);
        expect(raging.wounds).toBe(1);
        expect(applyAbilityEffect(G, raging, whenPlayed!)).toBe(true);
        expect(getKeywordValue(raging, 'FIERCE')).toBeGreaterThanOrEqual(0);
    });
});
