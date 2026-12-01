import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import {
    createCompanion,
    createGameState,
    createPlayerState,
} from './createGameState';

describe('Shadows deck vague 3 — parsers', () => {
    it('Pledge of Loyalty : +2 ou +3 si résistance ≥4', () => {
        expect(
            parseAbilities(
                'Make a <symbol>gondor</symbol> companion strength +2 (or +3 if he or she has resistance 4 or more).',
                'Pledge of Loyalty',
                '11S64'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 2,
                            valueIfResistance: { min: 4, value: 3 },
                        }),
                    ],
                }),
            ])
        );
    });

    it('Battle Cry : +2 ou +3 vs séide avec bonus de dégâts', () => {
        expect(
            parseAbilities(
                'Make a ranger strength +2 (or +3 if he or she is skirmishing a minion who has a damage bonus).',
                'Battle Cry',
                '11S56'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 2,
                            valueIfSkirmishing: {
                                value: 3,
                                match: [['MINION', 'DAMAGE']],
                            },
                        }),
                    ],
                }),
            ])
        );
    });

    it('Much-needed Rest : soigne chaque Gondor résistance ≥5', () => {
        expect(
            parseAbilities(
                'Heal each <symbol>gondor</symbol> companion who has resistance 5 or more.',
                'Much-needed Rest',
                '11C63'
            )
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'HEAL',
                            all: true,
                            minResistance: 5,
                            target: [['GONDOR', 'COMPANION']],
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Shadows deck vague 3 — runtime', () => {
    it('valueIfResistance applique +3 si rés. ≥ seuil', () => {
        const ability = {
            id: '11S64:test',
            phases: [] as string[],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT' as const,
                    stat: 'STRENGTH' as const,
                    value: 2,
                    target: [['GONDOR', 'COMPANION']] as string[][],
                    expiresAtPhase: 'SKIRMISH' as const,
                    valueIfResistance: { min: 4, value: 3 },
                },
            ],
            source: 'SELF' as const,
        };
        const aragorn = createCompanion({
            id: '11S53',
            instanceId: 'ara-1',
            culture: 'GONDOR',
            resistance: 8,
            keywords: ['RANGER'],
        });
        const event = createCompanion({
            id: '11S64',
            instanceId: 'ev-1',
            kind: 'FREE_PEOPLE',
            type: 'EVENT',
            abilities: [ability],
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    burdens: 0,
                    fellowshipArea: [aragorn],
                }),
            },
        });
        applyAbilityEffect(G, event, ability, [aragorn.instanceId!]);
        const mod = G.tempModifiers?.find((m) =>
            m.id.startsWith('11S64:test')
        );
        expect(mod?.value).toBe(3);
    });

    it('HEAL all respecte minResistance', () => {
        const ability = {
            id: '11C63:test',
            phases: [] as string[],
            cost: [],
            effects: [
                {
                    type: 'HEAL' as const,
                    count: 1,
                    all: true,
                    minResistance: 5,
                    target: [['GONDOR', 'COMPANION']] as string[][],
                },
            ],
            source: 'SELF' as const,
        };
        const high = createCompanion({
            id: '11S53',
            instanceId: 'high-1',
            culture: 'GONDOR',
            resistance: 8,
            wounds: 2,
        });
        const low = createCompanion({
            id: 'low',
            instanceId: 'low-1',
            culture: 'GONDOR',
            resistance: 3,
            wounds: 2,
        });
        const event = createCompanion({
            id: '11C63',
            instanceId: 'rest-1',
            kind: 'FREE_PEOPLE',
            type: 'EVENT',
            abilities: [ability],
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    burdens: 0,
                    fellowshipArea: [high, low],
                }),
            },
        });
        applyAbilityEffect(G, event, ability, []);
        const afterHigh = G.players['0']!.fellowshipArea.find(
            (c) => c.instanceId === 'high-1'
        );
        const afterLow = G.players['0']!.fellowshipArea.find(
            (c) => c.instanceId === 'low-1'
        );
        expect(afterHigh?.wounds).toBe(1);
        expect(afterLow?.wounds).toBe(2);
    });
});

describe('Shadows deck vague 3 — données converties', () => {
    it('cartes converties portent les abilities', () => {
        expect(getCardById('11S64')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            valueIfResistance: { min: 4, value: 3 },
                        }),
                    ],
                }),
            ])
        );
        expect(getCardById('11S56')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            valueIfSkirmishing: expect.objectContaining({
                                value: 3,
                            }),
                        }),
                    ],
                }),
            ])
        );
        expect(getCardById('11C63')?.abilities).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'HEAL',
                            minResistance: 5,
                            all: true,
                        }),
                    ],
                }),
            ])
        );
    });
});
