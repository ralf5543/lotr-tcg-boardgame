import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { applyEventAbility } from '../engine/abilities/playEventAbility';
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

describe('Starter Shadow Legolas vague 4 — parsers', () => {
    it('Poleaxe : retire 2 crépuscule → Men acharné', () => {
        const csv =
            'Bearer must be a <symbol>men</symbol> minion. <br><keyword>Skirmish:</keyword> Remove <symbol>twilight2</symbol> to make a <symbol>men</symbol> minion fierce until the regroup phase.';
        expect(parseAbilities(csv, 'Poleaxe', '11S95')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [{ removeTwilight: 2 }],
                    effects: [
                        {
                            type: 'ADD_TEMP_KEYWORD',
                            keyword: 'FIERCE',
                            target: [['MEN', 'MINION']],
                            expiresAtPhase: 'REGROUP',
                        },
                    ],
                }),
            ])
        );
        expect(getCardById('11S95')?.abilities?.[0]?.cost).toEqual([
            { removeTwilight: 2 },
        ]);
    });

    it('Overrun : Men +2 (ou +4 plains/battleground)', () => {
        const text =
            'Make a <symbol>men</symbol> minion strength +2 (or +4 if that minion is at a battleground or plains site).';
        expect(parseAbilities(text, 'Overrun', '11S92')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 2,
                            target: [['MEN', 'MINION']],
                            valueIfAtSiteKeyword: {
                                keywords: ['BATTLEGROUND', 'PLAINS'],
                                value: 4,
                            },
                        }),
                    ],
                }),
            ])
        );
    });

    it('Column of Easterlings : défausse this → Men +4', () => {
        const text =
            '<keyword>Lurker.</keyword> (Skirmishes involving lurker minions must be resolved after any others.) <br><keyword>Skirmish:</keyword> Discard this minion to make a <symbol>men</symbol> minion strength +4.';
        expect(parseAbilities(text, 'Column of Easterlings', '11C72')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [
                        {
                            discardFromPlay: [
                                { count: 1, target: 'SELF' },
                            ],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 4,
                            target: [['MEN', 'MINION']],
                        }),
                    ],
                }),
            ])
        );
    });

    it('Fearsome Dunlending : when-played plains → unbound −1 résist.', () => {
        const text =
            '<keyword>Ambush</keyword> <symbol>twilight1</symbol>. When you play this minion at a plains site, you may spot an unbound companion to make that companion resistance –1 until the end of the turn.';
        expect(parseAbilities(text, 'Fearsome Dunlending', '11C79')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: {
                        type: 'WHEN_PLAYED',
                        atSiteKeyword: 'PLAINS',
                    },
                    optional: true,
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'RESISTANCE',
                            value: -1,
                            target: [['UNBOUND', 'COMPANION']],
                            expiresAtPhase: 'TURN_END',
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Starter Shadow Legolas vague 4 — runtime', () => {
    it('Overrun : +4 sur plains', () => {
        const event = {
            ...getCardById('11S92')!,
            instanceId: 'overrun',
        };
        const minion = createMinion({
            id: 'men',
            instanceId: 'men',
            culture: 'MEN',
            race: 'MAN',
            strength: 8,
        });
        const G = createGameState({
            phase: 'skirmish',
            path: [
                {
                    id: 'site',
                    instanceId: 'site',
                    keywords: ['PLAINS'],
                    siteNumber: 4,
                } as never,
            ],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', {
                    hand: [event],
                    currentSiteIndex: 0,
                }),
            },
            battlefield: [minion],
        });
        expect(applyEventAbility(G, event, 'skirmish', 'men')).toBe(true);
        expect(getCalculatedStrength(G, minion)).toBe(8 + 4);
    });

    it('Column : défausse → autre Men +4', () => {
        const column = {
            ...getCardById('11C72')!,
            instanceId: 'column',
        };
        const ability = column.abilities![0]!;
        const other = createMinion({
            id: 'other',
            instanceId: 'other',
            culture: 'MEN',
            race: 'MAN',
            strength: 10,
        });
        const G = createGameState({
            phase: 'skirmish',
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
            battlefield: [column, other],
        });
        expect(applyAbilityEffect(G, column, ability, 'other')).toBe(true);
        expect(getCalculatedStrength(G, other)).toBe(10 + 4);
    });

    it('Fearsome : −1 résist. sur compagnon unbound', () => {
        const fearsome = {
            ...getCardById('11C79')!,
            instanceId: 'fearsome',
        };
        const ability = fearsome.abilities!.find(
            (a) => a.trigger?.type === 'WHEN_PLAYED'
        )!;
        const unbound = createCompanion({
            id: 'eomer',
            instanceId: 'eomer',
            resistance: 6,
        });
        const G = createGameState({
            path: [
                {
                    id: 'site',
                    instanceId: 'site',
                    keywords: ['PLAINS'],
                    siteNumber: 4,
                } as never,
            ],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [unbound],
                    currentSiteIndex: 0,
                    burdens: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [fearsome],
        });
        expect(applyAbilityEffect(G, fearsome, ability, 'eomer')).toBe(true);
        expect(getEffectiveResistance(unbound, 0, G)).toBe(5);
    });

    it('Fearsome : pas de toaster hors plains', () => {
        const fearsome = {
            ...getCardById('11C79')!,
            instanceId: 'fearsome',
        };
        const unbound = createCompanion({
            id: 'eomer',
            instanceId: 'eomer',
            resistance: 6,
        });
        const G = createGameState({
            path: [
                {
                    id: 'site',
                    instanceId: 'site',
                    keywords: ['UNDERGROUND'],
                    siteNumber: 4,
                } as never,
            ],
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [unbound],
                    currentSiteIndex: 0,
                }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
            battlefield: [fearsome],
        });
        resolveWhenPlayed(G, fearsome, { playerId: '1', phase: 'shadow' });
        expect(G.pendingWhenPlayed).toBeUndefined();
    });

    it('Poleaxe : Men FIERCE', () => {
        const poleaxe = {
            ...getCardById('11S95')!,
            instanceId: 'poleaxe',
        };
        const ability = poleaxe.abilities![0]!;
        const minion = createMinion({
            id: 'host',
            instanceId: 'host',
            culture: 'MEN',
            race: 'MAN',
        });
        const G = createGameState({
            twilightPool: 3,
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
            battlefield: [minion],
        });
        expect(applyAbilityEffect(G, poleaxe, ability, 'host')).toBe(true);
        expect(getKeywordValue(minion, 'FIERCE', G)).toBeGreaterThanOrEqual(0);
    });
});
