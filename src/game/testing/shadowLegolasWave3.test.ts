import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import {
    costAndEffectShareHandDesignation,
    getCostDesignationCandidates,
    getCostDesignationCount,
} from '../engine/abilities/designation';
import { applyEndOfTurnTriggers } from '../engine/abilities/endOfTurn';
import { applyEventAbility } from '../engine/abilities/playEventAbility';
import { getKeywordValue } from '../engine/keywords/keywordUtils';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import {
    createCompanion,
    createGameState,
    createPlayerState,
} from './createGameState';

describe('Starter Shadow Legolas vague 3 — parsers', () => {
    it('Dwarven Embassy : chaque compagnon Damage +1 + défausse fin de tour', () => {
        const text =
            'To play, spot a Dwarf. <br>Each companion is <keyword>Damage +1.</keyword> Discard this condition at the end of your turn.';
        expect(parseAbilities(text, 'Dwarven Embassy', '11C5')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHILE' },
                    effects: [
                        {
                            type: 'MODIFY_KEYWORD',
                            keyword: 'DAMAGE +1',
                            target: [['COMPANION']],
                        },
                    ],
                }),
                expect.objectContaining({
                    trigger: { type: 'END_OF_TURN', yourTurn: true },
                    effects: [
                        { type: 'DISCARD', count: 1, target: 'SELF' },
                    ],
                }),
            ])
        );
    });

    it('Fallen Lord : exert Porteur + Nain → force = résist. du Nain', () => {
        const text =
            getCardById('11U6')?.i18n?.en?.gameText ||
            "Exert the Ring-bearer and a Dwarf to make that Dwarf strength +X, where X equals that Dwarf's resistance.";
        expect(parseAbilities(text, 'Fallen Lord', '11U6')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    cost: [
                        {
                            exert: [
                                {
                                    count: 1,
                                    target: [['RING-BEARER']],
                                    mode: 'DESIGNATION',
                                },
                                {
                                    count: 1,
                                    target: [['DWARF']],
                                    mode: 'DESIGNATION',
                                },
                            ],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            valueFromTargetStat: 'RESISTANCE',
                            target: [['DWARF']],
                        }),
                    ],
                }),
            ])
        );
    });

    it('Harad Standard-bearer : retire 3 crépuscule → Damage +1', () => {
        const text =
            '<keyword>Skirmish:</keyword> Remove <symbol>twilight3</symbol> to make this minion **Damage +1.**';
        expect(
            parseAbilities(text, 'Harad Standard-bearer', '11S84')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [{ removeTwilight: 3 }],
                    effects: [
                        {
                            type: 'ADD_TEMP_KEYWORD',
                            keyword: 'DAMAGE +1',
                            target: 'SELF',
                            expiresAtPhase: 'SKIRMISH',
                        },
                    ],
                }),
            ])
        );
    });
});

describe('Starter Shadow Legolas vague 3 — runtime', () => {
    it('Dwarven Embassy : Damage +1 puis défausse en fin de tour', () => {
        const embassy = {
            ...getCardById('11C5')!,
            instanceId: 'embassy',
        };
        const companion = createCompanion({
            id: 'comp',
            instanceId: 'comp',
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [companion],
                    supportArea: [embassy],
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(getKeywordValue(companion, 'DAMAGE', G)).toBe(1);

        applyEndOfTurnTriggers(G);
        expect(
            G.players['0']!.supportArea.some((c) => c.instanceId === 'embassy')
        ).toBe(false);
        expect(
            G.players['0']!.discard.some((c) => c.instanceId === 'embassy')
        ).toBe(true);
        expect(getKeywordValue(companion, 'DAMAGE', G)).toBe(-1);
    });

    it('Fallen Lord : +résistance sur le Nain désigné', () => {
        const event = {
            ...getCardById('11U6')!,
            instanceId: 'fallen',
        };
        const ability = event.abilities![0]!;
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            keywords: ['RING-BEARER', 'RING-BOUND'],
            vitality: 4,
        });
        const dwarf = createCompanion({
            id: 'farin',
            instanceId: 'farin',
            race: 'DWARF',
            culture: 'DWARVEN',
            strength: 5,
            resistance: 7,
            vitality: 3,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo, dwarf],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(applyAbilityEffect(G, event, ability, ['farin'])).toBe(true);
        expect(getCalculatedStrength(G, dwarf)).toBe(5 + 7);
    });

    it('Fallen Lord : deux clics (Porteur + Nain), ordre libre', () => {
        const event = {
            ...getCardById('11U6')!,
            instanceId: 'fallen',
        };
        const ability = event.abilities![0]!;
        const frodo = createCompanion({
            id: 'frodo',
            instanceId: 'frodo',
            keywords: ['RING-BEARER', 'RING-BOUND'],
            vitality: 4,
        });
        const dwarf = createCompanion({
            id: 'farin',
            instanceId: 'farin',
            race: 'DWARF',
            culture: 'DWARVEN',
            strength: 5,
            resistance: 7,
            vitality: 3,
        });
        const G = createGameState({
            phase: 'skirmish',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [frodo, dwarf],
                    hand: [event],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
        });
        expect(costAndEffectShareHandDesignation(ability)).toBe(true);
        expect(getCostDesignationCount(ability)).toBe(2);
        expect(
            getCostDesignationCandidates(G, event, ability)
                .map((c) => c.instanceId)
                .sort()
        ).toEqual(['farin', 'frodo']);
        // Ordre Nain puis Porteur.
        expect(
            applyEventAbility(G, event, 'skirmish', ['farin', 'frodo'])
        ).toBe(true);
        expect(frodo.wounds).toBe(1);
        expect(dwarf.wounds).toBe(1);
        expect(getCalculatedStrength(G, dwarf)).toBe(5 + 7);
    });

    it('Harad Standard-bearer : Damage +1 jusqu’au combat', () => {
        const minion = {
            ...getCardById('11S84')!,
            instanceId: 'standard',
        };
        const ability = minion.abilities![0]!;
        const G = createGameState({
            twilightPool: 5,
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
            battlefield: [minion],
        });
        // applyAbilityEffect applique l’effet (le coût crépuscule est payé
        // en amont par payAbilityCost / activateAbility).
        expect(applyAbilityEffect(G, minion, ability)).toBe(true);
        expect(getKeywordValue(minion, 'DAMAGE', G)).toBeGreaterThanOrEqual(
            1
        );
    });
});
