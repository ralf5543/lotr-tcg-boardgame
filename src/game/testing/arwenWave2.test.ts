import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { applyWoundAndCheckDeath } from '../../utils/applyWoundAndCheckDeath';
import { getEffectiveStrength } from '../../utils/cardStats';
import { canCardTakeWound } from '../logic/sites';
import {
    createCompanion,
    createGameState,
    createMinion,
} from './createGameState';
import type { Ability, CardState } from '../types';

const LORIEN_TEXT =
    'While another companion is assigned to a skirmish, during each skirmish, prevent all wounds to this companion after the first wound.';
const FINAL_SHOT_TEXT =
    'Make an <symbol>elven</symbol> companion strength +2 (or +5 if the fellowship has moved more than once this turn).';
const STRENGTH_TEXT =
    'Make an <symbol>orc</symbol> minion strength +2 (or +4 if it is a lurker).';

describe('Starter Bloodlines Arwen — vague 2', () => {
    it('parse 13S20 / 13C14 / 11C140', () => {
        expect(parseAbilities(LORIEN_TEXT, 'Lórien Protector', '13S20')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHILE',
                        anotherCompanionAssignedToSkirmish: true,
                    },
                    effects: [
                        {
                            type: 'LIMIT_WOUNDS_IN_SKIRMISH',
                            max: 1,
                            target: 'SELF',
                        },
                    ],
                }),
            ])
        );
        expect(parseAbilities(FINAL_SHOT_TEXT, 'Final Shot', '13C14')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 2,
                            valueIfFellowshipMovedMoreThanOnce: 5,
                            target: [['ELVEN', 'COMPANION']],
                        }),
                    ],
                }),
            ])
        );
        expect(
            parseAbilities(STRENGTH_TEXT, 'Strength in Shadows', '11C140')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 2,
                            valueIfTargetKeyword: {
                                keyword: 'LURKER',
                                value: 4,
                            },
                            target: [['ORC', 'MINION']],
                        }),
                    ],
                }),
            ])
        );
        expect(getCardById('13S20')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13C14')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('11C140')?.abilities?.length).toBeGreaterThan(0);
    });

    it('Protecteur : 2e blessure bloquée si un autre compagnon est assigné', () => {
        const protector = {
            ...getCardById('13S20')!,
            instanceId: 'protector',
        } as CardState;
        const arwen = createCompanion({
            id: 'arwen',
            instanceId: 'arwen',
            culture: 'ELVEN',
            race: 'ELF',
        });
        const orcA = createMinion({ id: 'orc-a', instanceId: 'orc-a' });
        const orcB = createMinion({ id: 'orc-b', instanceId: 'orc-b' });
        const G = createGameState({
            battlefield: [orcA, orcB],
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [protector, arwen],
                },
            },
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'protector',
                    minionIds: ['orc-a'],
                },
                {
                    id: 'sk2',
                    companionId: 'arwen',
                    minionIds: ['orc-b'],
                },
            ],
            activeSkirmishId: 'sk1',
        });
        expect(applyWoundAndCheckDeath(G, protector, 1)).toBe(false);
        expect(protector.wounds).toBe(1);
        expect(canCardTakeWound(G, protector)).toBe(false);
        expect(applyWoundAndCheckDeath(G, protector, 1)).toBe(false);
        expect(protector.wounds).toBe(1);

        const solo = {
            ...getCardById('13S20')!,
            instanceId: 'solo',
        } as CardState;
        const orcC = createMinion({ id: 'orc-c', instanceId: 'orc-c' });
        const alone = createGameState({
            battlefield: [orcC],
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [solo],
                },
            },
            skirmishes: [
                {
                    id: 'sk-solo',
                    companionId: 'solo',
                    minionIds: ['orc-c'],
                },
            ],
            activeSkirmishId: 'sk-solo',
        });
        expect(applyWoundAndCheckDeath(alone, solo, 1)).toBe(false);
        expect(canCardTakeWound(alone, solo)).toBe(true);
        expect(applyWoundAndCheckDeath(alone, solo, 1)).toBe(false);
        expect(solo.wounds).toBe(2);
    });

    it('Dernier Trait : +2, ou +5 si 2 déplacements', () => {
        const shot = {
            ...getCardById('13C14')!,
            instanceId: 'shot',
        } as CardState;
        const elf = createCompanion({
            id: 'elf',
            instanceId: 'elf',
            culture: 'ELVEN',
            race: 'ELF',
            strength: 6,
        });
        const ability = shot.abilities![0] as Ability;
        const once = createGameState({
            movesThisTurn: 1,
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [elf],
                },
            },
        });
        expect(applyAbilityEffect(once, shot, ability, ['elf'])).toBe(true);
        expect(getEffectiveStrength(elf, once)).toBe(8);

        const elf2 = createCompanion({
            id: 'elf2',
            instanceId: 'elf2',
            culture: 'ELVEN',
            race: 'ELF',
            strength: 6,
        });
        const twice = createGameState({
            movesThisTurn: 2,
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [elf2],
                },
            },
        });
        expect(applyAbilityEffect(twice, shot, ability, ['elf2'])).toBe(true);
        expect(getEffectiveStrength(elf2, twice)).toBe(11);
    });

    it('Force dans les Ténèbres : +2, ou +4 si embusqué', () => {
        const event = {
            ...getCardById('11C140')!,
            instanceId: 'sis',
        } as CardState;
        const goblin = createMinion({
            id: 'goblin',
            instanceId: 'goblin',
            culture: 'ORC',
            race: 'ORC',
            strength: 8,
        });
        const lurker = createMinion({
            id: 'lurker',
            instanceId: 'lurker',
            culture: 'ORC',
            race: 'ORC',
            strength: 5,
            keywords: ['LURKER'],
        });
        const ability = event.abilities![0] as Ability;
        const G = createGameState({
            battlefield: [goblin, lurker],
        });
        expect(applyAbilityEffect(G, event, ability, ['goblin'])).toBe(true);
        expect(getEffectiveStrength(goblin, G)).toBe(10);
        expect(applyAbilityEffect(G, event, ability, ['lurker'])).toBe(true);
        expect(getEffectiveStrength(lurker, G)).toBe(9);
    });
});
