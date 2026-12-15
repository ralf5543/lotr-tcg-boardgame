import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { resolveWhenPlayed } from '../engine/abilities/whenPlayed';
import { getKeywordValue } from '../engine/keywords/keywordUtils';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import { getEffectiveResistance } from '../../utils/cardStats';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';

const DOMINATOR_TEXT =
    '<keyword>Damage +1.</keyword><br><keyword>Skirmish:</keyword> Exert this minion to make it strength +1 for each <symbol>urukhai</symbol> Uruk-hai you spot (or +2 for each if you can spot a companion who has resistance 3 or less).';

const DESECRATOR_TEXT =
    '<keyword>Damage +1.</keyword> Each unbound companion is resistance –2 for each wound he or she has.';

const WEAPON_TEXT =
    'Bearer must be an <symbol>urukhai</symbol> minion. When you play this possession on a minion that has a twilight cost of 4 or more, draw a card.';

describe('Starter Black Rider Saruman — vague 2', () => {
    it('12S152 Dominator : Damage +1 + exert → +1/uruk (or +2 si résist. ≤3)', () => {
        expect(
            parseAbilities(DOMINATOR_TEXT, 'Uruk Dominator', '12S152')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [
                        {
                            exert: [
                                expect.objectContaining({
                                    count: 1,
                                    target: 'SELF',
                                }),
                            ],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 1,
                            target: 'SELF',
                            perSpot: expect.objectContaining({
                                target: expect.any(Array),
                            }),
                            valueIfSpot: {
                                count: 1,
                                target: [['COMPANION']],
                                value: 2,
                                resistanceAtMost: 3,
                            },
                        }),
                    ],
                }),
            ])
        );

        const card = getCardById('12S152')!;
        expect(card.keywords).toContain('DAMAGE +1');
        const ability = card.abilities![0]!;

        const dominator = {
            ...card,
            instanceId: 'dom',
            vitality: 3,
            wounds: 0,
        };
        const otherUruk = createMinion({
            id: 'other',
            instanceId: 'other',
            culture: 'URUK-HAI',
            race: 'URUK-HAI',
            strength: 8,
        });
        const lowRes = createCompanion({
            id: 'merry',
            instanceId: 'merry',
            resistance: 3,
        });
        const base = Number(dominator.strength) || 0;

        const G = createGameState({
            phase: 'skirmish',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [lowRes],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [dominator, otherUruk],
        });
        expect(applyAbilityEffect(G, dominator, ability)).toBe(true);
        // 2 uruks × +2 (compagnon résist. ≤3)
        expect(getCalculatedStrength(G, dominator)).toBe(base + 4);
    });

    it('12S151 Desecrator : unbound −2 résist. / blessure', () => {
        expect(
            parseAbilities(DESECRATOR_TEXT, 'Uruk Desecrator', '12S151')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHILE' },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'RESISTANCE',
                            value: -2,
                            target: [['UNBOUND', 'COMPANION']],
                            perWounds: true,
                        }),
                    ],
                }),
            ])
        );

        const desecrator = {
            ...getCardById('12S151')!,
            instanceId: 'des',
        };
        const unbound = createCompanion({
            id: 'maggot',
            instanceId: 'maggot',
            resistance: 6,
            wounds: 2,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [unbound],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [desecrator],
        });
        expect(getEffectiveResistance(unbound, 0, G)).toBe(6 - 4);
    });

    it('12C159 Weapon : play sur séide crépuscule ≥4 → pioche', () => {
        expect(
            parseAbilities(WEAPON_TEXT, 'Weapon of Opportunity', '12C159')
        ).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHEN_PLAYED',
                        hostMinTwilightCost: 4,
                    },
                    effects: [{ type: 'DRAW', count: 1 }],
                }),
            ])
        );

        const weapon = {
            ...getCardById('12C159')!,
            instanceId: 'weapon',
        };
        const host = createMinion({
            id: 'host',
            instanceId: 'host',
            culture: 'URUK-HAI',
            race: 'URUK-HAI',
            twilightCost: 4,
            attachments: [weapon],
        });
        const G = createGameState({
            phase: 'shadow',
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    deck: [
                        createMinion({ id: 'top', instanceId: 'top' }),
                    ],
                    hand: [],
                }),
            },
            battlefield: [host],
        });
        resolveWhenPlayed(G, weapon, { playerId: '1', phase: 'shadow' });
        expect(G.players['1']!.hand).toHaveLength(1);
        expect(G.players['1']!.deck).toHaveLength(0);
    });

    it('11C202 Escouade : Damage +1 si résist. effective ≤4 (Desecrator)', () => {
        const squad = {
            ...getCardById('11C202')!,
            instanceId: 'squad',
        };
        const desecrator = {
            ...getCardById('12S151')!,
            instanceId: 'des',
        };
        // Base 6 ; Desecrator −4 (2 blessures) → effective 2 ≤ 4.
        const unbound = createCompanion({
            id: 'maggot',
            instanceId: 'maggot',
            resistance: 6,
            wounds: 2,
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [unbound],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [squad, desecrator],
            skirmishes: [
                {
                    id: 'sk-squad',
                    companionId: 'maggot',
                    minionIds: ['squad'],
                },
            ],
            activeSkirmishId: 'sk-squad',
        });
        expect(getEffectiveResistance(unbound, 0, G)).toBe(2);
        // Imprimé Damage +1 + While → +1 = valeur 2 (DAMAGE +2 total).
        expect(getKeywordValue(squad, 'DAMAGE', G)).toBe(2);
    });

    it('12C159 : pas de pioche si crépuscule hôte < 4', () => {
        const weapon = {
            ...getCardById('12C159')!,
            instanceId: 'weapon',
        };
        const host = createMinion({
            id: 'host',
            instanceId: 'host',
            culture: 'URUK-HAI',
            twilightCost: 3,
            attachments: [weapon],
        });
        const G = createGameState({
            phase: 'shadow',
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    deck: [
                        createMinion({ id: 'top', instanceId: 'top' }),
                    ],
                    hand: [],
                }),
            },
            battlefield: [host],
        });
        resolveWhenPlayed(G, weapon, { playerId: '1', phase: 'shadow' });
        expect(G.players['1']!.hand).toHaveLength(0);
        expect(G.players['1']!.deck).toHaveLength(1);
    });
});
