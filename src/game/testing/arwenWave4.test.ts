import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { getCostDesignationCandidates } from '../engine/abilities/designation';
import { resolveWhenPlayed } from '../engine/abilities/whenPlayed';
import { getKeywordValue } from '../engine/keywords/keywordUtils';
import {
    abilityMatchesTrigger,
    requestWounds,
} from '../engine/responseWindow';
import {
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';
import type { Ability, CardState } from '../types';

const SPEAR_TEXT =
    'Bearer must be an <symbol>orc</symbol> minion. <br>When you play this possession on a minion that has a twilight cost of 4 or more, add <symbol>twilight2</symbol>.';
const STRATEGIST_TEXT =
    '<keyword>Lurker.</keyword> <i>(Skirmishes involving lurker minions must be resolved after any others.)</i> <br><keyword>Maneuver:</keyword> Make an <symbol>orc</symbol> <keyword>lurker</keyword> minion lose\u00a0lurker until the regroup phase.';
const PICKET_TEXT =
    '<keyword>Lurker.</keyword> <i>(Skirmishes involving lurker minions must be resolved after any others.)</i><br><keyword>Response:</keyword> If another <symbol>orc</symbol> minion is about to take a wound, exert this minion to prevent that.';

describe('Starter Bloodlines Arwen — vague 4', () => {
    it('parse 12C96 / 12U97 / 13S118', () => {
        expect(parseAbilities(SPEAR_TEXT, 'Orc Spear', '12C96')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHEN_PLAYED',
                        hostMinTwilightCost: 4,
                    },
                    effects: [{ type: 'ADD_TWILIGHT', count: 2 }],
                }),
            ])
        );
        expect(
            parseAbilities(STRATEGIST_TEXT, 'Orc Strategist', '12U97')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['MANEUVER'],
                    cost: [
                        {
                            spot: [
                                {
                                    count: 1,
                                    target: [['ORC', 'LURKER', 'MINION']],
                                    mode: 'DESIGNATION',
                                },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'SUPPRESS_KEYWORD',
                            keyword: 'LURKER',
                            target: 'COST_TARGET',
                            expiresAtPhase: 'REGROUP',
                        },
                    ],
                }),
            ])
        );
        expect(
            parseAbilities(PICKET_TEXT, 'Picket Denizen', '13S118')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['RESPONSE'],
                    trigger: {
                        type: 'ABOUT_TO_WOUND',
                        target: [['ORC', 'MINION']],
                        excludeSource: true,
                    },
                    cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
                    effects: [{ type: 'PREVENT_WOUND' }],
                }),
            ])
        );
        expect(getCardById('12C96')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('12U97')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13S118')?.abilities?.length).toBeGreaterThan(0);
    });

    it('Lance Orque : +2 crépuscule sur hôte ≥4, rien si <4', () => {
        const spearOn = {
            ...getCardById('12C96')!,
            instanceId: 'spear-on',
        } as CardState;
        const host4 = createMinion({
            id: 'host4',
            instanceId: 'host4',
            culture: 'ORC',
            race: 'ORC',
            twilightCost: 4,
            attachments: [spearOn],
        });
        const on4 = createGameState({
            phase: 'shadow',
            twilightPool: 3,
            battlefield: [host4],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        resolveWhenPlayed(on4, spearOn, { playerId: '1', phase: 'shadow' });
        expect(on4.twilightPool).toBe(5);

        const spearOff = {
            ...getCardById('12C96')!,
            instanceId: 'spear-off',
        } as CardState;
        const host3 = createMinion({
            id: 'host3',
            instanceId: 'host3',
            culture: 'ORC',
            race: 'ORC',
            twilightCost: 3,
            attachments: [spearOff],
        });
        const on3 = createGameState({
            phase: 'shadow',
            twilightPool: 3,
            battlefield: [host3],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        resolveWhenPlayed(on3, spearOff, { playerId: '1', phase: 'shadow' });
        expect(on3.twilightPool).toBe(3);
    });

    it('Stratège Orque : un Orque embusqué perd Embusqué jusqu’au ralliement', () => {
        const strategist = {
            ...getCardById('12U97')!,
            instanceId: 'strategist',
        } as CardState;
        const lurker = createMinion({
            id: 'lurker',
            instanceId: 'lurker',
            culture: 'ORC',
            race: 'ORC',
            keywords: ['LURKER'],
        });
        const plain = createMinion({
            id: 'plain',
            instanceId: 'plain',
            culture: 'ORC',
            race: 'ORC',
        });
        const ability = strategist.abilities![0] as Ability;
        const G = createGameState({
            phase: 'maneuver',
            battlefield: [strategist, lurker, plain],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        expect(
            getCostDesignationCandidates(G, strategist, ability, '1').map(
                (c) => c.instanceId
            )
        ).toEqual(['strategist', 'lurker']);
        expect(getKeywordValue(lurker, 'LURKER', G)).toBe(0);
        expect(
            applyAbilityEffect(
                G,
                strategist,
                ability,
                undefined,
                undefined,
                lurker.instanceId
            )
        ).toBe(true);
        expect(getKeywordValue(lurker, 'LURKER', G)).toBe(-1);

        const self = {
            ...getCardById('12U97')!,
            instanceId: 'strategist-self',
        } as CardState;
        const selfGame = createGameState({
            phase: 'maneuver',
            battlefield: [self],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        expect(
            getCostDesignationCandidates(
                selfGame,
                self,
                self.abilities![0] as Ability,
                '1'
            ).map((c) => c.instanceId)
        ).toEqual(['strategist-self']);
        expect(getKeywordValue(self, 'LURKER', selfGame)).toBe(0);
        expect(
            applyAbilityEffect(
                selfGame,
                self,
                self.abilities![0] as Ability,
                undefined,
                undefined,
                self.instanceId
            )
        ).toBe(true);
        expect(getKeywordValue(self, 'LURKER', selfGame)).toBe(-1);
    });

    it('Milice du Piquet : empêche la blessure d’un autre Orque, pas la sienne', () => {
        const picket = {
            ...getCardById('13S118')!,
            instanceId: 'picket',
        } as CardState;
        const other = createMinion({
            id: 'other-orc',
            instanceId: 'other-orc',
            culture: 'ORC',
            race: 'ORC',
            vitality: 3,
        });
        const ability = picket.abilities![0] as Ability;
        const G = createGameState({
            phase: 'skirmish',
            battlefield: [picket, other],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        expect(requestWounds(G, other, 1)).toBe('WAITING');
        expect(
            abilityMatchesTrigger(ability, G.pendingEvent, picket, G)
        ).toBe(true);

        const self = createGameState({
            phase: 'skirmish',
            battlefield: [picket],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
        });
        expect(requestWounds(self, picket, 1)).toBe('APPLIED');
        expect(picket.wounds || 0).toBe(1);
        expect(
            abilityMatchesTrigger(
                ability,
                {
                    type: 'ABOUT_TO_WOUND',
                    targetId: 'picket',
                    remaining: 1,
                },
                picket,
                self
            )
        ).toBe(false);
    });
});
