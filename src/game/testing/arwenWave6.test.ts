import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { abilityMeetsPlayRestrictions } from '../engine/abilities/abilityRestrictions';
import { formatAbilityLabelParts } from '../engine/abilities/collectAbilities';
import { getCostDesignationCandidates } from '../engine/abilities/designation';
import { resolveWhenAssigned } from '../engine/abilities/whenAssigned';
import {
    acceptPendingWhenPlayed,
    resolveWhenPlayed,
} from '../engine/abilities/whenPlayed';
import { canPayAbilityCost, payAbilityCost } from '../engine/abilities/payAbilityCost';
import { getDeckOrDiscardPlayCandidates } from '../logic/playFromOutOfPlay';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';
import type { Ability, CardState } from '../types';

const GOBLINS_TEXT =
    'When you play this minion, you may play an <symbol>orc</symbol> weapon from your discard pile on your <symbol>orc</symbol> Orc.';
const GOBLINS_TWIN_TEXT =
    'When you play this minion, you may play a weapon from your discard pile on your <symbol>moria</symbol> Orc.';
const SCIMITAR_TEXT =
    'Bearer must be an <symbol>orc</symbol> minion. \nEach time bearer is assigned to skirmish a companion, you may exert that companion.';
const MOUNTAIN_ORC_TEXT =
    'Each time this minion is assigned to skirmish a companion who has resistance 5 or less, exert that companion.';
const RUNNER_TEXT =
    '**Regroup:** Discard this minion from play (or exert this minion if the fellowship’s next site is an underground site) and spot another <symbol>orc</symbol> minion to return that minion to your hand.';

function fromId(id: string, instanceId: string): CardState {
    const card = getCardById(id);
    if (!card) throw new Error(`Carte introuvable : ${id}`);
    return {
        ...card,
        instanceId,
        attachments: [],
        keywords: [...(card.keywords || [])],
        abilities: card.abilities ? [...card.abilities] : [],
    } as CardState;
}

describe('Starter Shadows Arwen — vague 6', () => {
    it('parse 12C102 / 11C128 / 13S114 et jumeaux', () => {
        expect(parseAbilities(GOBLINS_TEXT, 'Scavenging Goblins', '12C102')).toEqual(
            [
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    optional: true,
                    effects: [
                        {
                            type: 'PLAY_FROM_DECK_OR_DISCARD',
                            from: 'DISCARD',
                            target: [['ORC', 'WEAPON']],
                            attachTo: [['ORC', 'ORC']],
                        },
                    ],
                }),
            ]
        );
        expect(
            parseAbilities(GOBLINS_TWIN_TEXT, 'Goblin Scavengers', '1C179')?.[0]
                ?.effects?.[0]
        ).toEqual(
            expect.objectContaining({
                type: 'PLAY_FROM_DECK_OR_DISCARD',
                from: 'DISCARD',
                target: [['WEAPON']],
                attachTo: [['MORIA', 'ORC']],
            })
        );
        expect(parseAbilities(SCIMITAR_TEXT, 'Mordor Scimitar', '11C128')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHEN_ASSIGNED' },
                    optional: true,
                    effects: [
                        {
                            type: 'EXERT',
                            count: 1,
                            target: 'SKIRMISHING',
                        },
                    ],
                    source: 'ATTACHMENT',
                }),
            ])
        );
        expect(
            parseAbilities(MOUNTAIN_ORC_TEXT, 'Mountain Orc', '11C129')?.[0]
        ).toEqual(
            expect.objectContaining({
                trigger: {
                    type: 'WHEN_ASSIGNED',
                    companionMaxResistance: 5,
                },
                effects: [
                    {
                        type: 'EXERT',
                        count: 1,
                        target: 'SKIRMISHING',
                    },
                ],
            })
        );
        const runner = parseAbilities(RUNNER_TEXT, 'Orc Plains Runner', '13S114');
        expect(runner).toHaveLength(2);
        expect(runner?.[0]).toEqual(
            expect.objectContaining({
                phases: ['REGROUP'],
                cost: [
                    expect.objectContaining({
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    }),
                ],
                effects: [{ type: 'RETURN_TO_HAND', target: 'COST_TARGET' }],
            })
        );
        expect(runner?.[1]).toEqual(
            expect.objectContaining({
                phases: ['REGROUP'],
                requiresNextSiteKeyword: 'UNDERGROUND',
                cost: [
                    expect.objectContaining({
                        exert: [{ count: 1, target: 'SELF' }],
                    }),
                ],
            })
        );
        expect(getCardById('12C102')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('11C128')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13S114')?.abilities?.length).toBe(2);
        expect(getCardById('1C179')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('11C129')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('12C16')?.abilities?.length || 0).toBe(0);
    });

    it('Vautours Gobelins : arme Orque de la défausse sur un Orque', () => {
        const goblins = fromId('12C102', 'goblins');
        const hostA = fromId('13S114', 'host-a');
        const hostB = fromId('12C95', 'host-b');
        const spear = fromId('12C96', 'spear');
        const hobbitSword = fromId('11S166', 'hobbit-sword');
        const ability = goblins.abilities![0] as Ability;
        const G = createGameState({
            phase: 'shadow',
            twilightPool: 3,
            battlefield: [goblins, hostA, hostB],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    discard: [spear, hobbitSword],
                }),
            },
        });
        const playEffect = ability.effects[0];
        expect(playEffect?.type).toBe('PLAY_FROM_DECK_OR_DISCARD');
        if (playEffect?.type !== 'PLAY_FROM_DECK_OR_DISCARD') return;
        expect(
            getDeckOrDiscardPlayCandidates(
                G,
                '1',
                playEffect.target,
                'shadow',
                null,
                'DISCARD',
                playEffect.attachTo as string[][]
            ).map((c) => c.instanceId)
        ).toEqual(['spear']);

        resolveWhenPlayed(G, goblins, { playerId: '1', phase: 'shadow' });
        expect(G.pendingWhenPlayed?.abilityId).toBe(ability.id);
        expect(
            acceptPendingWhenPlayed(G, '1', undefined, ['spear', 'host-b'])
        ).toBe(true);
        expect(G.players['1']?.discard.map((c) => c.instanceId)).toEqual([
            'hobbit-sword',
        ]);
        expect(
            hostB.attachments?.some((att) => att.instanceId === 'spear')
        ).toBe(true);
        expect(G.twilightPool).toBe(2);

        const lone = fromId('12C102', 'goblins-2');
        const noWeapon = createGameState({
            phase: 'shadow',
            twilightPool: 3,
            battlefield: [lone, fromId('13S114', 'host-c')],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    discard: [fromId('11S166', 'sword-2')],
                }),
            },
        });
        resolveWhenPlayed(noWeapon, lone, { playerId: '1', phase: 'shadow' });
        expect(noWeapon.pendingWhenPlayed?.abilityId).toBe(ability.id);

        const broke = fromId('12C102', 'goblins-broke');
        const brokeGame = createGameState({
            phase: 'shadow',
            twilightPool: 0,
            battlefield: [broke, fromId('13S114', 'host-broke')],
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    discard: [fromId('12C96', 'spear-broke')],
                }),
            },
        });
        expect(
            getDeckOrDiscardPlayCandidates(
                brokeGame,
                '1',
                playEffect.target,
                'shadow',
                null,
                'DISCARD',
                playEffect.attachTo as string[][]
            )
        ).toEqual([]);
        resolveWhenPlayed(brokeGame, broke, {
            playerId: '1',
            phase: 'shadow',
        });
        expect(brokeGame.pendingWhenPlayed?.abilityId).toBe(ability.id);
    });

    it('Cimeterre du Mordor : optionnel, affaiblit le compagnon assigné', () => {
        const scimitar = fromId('11C128', 'scimitar');
        const host = {
            ...fromId('13S114', 'bearer'),
            attachments: [scimitar],
        };
        const companion = createCompanion({
            id: 'comp',
            instanceId: 'comp',
            vitality: 3,
            resistance: 6,
        });
        const G = createGameState({
            phase: 'assignment',
            battlefield: [host],
            skirmishes: [
                {
                    id: 'sk-1',
                    companionId: 'comp',
                    minionIds: ['bearer'],
                },
            ],
            players: {
                '0': createPlayerState('0', { fellowshipArea: [companion] }),
                '1': createPlayerState('1'),
            },
        });
        resolveWhenAssigned(G, host, 'SHADOW', companion);
        expect(G.pendingWhenPlayed?.assignedCompanionId).toBe('comp');
        expect(acceptPendingWhenPlayed(G, '1')).toBe(true);
        expect(companion.wounds).toBe(1);

        const scimitar2 = fromId('11C128', 'scimitar-2');
        const host2 = {
            ...fromId('13S114', 'bearer-2'),
            attachments: [scimitar2],
        };
        const exhausted = createCompanion({
            id: 'comp-2',
            instanceId: 'comp-2',
            vitality: 3,
            wounds: 2,
        });
        const skip = createGameState({
            phase: 'assignment',
            battlefield: [host2],
            skirmishes: [
                {
                    id: 'sk-2',
                    companionId: 'comp-2',
                    minionIds: ['bearer-2'],
                },
            ],
            players: {
                '0': createPlayerState('0', { fellowshipArea: [exhausted] }),
                '1': createPlayerState('1'),
            },
        });
        resolveWhenAssigned(skip, host2, 'SHADOW', exhausted);
        expect(skip.pendingWhenPlayed).toBeUndefined();
        expect(exhausted.wounds).toBe(2);
    });

    it('Mountain Orc : affaiblit seulement si résistance ≤ 5', () => {
        const mountain = fromId('11C129', 'mountain');
        const low = createCompanion({
            id: 'low',
            instanceId: 'low',
            resistance: 5,
            vitality: 3,
        });
        const high = createCompanion({
            id: 'high',
            instanceId: 'high',
            resistance: 6,
            vitality: 3,
        });
        const lowGame = createGameState({
            phase: 'assignment',
            battlefield: [mountain],
            skirmishes: [
                { id: 'sk-low', companionId: 'low', minionIds: ['mountain'] },
            ],
            players: {
                '0': createPlayerState('0', { fellowshipArea: [low] }),
                '1': createPlayerState('1'),
            },
        });
        resolveWhenAssigned(lowGame, mountain, 'SHADOW', low);
        expect(low.wounds).toBe(1);
        expect(lowGame.pendingWhenPlayed).toBeUndefined();

        const mountain2 = fromId('11C129', 'mountain-2');
        const highGame = createGameState({
            phase: 'assignment',
            battlefield: [mountain2],
            skirmishes: [
                {
                    id: 'sk-high',
                    companionId: 'high',
                    minionIds: ['mountain-2'],
                },
            ],
            players: {
                '0': createPlayerState('0', { fellowshipArea: [high] }),
                '1': createPlayerState('1'),
            },
        });
        resolveWhenAssigned(highGame, mountain2, 'SHADOW', high);
        expect(high.wounds || 0).toBe(0);
    });

    it('Coureur des Plaines : défausse ou affaiblit si prochain site souterrain', () => {
        const runner = fromId('13S114', 'runner');
        const other = fromId('12C95', 'other-orc');
        const discardAbility = runner.abilities![0] as Ability;
        const exertAbility = runner.abilities![1] as Ability;
        const underground = createSite({
            id: 'under',
            instanceId: 'under',
            siteNumber: 2,
            keywords: ['UNDERGROUND'],
        });
        const forest = createSite({
            id: 'forest',
            instanceId: 'forest',
            siteNumber: 1,
            keywords: ['FOREST'],
        });
        const G = createGameState({
            phase: 'regroup',
            currentSiteIndex: 0,
            path: [forest, underground],
            battlefield: [runner, other],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
                '1': createPlayerState('1'),
            },
        });
        expect(
            getCostDesignationCandidates(G, runner, discardAbility, '1').map(
                (c) => c.instanceId
            )
        ).toEqual(['other-orc']);
        expect(abilityMeetsPlayRestrictions(G, runner, exertAbility)).toBe(
            true
        );
        expect(
            formatAbilityLabelParts(discardAbility, runner).cost
        ).toMatch(/Défausser/i);
        expect(formatAbilityLabelParts(exertAbility, runner).cost).toMatch(
            /Affaiblir/i
        );
        expect(formatAbilityLabelParts(discardAbility, runner).cost).not.toMatch(
            /\sou\s/i
        );

        expect(canPayAbilityCost(G, runner, discardAbility.cost, '1')).toBe(
            true
        );
        expect(
            payAbilityCost(
                G,
                runner,
                discardAbility.cost,
                'other-orc',
                undefined,
                undefined,
                '1'
            )
        ).toBe(true);
        expect(
            applyAbilityEffect(
                G,
                runner,
                discardAbility,
                undefined,
                undefined,
                'other-orc'
            )
        ).toBe(true);
        expect(
            G.battlefield.some((c) => c.instanceId === 'runner')
        ).toBe(false);
        expect(
            G.players['1']?.hand.some((c) => c.instanceId === 'other-orc')
        ).toBe(true);

        const runner2 = fromId('13S114', 'runner-2');
        const other2 = fromId('12C95', 'other-2');
        const exertGame = createGameState({
            phase: 'regroup',
            currentSiteIndex: 0,
            path: [forest, underground],
            battlefield: [runner2, other2],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
                '1': createPlayerState('1'),
            },
        });
        expect(
            payAbilityCost(
                exertGame,
                runner2,
                exertAbility.cost,
                'other-2',
                undefined,
                undefined,
                '1'
            )
        ).toBe(true);
        expect(
            applyAbilityEffect(
                exertGame,
                runner2,
                exertAbility,
                undefined,
                undefined,
                'other-2'
            )
        ).toBe(true);
        expect(runner2.wounds).toBe(1);
        expect(
            exertGame.players['1']?.hand.some((c) => c.instanceId === 'other-2')
        ).toBe(true);

        const runner3 = fromId('13S114', 'runner-3');
        const other3 = fromId('12C95', 'other-3');
        const forestNext = createGameState({
            phase: 'regroup',
            currentSiteIndex: 0,
            path: [
                forest,
                createSite({
                    id: 'forest-2',
                    instanceId: 'forest-2',
                    siteNumber: 2,
                    keywords: ['FOREST'],
                }),
            ],
            battlefield: [runner3, other3],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
                '1': createPlayerState('1'),
            },
        });
        expect(
            abilityMeetsPlayRestrictions(
                forestNext,
                runner3,
                runner3.abilities![1] as Ability
            )
        ).toBe(false);
        expect(
            canPayAbilityCost(
                forestNext,
                runner3,
                runner3.abilities![0]!.cost,
                '1'
            )
        ).toBe(true);
    });
});
