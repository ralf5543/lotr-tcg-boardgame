import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { applyEndOfTurnTriggers } from '../engine/abilities/endOfTurn';
import { afterCardPlayed } from '../engine/abilities/eachTimeYouPlay';
import { applyStartOfSkirmishTriggers } from '../engine/abilities/startOfSkirmish';
import { acceptPendingWhenPlayed } from '../engine/abilities/whenPlayed';
import { getEffectiveStrength } from '../../utils/cardStats';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';
import type { Ability, CardState } from '../types';

const SHROUDED_TEXT =
    '<keyword>Response:</keyword> If you play an event during a skirmish involving this companion, exert this companion to place that event on top of your draw deck.';
const CITY_TEXT =
    'At the end of your turn, discard this from play if the fellowship did not move more than once this turn. At the start of each skirmish involving an Elf and a wounded minion, you may draw a card.';
const STANDING_TEXT =
    '<keyword>Skirmish:</keyword> Discard this condition from play to make a minion skirmishing an Elf strength –1 for each of the following that is true: it is skirmishing a companion who has resistance 4 or more; it is wounded; you can spot an Elf archer; the fellowship is at a forest site.';

describe('Starter Bloodlines Arwen — vague 3', () => {
    it('parse 13C23 / 13C12 / 13C25', () => {
        expect(parseAbilities(SHROUDED_TEXT, 'Shrouded Elf', '13C23')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['RESPONSE'],
                    optional: true,
                    trigger: {
                        type: 'YOU_PLAY',
                        played: [['EVENT']],
                        duringSkirmishInvolving: 'SELF',
                    },
                    cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
                    effects: [
                        {
                            type: 'PLACE_FROM_DISCARD_ON_DECK',
                            position: 'TOP',
                            target: [['EVENT']],
                            lastPlayed: true,
                        },
                    ],
                }),
            ])
        );
        expect(parseAbilities(CITY_TEXT, 'City of the Trees', '13C12')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'END_OF_TURN',
                        yourTurn: true,
                        ifFellowshipMovedAtMostOnce: true,
                    },
                    effects: [{ type: 'DISCARD', count: 1, target: 'SELF' }],
                }),
                expect.objectContaining({
                    optional: true,
                    trigger: {
                        type: 'START_OF_SKIRMISH',
                        involving: [['ELF']],
                        alsoInvolving: [['MINION']],
                        alsoInvolvingWounded: true,
                    },
                    effects: [{ type: 'DRAW', count: 1 }],
                }),
            ])
        );
        expect(parseAbilities(STANDING_TEXT, 'Standing Tall', '13C25')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [
                        {
                            discardFromPlay: [{ count: 1, target: 'SELF' }],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: -1,
                            target: [['MINION']],
                            skirmishingWith: [['ELF']],
                            perTrueConditions: [
                                {
                                    kind: 'skirmishingCompanionMinResistance',
                                    min: 4,
                                },
                                { kind: 'targetWounded' },
                                {
                                    kind: 'spot',
                                    target: [['ELF', 'ARCHER']],
                                },
                                {
                                    kind: 'fellowshipAtSiteKeyword',
                                    keyword: 'FOREST',
                                },
                            ],
                        }),
                    ],
                }),
            ])
        );
        expect(getCardById('13C23')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13C12')?.abilities?.length).toBeGreaterThan(1);
        expect(getCardById('13C25')?.abilities?.length).toBeGreaterThan(0);
    });

    it('Elfe Voilé : replace l’événement joué sur la pioche', () => {
        const elf = {
            ...getCardById('13C23')!,
            instanceId: 'shrouded',
        } as CardState;
        const event = {
            ...getCardById('13C14')!,
            instanceId: 'shot',
        } as CardState;
        const minion = createMinion({ id: 'orc', instanceId: 'orc' });
        const G = createGameState({
            battlefield: [minion],
            lastPlayedCardId: 'shot',
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'shrouded',
                    minionIds: ['orc'],
                },
            ],
            activeSkirmishId: 'sk1',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [elf],
                    discard: [event],
                    deck: [],
                }),
                '1': createPlayerState('1'),
            },
        });
        afterCardPlayed(G, event, { playerId: '0', phase: 'skirmish' });
        expect(G.pendingWhenPlayed?.abilityId).toMatch(/13C23/);
        expect(acceptPendingWhenPlayed(G, '0')).toBe(true);
        expect(elf.wounds || 0).toBe(1);
        expect(G.players['0']!.deck[0]?.instanceId).toBe('shot');
        expect(
            G.players['0']!.discard.some((c) => c.instanceId === 'shot')
        ).toBe(false);
    });

    it('Cité des Arbres : pioche si Elfe vs séide blessé ; défausse si ≤1 déplacement', () => {
        const city = {
            ...getCardById('13C12')!,
            instanceId: 'city',
        } as CardState;
        const elf = createCompanion({
            id: 'elf',
            instanceId: 'elf',
            culture: 'ELVEN',
            race: 'ELF',
        });
        const wounded = createMinion({
            id: 'wounded',
            instanceId: 'wounded',
            wounds: 1,
        });
        const healthy = createMinion({
            id: 'healthy',
            instanceId: 'healthy',
        });
        const drawn = createCompanion({
            id: 'drawn',
            instanceId: 'drawn',
        });
        const vsWounded = createGameState({
            battlefield: [wounded, healthy],
            skirmishes: [
                {
                    id: 'sk-w',
                    companionId: 'elf',
                    minionIds: ['wounded'],
                },
                {
                    id: 'sk-h',
                    companionId: 'elf',
                    minionIds: ['healthy'],
                },
            ],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [elf],
                    supportArea: [city],
                    deck: [drawn],
                    hand: [],
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(applyStartOfSkirmishTriggers(vsWounded, 'sk-h')).toBe(false);
        expect(vsWounded.pendingWhenPlayed).toBeUndefined();
        expect(applyStartOfSkirmishTriggers(vsWounded, 'sk-w')).toBe(true);
        expect(acceptPendingWhenPlayed(vsWounded, '0')).toBe(true);
        expect(
            vsWounded.players['0']!.hand.some((c) => c.instanceId === 'drawn')
        ).toBe(true);

        const once = {
            ...getCardById('13C12')!,
            instanceId: 'city-once',
        } as CardState;
        const endOnce = createGameState({
            endedTurnPlayerId: '0',
            movesAtTurnEnd: 1,
            players: {
                '0': createPlayerState('0', { supportArea: [once] }),
                '1': createPlayerState('1'),
            },
        });
        applyEndOfTurnTriggers(endOnce);
        expect(
            endOnce.players['0']!.supportArea.some(
                (c) => c.instanceId === 'city-once'
            )
        ).toBe(false);

        const twice = {
            ...getCardById('13C12')!,
            instanceId: 'city-twice',
        } as CardState;
        const endTwice = createGameState({
            endedTurnPlayerId: '0',
            movesAtTurnEnd: 2,
            players: {
                '0': createPlayerState('0', { supportArea: [twice] }),
                '1': createPlayerState('1'),
            },
        });
        applyEndOfTurnTriggers(endTwice);
        expect(
            endTwice.players['0']!.supportArea.some(
                (c) => c.instanceId === 'city-twice'
            )
        ).toBe(true);
    });

    it('De Toute sa Hauteur : −1 par affirmation vraie', () => {
        const standing = {
            ...getCardById('13C25')!,
            instanceId: 'standing',
        } as CardState;
        const elf = createCompanion({
            id: 'elf',
            instanceId: 'elf',
            culture: 'ELVEN',
            race: 'ELF',
            resistance: 6,
            keywords: ['ARCHER'],
        });
        const minion = createMinion({
            id: 'orc',
            instanceId: 'orc',
            strength: 8,
            wounds: 1,
        });
        const ability = standing.abilities![0] as Ability;
        const forest = createSite({
            id: 'forest',
            instanceId: 'forest',
            keywords: ['FOREST'],
        });
        const allTrue = createGameState({
            path: [forest, null, null, null, null, null, null, null, null],
            currentSiteIndex: 0,
            battlefield: [minion],
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'elf',
                    minionIds: ['orc'],
                },
            ],
            activeSkirmishId: 'sk1',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [elf],
                    supportArea: [standing],
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(applyAbilityEffect(allTrue, standing, ability, ['orc'])).toBe(
            true
        );
        expect(getEffectiveStrength(minion, allTrue)).toBe(4);

        const minion2 = createMinion({
            id: 'orc2',
            instanceId: 'orc2',
            strength: 8,
        });
        const elf2 = createCompanion({
            id: 'elf2',
            instanceId: 'elf2',
            culture: 'ELVEN',
            race: 'ELF',
            resistance: 6,
        });
        const partial = createGameState({
            path: [forest, null, null, null, null, null, null, null, null],
            currentSiteIndex: 0,
            battlefield: [minion2],
            skirmishes: [
                {
                    id: 'sk2',
                    companionId: 'elf2',
                    minionIds: ['orc2'],
                },
            ],
            activeSkirmishId: 'sk2',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [elf2],
                    supportArea: [standing],
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(applyAbilityEffect(partial, standing, ability, ['orc2'])).toBe(
            true
        );
        // résist. ≥4 + forêt ; pas blessé, pas d’archer
        expect(getEffectiveStrength(minion2, partial)).toBe(6);
    });
});
