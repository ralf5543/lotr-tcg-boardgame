import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { applyEventAbility } from '../engine/abilities/playEventAbility';
import {
    abilityNeedsCostDesignation,
    abilityNeedsEffectDesignation,
    getCostDesignationCandidates,
    getEffectDesignationCandidates,
} from '../engine/abilities/designation';
import { canUseAbility } from '../engine/canUseAbility';
import { canPlayCard } from '../engine/canPlayCard';
import { formatAbilityLabelParts } from '../engine/abilities/collectAbilities';
import { tokenCountOnCard } from '../logic/cultureTokens';
import { getEffectiveStrength } from '../../utils/cardStats';
import { createEngineClient } from './createEngineClient';
import {
    createGameState,
    createPlayerState,
    createSkirmishActionWindow,
} from './createGameState';
import type { Ability, CardState } from '../types';

const AXE_TEXT =
    'Bearer must be a <symbol>men</symbol> minion. While you can spot a culture token, bearer is strength +1 for each companion assigned to a skirmish.';
const STRAGGLERS_TEXT =
    'When you play this, add a <symbol>men</symbol> token here.<br><keyword>Skirmish:</keyword> Discard this from play or remove a token from here to make a <symbol>men</symbol> minion strength +2 for each <symbol>men</symbol> minion not assigned to a skirmish.';
const WALL_TEXT =
    'Spot a companion to make a <symbol>men</symbol> minion strength +1 for each wound on that companion.';
const MERCILESS_TEXT =
    'While you can spot another <symbol>men</symbol> minion, this minion is strength +2 for each companion assigned to a skirmish.';

const asCard = (id: string, instanceId: string): CardState =>
    ({
        ...getCardById(id)!,
        instanceId,
        attachments: [],
        wounds: 0,
    }) as CardState;

const ringBearer = (): CardState =>
    ({
        ...asCard('11S164', 'frodo'),
        keywords: ['RING-BEARER', 'RING-BOUND'],
        attachments: [asCard('11S2', 'ring')],
    }) as CardState;

const skirmishBoard = (opts?: {
    token?: boolean;
    assignBoromir?: boolean;
    boromirWounds?: number;
}) => {
    const axe = asCard('13C102', 'axe');
    const cruel = {
        ...asCard('13S85', 'cruel'),
        attachments: [axe],
    } as CardState;
    const rampaging = asCard('11C98', 'rampaging');
    const vicious = asCard('13S100', 'vicious');
    const stragglers = {
        ...asCard('13S99', 'stragglers'),
        cultureTokens: opts?.token === false ? {} : { MEN: 1 },
    } as CardState;
    const wall = asCard('13C82', 'wall');
    const boromir = {
        ...asCard('13S62', 'boromir'),
        wounds: opts?.boromirWounds ?? 2,
    } as CardState;
    const merry = asCard('11C168', 'merry');
    const skirmishes = [
        {
            id: 'sk',
            companionId: 'merry',
            minionIds: ['cruel'],
        },
        ...(opts?.assignBoromir
            ? [
                  {
                      id: 'sk-boromir',
                      companionId: 'boromir',
                      minionIds: ['rampaging'],
                  },
              ]
            : []),
    ];
    const G = createGameState({
        currentSiteIndex: 0,
        twilightPool: 1,
        battlefield: [cruel, rampaging, vicious],
        skirmishes,
        ...createSkirmishActionWindow('sk', '1'),
        players: {
            '0': createPlayerState('0', {
                currentSiteIndex: 0,
                fellowshipArea: [ringBearer(), boromir, merry],
            }),
            '1': createPlayerState('1', {
                currentSiteIndex: 0,
                battlefield: [cruel, rampaging, vicious],
                supportArea: [stragglers],
                hand: [wall],
            }),
        },
    });
    return { G, cruel, rampaging, vicious, stragglers, wall, boromir, merry, axe };
};

describe('Starter Bloodlines Boromir — vague 4', () => {
    it('parse 13C102 / 13S99 / 13C82 (et jumeau 13C96)', () => {
        expect(parseAbilities(AXE_TEXT, 'Worn Battleaxe', '13C102')).toEqual([
            expect.objectContaining({
                trigger: {
                    type: 'WHILE',
                    spotCultureTokens: { culture: 'ANY', count: 1 },
                },
                effects: [
                    expect.objectContaining({
                        type: 'MODIFY_STAT',
                        stat: 'STRENGTH',
                        value: 1,
                        target: 'BEARER',
                        perSpot: {
                            target: [['COMPANION']],
                            assignedToSkirmish: true,
                        },
                    }),
                ],
                source: 'ATTACHMENT',
            }),
        ]);
        const stragglers = parseAbilities(
            STRAGGLERS_TEXT,
            'Stragglers',
            '13S99'
        );
        expect(stragglers).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [
                        {
                            discardFromPlay: [{ count: 1, target: 'SELF' }],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 2,
                            target: [['MEN', 'MINION']],
                            perSpot: {
                                target: [['MEN', 'MINION']],
                                notAssignedToSkirmish: true,
                            },
                        }),
                    ],
                }),
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [
                        {
                            removeCultureTokens: {
                                culture: 'ANY',
                                count: 1,
                                from: 'SELF',
                            },
                        },
                    ],
                }),
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    effects: [
                        expect.objectContaining({
                            type: 'PLACE_CULTURE_TOKEN',
                            culture: 'MEN',
                        }),
                    ],
                }),
            ])
        );
        expect(parseAbilities(WALL_TEXT, 'Bring Down the Wall', '13C82')).toEqual(
            [
                expect.objectContaining({
                    cost: [
                        {
                            spot: [
                                {
                                    count: 1,
                                    target: [['COMPANION']],
                                    mode: 'DESIGNATION',
                                },
                            ],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 1,
                            target: [['MEN', 'MINION']],
                            perWoundsOnCostTarget: true,
                        }),
                    ],
                }),
            ]
        );
        expect(
            parseAbilities(MERCILESS_TEXT, 'Merciless Dunlending', '13C96')
        ).toEqual([
            expect.objectContaining({
                trigger: {
                    type: 'WHILE',
                    spot: [
                        {
                            count: 1,
                            target: [['MEN', 'MINION']],
                            excludeSource: true,
                        },
                    ],
                },
                effects: [
                    expect.objectContaining({
                        type: 'MODIFY_STAT',
                        value: 2,
                        target: 'SELF',
                        perSpot: {
                            target: [['COMPANION']],
                            assignedToSkirmish: true,
                        },
                    }),
                ],
            }),
        ]);
        expect(getCardById('13C102')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13S99')?.abilities?.length).toBeGreaterThan(1);
        expect(getCardById('13C82')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13C96')?.abilities?.length).toBeGreaterThan(0);
    });

    it('Hache usée : +1 par compagnon affecté seulement avec un jeton', () => {
        const withToken = skirmishBoard();
        const base = getCardById('13S85')!.strength! + 2;
        expect(getEffectiveStrength(withToken.cruel, withToken.G)).toBe(base + 1);

        const twoAssigned = skirmishBoard({ assignBoromir: true });
        expect(getEffectiveStrength(twoAssigned.cruel, twoAssigned.G)).toBe(
            base + 2
        );

        const noToken = skirmishBoard({ token: false });
        expect(getEffectiveStrength(noToken.cruel, noToken.G)).toBe(base);
    });

    it('Traînards : +2 par Homme non affecté ; jeton ou défausse', () => {
        const { G, stragglers, rampaging, cruel } = skirmishBoard();
        const removeAbility = stragglers.abilities!.find((ability) =>
            ability.cost.some((cost) => 'removeCultureTokens' in cost)
        ) as Ability;
        const discardAbility = stragglers.abilities!.find((ability) =>
            ability.cost.some((cost) => 'discardFromPlay' in cost)
        ) as Ability;
        expect(
            canUseAbility(stragglers, {
                G,
                ctx: { phase: 'skirmish' },
                playerID: '1',
            }).valid
        ).toBe(true);
        expect(
            getEffectDesignationCandidates(G, stragglers, removeAbility).map(
                (card) => card.instanceId
            )
        ).toEqual(['cruel', 'rampaging', 'vicious']);
        const before = getEffectiveStrength(rampaging, G);
        expect(applyAbilityEffect(G, stragglers, removeAbility, ['rampaging'])).toBe(
            true
        );
        // Cruel affecté : 2 Hommes non affectés → +4.
        expect(getEffectiveStrength(rampaging, G)).toBe(before + 4);
        expect(tokenCountOnCard(stragglers, 'MEN')).toBe(1);
        expect(applyAbilityEffect(G, stragglers, discardAbility, ['cruel'])).toBe(
            true
        );
    });

    it('Abattez le Mur : désigner un compagnon → +1 par blessure', () => {
        const { G, wall, boromir, cruel } = skirmishBoard();
        const ability = wall.abilities![0] as Ability;
        expect(
            canPlayCard(wall, {
                G,
                ctx: { phase: 'skirmish' },
                playerID: '1',
            }).valid
        ).toBe(true);
        expect(abilityNeedsCostDesignation(G, wall, ability, '1')).toBe(true);
        expect(abilityNeedsEffectDesignation(G, wall, ability)).toBe(true);
        expect(formatAbilityLabelParts(ability, wall).cost).toMatch(
            /désigner/i
        );
        expect(
            getCostDesignationCandidates(G, wall, ability, '1').map(
                (card) => card.instanceId
            )
        ).toEqual(['frodo', 'boromir', 'merry']);
        expect(
            getEffectDesignationCandidates(G, wall, ability).map(
                (card) => card.instanceId
            )
        ).toEqual(['cruel', 'rampaging', 'vicious']);
        const before = getEffectiveStrength(cruel, G);
        expect(applyEventAbility(G, wall, 'skirmish', ['boromir'])).toBe(false);
        expect(
            applyEventAbility(G, wall, 'skirmish', ['boromir', 'cruel'])
        ).toBe(true);
        expect(getEffectiveStrength(cruel, G)).toBe(before + 2);
        expect(boromir.wounds).toBe(2);

        const none = skirmishBoard({ boromirWounds: 0 });
        const noneBefore = getEffectiveStrength(none.cruel, none.G);
        expect(
            applyEventAbility(none.G, none.wall, 'skirmish', [
                'boromir',
                'cruel',
            ])
        ).toBe(true);
        expect(getEffectiveStrength(none.cruel, none.G)).toBe(noneBefore);
    });

    it('partie : Traînards et Abattez le Mur pendant le combat', () => {
        const { G } = skirmishBoard();
        const engine = createEngineClient({
            startPhase: 'skirmish',
            playerID: '1',
            G,
        });
        engine.moves.playCard(0, ['boromir', 'cruel']);
        const afterWall = engine.getG();
        const cruel = afterWall.battlefield.find(
            (card) => card.instanceId === 'cruel'
        )!;
        // Base + hache + WHILE 1 compagnon + Mur (+2).
        expect(getEffectiveStrength(cruel, afterWall)).toBe(
            getCardById('13S85')!.strength! + 2 + 1 + 2
        );

        engine.updatePlayerID('0');
        engine.moves.passActionWindow();
        engine.updatePlayerID('1');
        engine.moves.activateAbility('stragglers', '13S99:1', 'rampaging');
        const afterToken = engine.getG();
        const rampaging = afterToken.battlefield.find(
            (card) => card.instanceId === 'rampaging'
        )!;
        expect(getEffectiveStrength(rampaging, afterToken)).toBe(
            getCardById('11C98')!.strength! + 4
        );
        engine.stop();
    });
});
