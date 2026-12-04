import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import {
    createCompanion,
    createGameState,
    createPlayerState,
} from './createGameState';

describe('Rohan / Uruk deck vague 1 — parsers', () => {
    it('Éowyn 11S146 : victoire → chaque autre Homme Rohan +1 jusqu’au regroupement', () => {
        const text =
            getCardById('11S146')?.i18n?.en?.gameText ||
            'Each time Éowyn wins a skirmish, each other <symbol>rohan</symbol> Man is strength +1 until the regroup phase.';
        expect(parseAbilities(text, 'Éowyn', '11S146')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WINS_SKIRMISH', winner: 'SELF' },
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 1,
                            target: [['ROHAN', 'MAN']],
                            all: true,
                            excludeSource: true,
                            expiresAtPhase: 'REGROUP',
                        }),
                    ],
                }),
            ])
        );
    });

    it('Soldat 11S152 : when played → chaque compagnon Rohan +2 jusqu’au regroupement', () => {
        const text =
            getCardById('11S152')?.i18n?.en?.gameText ||
            'When you play this companion, each <symbol>rohan</symbol> companion is strength +2 until the regroup phase.';
        expect(parseAbilities(text, 'Riddermark Soldier', '11S152')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 2,
                            target: [['ROHAN', 'COMPANION']],
                            all: true,
                            expiresAtPhase: 'REGROUP',
                        }),
                    ],
                }),
            ])
        );
    });

    it('Éomer 11U145 : déplacement → affaiblir → renvoyer un séide en main', () => {
        const text =
            getCardById('11U145')?.i18n?.en?.gameText ||
            "While you can spot a <symbol>rohan</symbol> Man, Éomer's twilight cost is –1. Each time the fellowship moves, you may exert Éomer to return a minion to its owner's hand.";
        expect(parseAbilities(text, 'Éomer', '11U145')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'FELLOWSHIP_MOVES' },
                    optional: true,
                    cost: [
                        expect.objectContaining({
                            exert: [
                                expect.objectContaining({
                                    count: 1,
                                    target: 'SELF',
                                }),
                            ],
                        }),
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'RETURN_TO_HAND',
                            target: [['MINION']],
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Rohan / Uruk deck vague 1 — runtime', () => {
    it('Éowyn : buff les autres Hommes Rohan, pas elle', () => {
        const ability = {
            id: '11S146:test',
            phases: ['RESPONSE'] as string[],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT' as const,
                    stat: 'STRENGTH' as const,
                    value: 1,
                    target: [['ROHAN', 'MAN']] as string[][],
                    all: true,
                    excludeSource: true,
                    expiresAtPhase: 'REGROUP' as const,
                },
            ],
            source: 'SELF' as const,
        };
        const eowyn = createCompanion({
            id: '11S146',
            instanceId: 'eowyn',
            title: 'Éowyn',
            culture: 'ROHAN',
            race: 'MAN',
            strength: 6,
            abilities: [ability],
        });
        const eomer = createCompanion({
            id: '11U145',
            instanceId: 'eomer',
            title: 'Éomer',
            culture: 'ROHAN',
            race: 'MAN',
            strength: 7,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [eowyn, eomer],
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(applyAbilityEffect(G, eowyn, ability)).toBe(true);
        expect(getCalculatedStrength(G, eomer)).toBe(8);
        expect(getCalculatedStrength(G, eowyn)).toBe(6);
    });

    it('Soldat : buff tous les compagnons Rohan y compris soi', () => {
        const ability = {
            id: '11S152:test',
            phases: [] as string[],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT' as const,
                    stat: 'STRENGTH' as const,
                    value: 2,
                    target: [['ROHAN', 'COMPANION']] as string[][],
                    all: true,
                    expiresAtPhase: 'REGROUP' as const,
                },
            ],
            source: 'SELF' as const,
        };
        const soldier = createCompanion({
            id: '11S152',
            instanceId: 'soldier',
            culture: 'ROHAN',
            race: 'MAN',
            strength: 5,
            abilities: [ability],
        });
        const eowyn = createCompanion({
            id: '11S146',
            instanceId: 'eowyn2',
            culture: 'ROHAN',
            race: 'MAN',
            strength: 6,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [soldier, eowyn],
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(applyAbilityEffect(G, soldier, ability)).toBe(true);
        expect(getCalculatedStrength(G, soldier)).toBe(7);
        expect(getCalculatedStrength(G, eowyn)).toBe(8);
    });
});
