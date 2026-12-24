import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { formatAbilityLabelParts } from '../engine/abilities/collectAbilities';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { getKeywordValue } from '../engine/keywords/keywordUtils';
import { confirmPendingReveal } from '../logic/pendingReveal';
import { getWhileResistanceBonus } from '../logic/stats/mechanics/whileModifier';
import { getEffectiveStrength } from '../../utils/cardStats';
import {
    createCompanion,
    createGameState,
    createMinion,
    createSite,
} from './createGameState';
import type { Ability, CardState } from '../types';

const ARWEN_TEXT =
    'While the fellowship is at a forest site, each of your other <symbol>elven</symbol> companions is resistance +1.\n**Skirmish:** Exert Arwen to make a minion she is skirmishing strength –1 for each other companion assigned to a skirmish.';
const RUMIL_TEXT =
    '**Maneuver:** Reveal the top card of your draw deck. If it is an <symbol>elven</symbol> card, Rúmil is an **archer** until the regroup phase.';
const OROPHIN_TEXT =
    'While Orophin is at a forest site and you can spot another Elf, Orophin is an **archer.**';

describe('Starter Bloodlines Arwen — vague 1', () => {
    it('parse 13S9 / 12C22 / 12C20', () => {
        expect(parseAbilities(ARWEN_TEXT, 'Arwen', '13S9')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHILE', atSiteKeyword: 'FOREST' },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'RESISTANCE',
                            value: 1,
                            excludeSource: true,
                            yours: true,
                        }),
                    ],
                }),
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: -1,
                            target: 'SKIRMISHING',
                            perSpot: expect.objectContaining({
                                assignedToSkirmish: true,
                                excludeSource: true,
                            }),
                        }),
                    ],
                }),
            ])
        );
        expect(parseAbilities(RUMIL_TEXT, 'Rúmil', '12C22')).toEqual([
            expect.objectContaining({
                phases: ['MANEUVER'],
                effects: [
                    expect.objectContaining({
                        type: 'REVEAL_OWN_TOP',
                        ifCulture: 'ELVEN',
                        keepOnTop: true,
                    }),
                ],
            }),
        ]);
        expect(parseAbilities(OROPHIN_TEXT, 'Orophin', '12C20')).toEqual([
            expect.objectContaining({
                trigger: expect.objectContaining({
                    type: 'WHILE',
                    atSiteKeyword: 'FOREST',
                    spot: [
                        expect.objectContaining({
                            excludeSource: true,
                        }),
                    ],
                }),
                effects: [
                    expect.objectContaining({
                        type: 'MODIFY_KEYWORD',
                        keyword: 'ARCHER',
                    }),
                ],
            }),
        ]);
    });

    it('cartes converties portent les capacités', () => {
        expect(getCardById('13S9')?.abilities?.length).toBeGreaterThanOrEqual(2);
        expect(getCardById('12C22')?.abilities?.[0]?.effects[0]).toMatchObject({
            type: 'REVEAL_OWN_TOP',
        });
        expect(getCardById('12C20')?.abilities?.[0]?.effects[0]).toMatchObject({
            type: 'MODIFY_KEYWORD',
            keyword: 'ARCHER',
        });
        const rumil = getCardById('12C22')!;
        expect(
            formatAbilityLabelParts(rumil.abilities![0]!, rumil as CardState)
        ).toEqual({
            cost: 'Révélez la première carte de votre pioche',
            effect:
                "S'il s'agit d'une carte <symbol>elven</symbol>, Rúmil est un **archer** jusqu'à la phase de ralliement",
        });
    });

    it('Orophin forêt + autre Elfe → archer ; Arwen forêt → autre Elfe résist. +1', () => {
        const arwen = {
            ...getCardById('13S9')!,
            instanceId: 'arwen',
        } as CardState;
        const orophin = {
            ...getCardById('12C20')!,
            instanceId: 'orophin',
        } as CardState;
        const rumil = {
            ...getCardById('12C22')!,
            instanceId: 'rumil',
        } as CardState;
        const G = createGameState({
            path: [
                createSite({
                    id: 'forest',
                    siteNumber: 1,
                    keywords: ['FOREST'],
                }),
            ],
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [arwen, orophin, rumil],
                },
            },
        });
        expect(getKeywordValue(orophin, 'ARCHER', G)).toBe(0);
        expect(getWhileResistanceBonus(G, rumil)).toBe(1);
        expect(getWhileResistanceBonus(G, arwen)).toBe(0);
    });

    it('Rúmil : révélation Elfique → archer, carte reste sur la pioche', () => {
        const rumil = {
            ...getCardById('12C22')!,
            instanceId: 'rumil',
        } as CardState;
        const top = {
            ...getCardById('12C16')!,
            instanceId: 'top-elven',
        } as CardState;
        const ability = rumil.abilities![0] as Ability;
        const G = createGameState({
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [rumil],
                    deck: [top],
                },
            },
        });
        expect(applyAbilityEffect(G, rumil, ability, [])).toBe(true);
        expect(G.pendingReveal?.cardIds).toEqual(['top-elven']);
        expect(G.players['0']!.deck[0]?.instanceId).toBe('top-elven');
        expect(confirmPendingReveal(G, '0')).toBe(true);
        expect(G.pendingReveal).toBeDefined();
        expect(getKeywordValue(rumil, 'ARCHER', G)).toBe(-1);
        expect(confirmPendingReveal(G, '1')).toBe(true);
        expect(G.pendingReveal).toBeUndefined();
        expect(G.players['0']!.deck[0]?.instanceId).toBe('top-elven');
        expect(getKeywordValue(rumil, 'ARCHER', G)).toBe(0);
    });

    it('Arwen combat : −1 par autre compagnon assigné', () => {
        const arwen = {
            ...getCardById('13S9')!,
            instanceId: 'arwen',
        } as CardState;
        const orophin = createCompanion({
            id: 'orophin',
            instanceId: 'orophin',
            culture: 'ELVEN',
            race: 'ELF',
        });
        const minion = createMinion({
            id: 'orc',
            instanceId: 'orc',
            strength: 8,
        });
        const ability = (arwen.abilities || []).find((a) =>
            a.phases.includes('SKIRMISH')
        ) as Ability;
        const G = createGameState({
            twilightPool: 0,
            battlefield: [minion],
            players: {
                '0': {
                    ...createGameState().players['0']!,
                    fellowshipArea: [arwen, orophin],
                },
            },
            skirmishes: [
                {
                    id: 'sk1',
                    companionId: 'arwen',
                    minionId: 'orc',
                    minionIds: ['orc'],
                },
                {
                    id: 'sk2',
                    companionId: 'orophin',
                    minionId: undefined,
                    minionIds: [],
                },
            ],
            activeSkirmishId: 'sk1',
        });
        expect(applyAbilityEffect(G, arwen, ability, ['orc'])).toBe(true);
        expect(getEffectiveStrength(minion, G)).toBe(7);
    });
});
