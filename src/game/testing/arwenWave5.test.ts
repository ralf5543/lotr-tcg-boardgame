import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { applyEventAbility } from '../engine/abilities/playEventAbility';
import { getEffectDesignationCandidates } from '../engine/abilities/designation';
import { resolveForcedChoice } from '../engine/abilities/startOfSkirmish';
import {
    abilityMatchesTrigger,
    tryOpenCharacterDies,
} from '../engine/responseWindow';
import { applyWoundAndCheckDeath } from '../../utils/applyWoundAndCheckDeath';
import { getEffectiveStrength } from '../../utils/cardStats';
import { getWhileTwilightCostModifier } from '../logic/stats/mechanics/whileModifier';
import { getEffectiveTwilightCost } from '../../utils/roamingDetection';
import {
    createCard,
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';
import type { Ability, CardState } from '../types';

const SKULKER_TEXT =
    '<keyword>Lurker.</keyword> <i>(Skirmishes involving lurker minions must be resolved after any others.)</i> <br>Each skirmish event you play is twilight cost –1.';
const HOWLING_TEXT =
    '<keyword>Lurker.</keyword> <i>(Skirmishes involving lurker minions must be resolved before any others.)</i><br>Each time an <symbol>orc</symbol> minion is killed in a skirmish, you may make this minion strength +2 until the regroup phase.';
const WHATEVER_TEXT =
    'Make an <symbol>orc</symbol> Orc strength +2 (or +6 if you remove 2 burdens).';

describe('Starter Bloodlines Arwen — vague 5', () => {
    it('parse 12C95 / 13S109 / 13C121', () => {
        expect(parseAbilities(SKULKER_TEXT, 'Orc Skulker', '12C95')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHILE' },
                    effects: [
                        {
                            type: 'MODIFY_STAT',
                            stat: 'TWILIGHT_COST',
                            value: -1,
                            target: [['SKIRMISH', 'EVENT']],
                        },
                    ],
                }),
            ])
        );
        expect(parseAbilities(HOWLING_TEXT, 'Howling Orc', '13S109')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['RESPONSE'],
                    optional: true,
                    trigger: {
                        type: 'CHARACTER_DIES',
                        target: [['ORC', 'MINION']],
                        inSkirmish: true,
                    },
                    effects: [
                        {
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 2,
                            target: 'SELF',
                            expiresAtPhase: 'REGROUP',
                        },
                    ],
                }),
            ])
        );
        const whatever = parseAbilities(
            WHATEVER_TEXT,
            'Whatever Means',
            '13C121'
        );
        expect(whatever?.[0]?.effects?.[0]).toEqual(
            expect.objectContaining({
                type: 'CHOOSE_ONE',
                options: [
                    expect.objectContaining({
                        effects: [
                            expect.objectContaining({
                                type: 'ADD_TEMP_STAT',
                                value: 2,
                                target: [['ORC']],
                            }),
                        ],
                    }),
                    expect.objectContaining({
                        effects: [
                            { type: 'REMOVE_BURDENS', count: 2 },
                            expect.objectContaining({
                                type: 'ADD_TEMP_STAT',
                                value: 6,
                                target: [['ORC']],
                            }),
                        ],
                    }),
                ],
            })
        );
        expect(getCardById('12C95')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13S109')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13C121')?.abilities?.length).toBeGreaterThan(0);
    });

    it('Vadrouilleur Orque : événement de combat –1, pas un événement de manœuvre', () => {
        const skulker = {
            ...getCardById('12C95')!,
            instanceId: 'skulker',
        } as CardState;
        const skirmishEvent = {
            ...getCardById('11C140')!,
            instanceId: 'sis',
        } as CardState;
        const maneuverEvent = createCard({
            id: 'maneuver-event',
            instanceId: 'maneuver-event',
            kind: 'SHADOW',
            type: 'EVENT',
            phases: ['MANEUVER'],
            twilightCost: 1,
        });
        const fpSkirmishEvent = {
            ...getCardById('13C14')!,
            instanceId: 'final-shot',
        } as CardState;
        const withSkulker = createGameState({
            battlefield: [skulker],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        expect(getWhileTwilightCostModifier(withSkulker, skirmishEvent)).toBe(
            -1
        );
        expect(
            getEffectiveTwilightCost(
                skirmishEvent,
                0,
                getWhileTwilightCostModifier(withSkulker, skirmishEvent)
            )
        ).toBe(0);
        expect(getWhileTwilightCostModifier(withSkulker, maneuverEvent)).toBe(
            0
        );
        expect(getWhileTwilightCostModifier(withSkulker, fpSkirmishEvent)).toBe(
            0
        );

        const alone = createGameState({
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        expect(getWhileTwilightCostModifier(alone, skirmishEvent)).toBe(0);
    });

    it('Orque Hurlant : +2 si un Orque meurt en combat, pas à l’archerie', () => {
        const howling = {
            ...getCardById('13S109')!,
            instanceId: 'howling',
        } as CardState;
        const goblin = createMinion({
            id: 'goblin',
            instanceId: 'goblin',
            culture: 'ORC',
            race: 'ORC',
            vitality: 1,
        });
        const arwen = createCompanion({
            id: 'arwen',
            instanceId: 'arwen',
            culture: 'ELVEN',
            race: 'ELF',
        });
        const G = createGameState({
            battlefield: [howling, goblin],
            players: {
                '0': createPlayerState('0', { fellowshipArea: [arwen] }),
                '1': createPlayerState('1'),
            },
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'arwen',
                    minionIds: ['goblin'],
                },
            ],
            activeSkirmishId: 'sk1',
        });
        expect(applyWoundAndCheckDeath(G, goblin, 1)).toBe(true);
        expect(tryOpenCharacterDies(G)).toBe('WAITING');
        const ability = howling.abilities![0] as Ability;
        expect(
            abilityMatchesTrigger(ability, G.pendingEvent!, howling, G)
        ).toBe(true);
        expect(applyAbilityEffect(G, howling, ability)).toBe(true);
        expect(getEffectiveStrength(howling, G)).toBe(10);

        const archeryGoblin = createMinion({
            id: 'g2',
            instanceId: 'g2',
            culture: 'ORC',
            race: 'ORC',
            vitality: 1,
            isDead: true,
        });
        const archery = createGameState({
            battlefield: [howling, archeryGoblin],
            pendingEvent: {
                type: 'CHARACTER_DIES',
                deadCardId: 'g2',
            },
        });
        expect(
            abilityMatchesTrigger(
                ability,
                archery.pendingEvent!,
                howling,
                archery
            )
        ).toBe(false);
    });

    it('Peu Importe la Manière : désigner l’Orque, +2 ou fardeaux +6', () => {
        const event = {
            ...getCardById('13C121')!,
            instanceId: 'whatever',
        } as CardState;
        const orcA = createMinion({
            id: 'orc-a',
            instanceId: 'orc-a',
            culture: 'ORC',
            race: 'ORC',
            strength: 5,
        });
        const orcB = createMinion({
            id: 'orc-b',
            instanceId: 'orc-b',
            culture: 'ORC',
            race: 'ORC',
            strength: 5,
        });
        const ability = event.abilities![0] as Ability;
        const G = createGameState({
            phase: 'skirmish',
            activeSkirmishId: 'sk1',
            skirmishes: [
                { id: 'sk1', companionId: 'arwen', minionIds: ['orc-a'] },
            ],
            battlefield: [orcA, orcB],
            players: {
                '0': createPlayerState('0', {
                    burdens: 2,
                    fellowshipArea: [
                        createCompanion({
                            id: 'arwen',
                            instanceId: 'arwen',
                        }),
                    ],
                }),
                '1': createPlayerState('1', { hand: [event] }),
            },
        });
        expect(
            getEffectDesignationCandidates(G, event, ability).map(
                (card) => card.instanceId
            )
        ).toEqual(['orc-a', 'orc-b']);

        expect(applyEventAbility(G, event, 'skirmish', 'orc-a')).toBe(true);
        G.players['1']!.hand = [];
        G.players['1']!.discard = [event];
        expect(G.pendingForcedChoice?.options?.map((o) => o.label)).toEqual([
            'Force +2',
            'Retirer 2 points-fardeau et force +6',
        ]);
        expect(G.pendingForcedChoice?.effectChosenTargetId).toBe('orc-a');
        expect(resolveForcedChoice(G, '1', 1)).toBe(true);
        expect(G.players['0']?.burdens).toBe(0);
        expect(getEffectiveStrength(orcA, G)).toBe(11);
        expect(getEffectiveStrength(orcB, G)).toBe(5);

        const orcC = createMinion({
            id: 'orc-c',
            instanceId: 'orc-c',
            culture: 'ORC',
            race: 'ORC',
            strength: 5,
        });
        const orcD = createMinion({
            id: 'orc-d',
            instanceId: 'orc-d',
            culture: 'ORC',
            race: 'ORC',
            strength: 5,
        });
        const event2 = {
            ...getCardById('13C121')!,
            instanceId: 'whatever-2',
        } as CardState;
        const few = createGameState({
            phase: 'skirmish',
            battlefield: [orcC, orcD],
            players: {
                '0': createPlayerState('0', { burdens: 1 }),
                '1': createPlayerState('1', { hand: [event2] }),
            },
        });
        expect(applyEventAbility(few, event2, 'skirmish', 'orc-c')).toBe(true);
        few.players['1']!.hand = [];
        few.players['1']!.discard = [event2];
        expect(few.pendingForcedChoice).toBeUndefined();
        expect(getEffectiveStrength(orcC, few)).toBe(7);
        expect(few.players['0']?.burdens).toBe(1);
    });
});
