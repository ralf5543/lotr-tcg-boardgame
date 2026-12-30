import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { formatAbilityLabelParts } from '../engine/abilities/collectAbilities';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { getEffectDesignationCandidates } from '../engine/abilities/designation';
import { resolveWhenPlayed } from '../engine/abilities/whenPlayed';
import { canUseAbility } from '../engine/canUseAbility';
import { abilityMeetsPlayRestrictions } from '../engine/abilities/abilityRestrictions';
import { tokenCountOnCard } from '../logic/cultureTokens';
import { recordAbilityUseThisPhase } from '../logic/abilityPhaseUses';
import { createEngineClient } from './createEngineClient';
import { getWhileResistanceBonus } from '../logic/stats/mechanics/whileModifier';
import {
    getEffectiveResistance,
    getEffectiveStrength,
} from '../../utils/cardStats';
import {
    createCard,
    createCompanion,
    createGameState,
    createPlayerState,
} from './createGameState';
import type { Ability, CardState } from '../types';

const BOROMIR_TEXT =
    'Boromir is resistance –1 for each lurker minion you can spot.\n<keyword>Skirmish:</keyword> Exert Boromir to make him strength +1 for each possession he bears.';
const HEIRS_TEXT =
    'When you play this, add a <symbol>gondor</symbol> token here.\n<keyword>Skirmish:</keyword> Discard this from play or remove a token from here to make a <symbol>gondor</symbol> companion bearing a hand weapon strength +2.';
const TRADESMAN_TEXT =
    'At the start of each fellowship phase, you may add <symbol>twilight2</symbol> to reinforce a <symbol>gondor</symbol> token.';

const asCard = (id: string, instanceId: string): CardState =>
    ({
        ...getCardById(id)!,
        instanceId,
        attachments: [],
    }) as CardState;

const ringBearer = (): CardState =>
    ({
        ...asCard('11S164', 'frodo'),
        keywords: ['RING-BEARER', 'RING-BOUND'],
        attachments: [asCard('11S2', 'ring')],
    }) as CardState;

describe('Starter Bloodlines Boromir — vague 1', () => {
    it('parse 13S62 / 13C69 / 13C77', () => {
        expect(parseAbilities(BOROMIR_TEXT, 'Boromir', '13S62')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHILE' },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'RESISTANCE',
                            value: -1,
                            target: 'SELF',
                            perSpot: expect.objectContaining({
                                target: [['LURKER', 'MINION']],
                            }),
                        }),
                    ],
                }),
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                    cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 1,
                            target: 'SELF',
                            perBornePossessions: true,
                        }),
                    ],
                }),
            ])
        );
        expect(parseAbilities(HEIRS_TEXT, 'Heirs of Gondor', '13C69')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHEN_PLAYED' },
                    effects: [
                        expect.objectContaining({
                            type: 'PLACE_CULTURE_TOKEN',
                            culture: 'GONDOR',
                            count: 1,
                        }),
                    ],
                }),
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
                            value: 2,
                            bearing: [['HAND-WEAPON']],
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
            ])
        );
        expect(
            parseAbilities(
                TRADESMAN_TEXT,
                'Tradesman From Lebennin',
                '13C77'
            )
        ).toEqual([
            expect.objectContaining({
                phases: ['START_OF_FELLOWSHIP'],
                optional: true,
                cost: [{ addTwilight: 2 }],
                effects: [
                    expect.objectContaining({
                        type: 'REINFORCE_CULTURE_TOKEN',
                        culture: 'GONDOR',
                    }),
                ],
            }),
        ]);
    });

    it('cartes converties portent les capacités', () => {
        expect(getCardById('13S62')?.abilities?.length).toBe(2);
        expect(getCardById('13C69')?.abilities?.length).toBe(3);
        expect(getCardById('13C77')?.abilities?.[0]?.phases).toEqual([
            'START_OF_FELLOWSHIP',
        ]);
        const heirs = getCardById('13C69')!;
        const discard = heirs.abilities![0]!;
        const remove = heirs.abilities![1]!;
        expect(
            formatAbilityLabelParts(discard, heirs as CardState).cost
        ).toMatch(/défausse/i);
        expect(
            formatAbilityLabelParts(remove, heirs as CardState).cost
        ).toMatch(/jeton/i);
    });

    it('Boromir : −1 résistance par séide embusqué ; +1 force par possession', () => {
        const boromir = asCard('13S62', 'boromir');
        boromir.attachments = [
            asCard('11U59', 'blade'),
            asCard('11U55', 'armor'),
        ];
        const lurkerA = asCard('11C72', 'lurker-a');
        const lurkerB = asCard('11C72', 'lurker-b');
        const G = createGameState({
            battlefield: [lurkerA, lurkerB],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [boromir],
                }),
            },
        });
        expect(getWhileResistanceBonus(G, boromir)).toBe(-2);
        expect(getEffectiveResistance(boromir, 0, G)).toBe(4);

        const ability = (boromir.abilities || []).find((a) =>
            a.phases.includes('SKIRMISH')
        ) as Ability;
        expect(applyAbilityEffect(G, boromir, ability, [])).toBe(true);
        // 8 + Lame (+2) + 2 possessions.
        expect(getEffectiveStrength(boromir, G)).toBe(12);
    });

    it('Boromir sans possession : l’affaiblissement reste légal, force inchangée', () => {
        const boromir = asCard('13S62', 'boromir');
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [boromir],
                }),
            },
        });
        const ability = (boromir.abilities || []).find((a) =>
            a.phases.includes('SKIRMISH')
        ) as Ability;
        expect(applyAbilityEffect(G, boromir, ability, [])).toBe(true);
        expect(getEffectiveStrength(boromir, G)).toBe(8);
    });

    it('Héritiers : pose → jeton Gondor ; combat → +2 seulement si arme de mêlée', () => {
        const heirs = asCard('13C69', 'heirs');
        const boromir = asCard('13S62', 'boromir');
        boromir.attachments = [asCard('11U59', 'blade')];
        const merry = asCard('11C168', 'merry');
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [boromir, merry],
                    supportArea: [heirs],
                }),
            },
        });
        resolveWhenPlayed(G, heirs, { playerId: '0', phase: 'fellowship' });
        expect(tokenCountOnCard(heirs, 'GONDOR')).toBe(1);

        const ability = heirs.abilities!.find((a) =>
            a.cost.some((c) => 'discardFromPlay' in c)
        ) as Ability;
        const candidates = getEffectDesignationCandidates(G, heirs, ability);
        expect(candidates.map((c) => c.instanceId)).toEqual(['boromir']);
        expect(applyAbilityEffect(G, heirs, ability, ['merry'])).toBe(false);
        expect(applyAbilityEffect(G, heirs, ability, ['boromir'])).toBe(true);
        // 8 + Lame (+2) + Héritiers (+2).
        expect(getEffectiveStrength(boromir, G)).toBe(12);
    });

    it('Négociant : début de Compagnie, renforcer un jeton Gondor', () => {
        const tradesman = asCard('13C77', 'tradesman');
        const heirs = {
            ...asCard('13C69', 'heirs'),
            cultureTokens: { GONDOR: 1 },
        } as CardState;
        const G = createGameState({
            twilightPool: 0,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [tradesman],
                    supportArea: [heirs],
                }),
            },
        });
        const ability = tradesman.abilities![0] as Ability;
        expect(
            canUseAbility(tradesman, {
                G,
                ctx: { phase: 'startOfFellowship' },
                playerID: '0',
            }).valid
        ).toBe(true);
        expect(applyAbilityEffect(G, tradesman, ability, ['heirs'])).toBe(
            true
        );
        expect(tokenCountOnCard(heirs, 'GONDOR')).toBe(2);
    });

    it('Négociant : injouable sans jeton Gondor ; ne se cible pas lui-même', () => {
        const tradesman = asCard('13C77', 'tradesman');
        const ability = tradesman.abilities![0] as Ability;
        const GEmpty = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [tradesman],
                }),
            },
        });
        expect(
            canUseAbility(tradesman, {
                G: GEmpty,
                ctx: { phase: 'startOfFellowship' },
                playerID: '0',
            }).valid
        ).toBe(false);
        expect(
            getEffectDesignationCandidates(GEmpty, tradesman, ability)
        ).toEqual([]);

        const heirs = {
            ...asCard('13C69', 'heirs'),
            cultureTokens: { GONDOR: 1 },
        } as CardState;
        const GHeirs = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [tradesman],
                    supportArea: [heirs],
                }),
            },
        });
        expect(
            getEffectDesignationCandidates(GHeirs, tradesman, ability).map(
                (c) => c.instanceId
            )
        ).toEqual(['heirs']);

        const engine = createEngineClient({
            startPhase: 'startOfFellowship',
            playerID: '0',
            G: {
                twilightPool: 0,
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [ringBearer(), tradesman],
                    }),
                },
            },
        });
        engine.moves.activateAbility('tradesman', ability.id);
        expect(engine.getG().twilightPool).toBe(0);
    });

    it('début de phase : une carte une fois ; une autre carte encore OK', () => {
        const tradesmanA = asCard('13C77', 'tradesman-a');
        tradesmanA.cultureTokens = { GONDOR: 1 };
        const tradesmanB = asCard('13C77', 'tradesman-b');
        const engine = createEngineClient({
            startPhase: 'startOfFellowship',
            playerID: '0',
            G: {
                twilightPool: 0,
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [
                            ringBearer(),
                            tradesmanA,
                            tradesmanB,
                        ],
                    }),
                },
            },
        });
        const abilityId = tradesmanA.abilities![0]!.id;
        const tokenHost = () =>
            engine
                .getG()
                .players['0']!.fellowshipArea.find(
                    (c) => c.instanceId === 'tradesman-a'
                )!;

        engine.moves.activateAbility(
            'tradesman-a',
            abilityId,
            'tradesman-a'
        );
        expect(tokenCountOnCard(tokenHost(), 'GONDOR')).toBe(2);
        expect(
            canUseAbility(tokenHost(), {
                G: engine.getG(),
                ctx: { phase: 'startOfFellowship' },
                playerID: '0',
            }).valid
        ).toBe(false);

        engine.moves.activateAbility(
            'tradesman-a',
            abilityId,
            'tradesman-a'
        );
        expect(tokenCountOnCard(tokenHost(), 'GONDOR')).toBe(2);

        const other = engine
            .getG()
            .players['0']!.fellowshipArea.find(
                (c) => c.instanceId === 'tradesman-b'
            )!;
        expect(
            canUseAbility(other, {
                G: engine.getG(),
                ctx: { phase: engine.getCtx().phase },
                playerID: '0',
            }).valid
        ).toBe(true);
        engine.moves.activateAbility(
            'tradesman-b',
            abilityId,
            'tradesman-a'
        );
        expect(tokenCountOnCard(tokenHost(), 'GONDOR')).toBe(3);
    });

    it('capacité de Compagnie (hors début) reste réutilisable', () => {
        const source = createCompanion({
            id: 'fp-skill',
            instanceId: 'fp-skill',
            actionPhases: ['FELLOWSHIP'],
            abilities: [
                {
                    id: 'fp-skill:0',
                    phases: ['FELLOWSHIP'],
                    cost: [],
                    effects: [{ type: 'ADD_TWILIGHT', count: 1 }],
                    source: 'SELF',
                },
            ],
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [source],
                }),
            },
        });
        const ability = source.abilities![0] as Ability;
        expect(abilityMeetsPlayRestrictions(G, source, ability)).toBe(true);
        recordAbilityUseThisPhase(G, source, ability);
        expect(abilityMeetsPlayRestrictions(G, source, ability)).toBe(true);
    });

    it('Héritiers : pose depuis la main → jeton Gondor', () => {
        const heirs = asCard('13C69', 'heirs-hand');
        const engine = createEngineClient({
            startPhase: 'fellowship',
            playerID: '0',
            G: {
                twilightPool: 0,
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [
                            ringBearer(),
                            asCard('13S62', 'boromir'),
                        ],
                        hand: [heirs],
                    }),
                },
            },
        });
        engine.moves.playCard(0);
        const played = engine
            .getG()
            .players['0']!.supportArea.find(
                (c) => c.instanceId === 'heirs-hand'
            );
        expect(played).toBeTruthy();
        expect(tokenCountOnCard(played!, 'GONDOR')).toBe(1);
    });

    it('jumeaux globaux : Sam / Porteur, plafond +3', () => {
        const sam = asCard('13R156', 'sam');
        const frodo = {
            ...asCard('11S164', 'frodo'),
            keywords: ['RING-BOUND', 'RING-BEARER'],
            attachments: [asCard('11S2', 'ring')],
        } as CardState;
        const scroll = asCard('9R36', 'scroll');
        const extraArtifacts = [1, 2, 3].map((n) =>
            createCard({
                id: `gondor-art-${n}`,
                instanceId: `gondor-art-${n}`,
                kind: 'FREE_PEOPLE',
                type: 'ARTIFACT',
                culture: 'GONDOR',
            })
        );
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [sam, frodo],
                    supportArea: [scroll, ...extraArtifacts],
                }),
            },
        });
        expect(getWhileResistanceBonus(G, sam)).toBe(2);
        expect(getWhileResistanceBonus(G, frodo)).toBe(3);
        expect(
            getCardById('9R36')?.abilities?.[0]?.effects[0]
        ).toMatchObject({
            target: [['RING-BEARER']],
            perSpot: { limit: 3 },
        });
    });

    it('Merry sans arme de mêlée n’est pas une cible Heirs', () => {
        const heirs = asCard('13C69', 'heirs');
        const merry = createCompanion({
            id: '11C168',
            instanceId: 'merry',
            culture: 'SHIRE',
            race: 'HOBBIT',
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [merry],
                    supportArea: [heirs],
                }),
            },
        });
        const ability = heirs.abilities![0] as Ability;
        expect(getEffectDesignationCandidates(G, heirs, ability)).toEqual(
            []
        );
    });
});
