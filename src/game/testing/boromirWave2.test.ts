import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import {
    abilityNeedsEffectDesignation,
    getEffectDesignationCandidates,
} from '../engine/abilities/designation';
import { canUseAbility } from '../engine/canUseAbility';
import { abilityMeetsPlayRestrictions } from '../engine/abilities/abilityRestrictions';
import { cardIsSkirmishingWith } from '../engine/abilities/trueConditions';
import { isSkirmishActionForbidden } from '../logic/skirmishActionRestrictions';
import {
    getEffectiveResistance,
    getEffectiveStrength,
} from '../../utils/cardStats';
import { createEngineClient } from './createEngineClient';
import {
    createGameState,
    createPlayerState,
    createSkirmishActionWindow,
} from './createGameState';
import type { Ability, CardState } from '../types';

const RALLY_TEXT =
    'Make a <symbol>gondor</symbol> companion strength +2 (or +4 if that companion has resistance 6 or more).';
const CONCEALMENT_TEXT =
    'Make a <symbol>gondor</symbol> Man strength +1. If he or she is skirmishing a roaming minion, your opponents cannot use special abilities.';
const KINGSFOIL_TEXT =
    'Bearer must be a <symbol>gondor</symbol> Man.<br><keyword>Fellowship:</keyword> Discard this possession from play to heal a companion and, if that companion is a <symbol>shire</symbol> companion, you may discard a condition he or she bears.';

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

const skirmishBoard = (opts: {
    hand: CardState[];
    minionSiteNumber: number;
}) => {
    const boromir = asCard('13S62', 'boromir');
    const merry = asCard('11C168', 'merry');
    const orc = asCard('1U270', 'orc');
    orc.minionSiteNumber = opts.minionSiteNumber;
    const G = createGameState({
        currentSiteIndex: 0,
        twilightPool: 1,
        battlefield: [orc],
        skirmishes: [
            {
                id: 'sk',
                companionId: 'boromir',
                minionIds: ['orc'],
            },
        ],
        ...createSkirmishActionWindow('sk', '0'),
        players: {
            '0': createPlayerState('0', {
                currentSiteIndex: 0,
                fellowshipArea: [ringBearer(), boromir, merry],
                hand: opts.hand,
            }),
            '1': createPlayerState('1', {
                currentSiteIndex: 0,
                battlefield: [orc],
            }),
        },
    });
    return { G, boromir, merry, orc };
};

describe('Starter Bloodlines Boromir — vague 2', () => {
    it('parse 13S74 / 12C44 / 13C73', () => {
        expect(parseAbilities(RALLY_TEXT, 'Rally the Company', '13S74')).toEqual(
            [
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 2,
                            target: [['GONDOR', 'COMPANION']],
                            valueIfResistance: { min: 6, value: 4 },
                        }),
                    ],
                }),
            ]
        );
        expect(parseAbilities(CONCEALMENT_TEXT, 'Concealment', '12C44')).toEqual(
            [
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            value: 1,
                            target: [['GONDOR', 'MAN']],
                        }),
                        expect.objectContaining({
                            type: 'FORBID_SKIRMISH_ACTIONS',
                            who: 'OPPONENT',
                            events: false,
                            specialAbilities: true,
                            onlyIfTargetSkirmishing: [['ROAMING', 'MINION']],
                        }),
                    ],
                }),
            ]
        );
        expect(parseAbilities(KINGSFOIL_TEXT, 'Kingsfoil', '13C73')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    phases: ['FELLOWSHIP'],
                    cost: [
                        {
                            discardFromPlay: [{ count: 1, target: 'SELF' }],
                        },
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'HEAL',
                            target: [['COMPANION']],
                        }),
                        expect.objectContaining({
                            type: 'DISCARD',
                            optional: true,
                            borneBy: 'LAST_TARGET',
                            onlyIfLastTarget: [['SHIRE', 'COMPANION']],
                            target: [['CONDITION']],
                        }),
                    ],
                }),
            ])
        );
        expect(getCardById('13S74')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('12C44')?.abilities?.length).toBeGreaterThan(0);
        expect(getCardById('13C73')?.abilities?.length).toBeGreaterThan(0);
    });

    it('Rassemblez : +4 si résistance effective ≥ 6', () => {
        const rally = asCard('13S74', 'rally');
        const { G, boromir } = skirmishBoard({
            hand: [rally],
            minionSiteNumber: 6,
        });
        const ability = rally.abilities![0] as Ability;
        expect(
            getEffectDesignationCandidates(G, rally, ability).map(
                (c) => c.instanceId
            )
        ).toEqual(['boromir']);
        expect(getEffectiveResistance(boromir, 0, G)).toBeGreaterThanOrEqual(6);
        const before = getEffectiveStrength(boromir, G);
        expect(applyAbilityEffect(G, rally, ability, ['boromir'])).toBe(true);
        expect(getEffectiveStrength(boromir, G)).toBe(before + 4);
    });

    it('Dissimulation : vs séide errant, l’Ombre ne peut plus utiliser de capacité de combat', () => {
        const concealment = asCard('12C44', 'concealment');
        const { G, boromir, orc } = skirmishBoard({
            hand: [concealment],
            minionSiteNumber: 6,
        });
        const ability = concealment.abilities![0] as Ability;
        expect(cardIsSkirmishingWith(G, boromir, [['ROAMING', 'MINION']])).toBe(
            true
        );
        const before = getEffectiveStrength(boromir, G);
        expect(applyAbilityEffect(G, concealment, ability, ['boromir'])).toBe(
            true
        );
        expect(getEffectiveStrength(boromir, G)).toBe(before + 1);
        expect(isSkirmishActionForbidden(G, '1', 'SPECIAL_ABILITY')).toBe(true);
        expect(isSkirmishActionForbidden(G, '1', 'EVENT')).toBe(false);
        expect(isSkirmishActionForbidden(G, '0', 'SPECIAL_ABILITY')).toBe(
            false
        );
        expect(
            abilityMeetsPlayRestrictions(G, orc, orc.abilities![0] as Ability)
        ).toBe(false);
    });

    it('Dissimulation : sans séide errant, pas d’interdiction', () => {
        const concealment = asCard('12C44', 'concealment');
        const { G, boromir } = skirmishBoard({
            hand: [concealment],
            minionSiteNumber: 1,
        });
        const ability = concealment.abilities![0] as Ability;
        expect(cardIsSkirmishingWith(G, boromir, [['ROAMING', 'MINION']])).toBe(
            false
        );
        expect(applyAbilityEffect(G, concealment, ability, ['boromir'])).toBe(
            true
        );
        expect(isSkirmishActionForbidden(G, '1', 'SPECIAL_ABILITY')).toBe(
            false
        );
    });

    it('Feuille de Roi : soigne Merry puis propose de défausser la situation', () => {
        const kingsfoil = asCard('13C73', 'kingsfoil');
        const boromir = asCard('13S62', 'boromir');
        boromir.attachments = [kingsfoil];
        const stew = asCard('19P31', 'stew');
        const merry = asCard('11C168', 'merry');
        merry.wounds = 1;
        merry.attachments = [stew];
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [ringBearer(), boromir, merry],
                }),
            },
        });
        const ability = kingsfoil.abilities![0] as Ability;
        expect(
            canUseAbility(kingsfoil, {
                G,
                ctx: { phase: 'fellowship' },
                playerID: '0',
            }).valid
        ).toBe(true);
        expect(abilityNeedsEffectDesignation(G, kingsfoil, ability)).toBe(
            true
        );
        expect(
            getEffectDesignationCandidates(G, kingsfoil, ability).map(
                (c) => c.instanceId
            )
        ).toEqual(['merry']);

        const engine = createEngineClient({
            startPhase: 'fellowship',
            playerID: '0',
            G: {
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [ringBearer(), boromir, merry],
                    }),
                },
            },
        });
        engine.moves.activateAbility('kingsfoil', ability.id, 'merry');
        const afterHeal = engine.getG();
        const healed = afterHeal.players['0']!.fellowshipArea.find(
            (c) => c.instanceId === 'merry'
        );
        expect(healed?.wounds).toBe(0);
        expect(afterHeal.pendingWhenPlayed?.syntheticAbility?.effects).toEqual([
            expect.objectContaining({
                type: 'DISCARD',
                borneBy: 'SOURCE',
                target: [['CONDITION']],
            }),
        ]);
        engine.moves.resolveWhenPlayedChoice(true, undefined, 'stew');
        const afterDiscard = engine.getG();
        const merryAfter = afterDiscard.players['0']!.fellowshipArea.find(
            (c) => c.instanceId === 'merry'
        );
        expect(merryAfter?.attachments || []).toHaveLength(0);
        expect(
            afterDiscard.players['0']!.discard.some((c) => c.id === '19P31')
        ).toBe(true);
        engine.stop();
    });

    it('partie : Rassemblez puis Dissimulation pendant le combat', () => {
        const rally = asCard('13S74', 'rally');
        const concealment = asCard('12C44', 'concealment');
        const { G } = skirmishBoard({
            hand: [rally, concealment],
            minionSiteNumber: 6,
        });
        const engine = createEngineClient({
            startPhase: 'skirmish',
            playerID: '0',
            G,
        });
        const strengthOf = (id: string) => {
            const card = engine
                .getG()
                .players['0']!.fellowshipArea.find((c) => c.instanceId === id)!;
            return getEffectiveStrength(card, engine.getG());
        };
        const before = strengthOf('boromir');
        engine.moves.playCard(0, 'boromir');
        expect(strengthOf('boromir')).toBe(before + 4);
        engine.updatePlayerID('1');
        engine.moves.passActionWindow();
        engine.updatePlayerID('0');
        engine.moves.playCard(0, 'boromir');
        expect(strengthOf('boromir')).toBe(before + 5);
        expect(
            isSkirmishActionForbidden(engine.getG(), '1', 'SPECIAL_ABILITY')
        ).toBe(true);
        engine.updatePlayerID('1');
        engine.moves.activateAbility('orc', '1U270:0');
        expect(
            engine
                .getG()
                .players['0']!.fellowshipArea.find(
                    (c) => c.instanceId === 'boromir'
                )?.wounds || 0
        ).toBe(0);
        engine.stop();
    });

    it('Feuille de Roi : soigner Boromir ne propose pas la suite Comté', () => {
        const kingsfoil = asCard('13C73', 'kingsfoil');
        const alliance = asCard('1R49', 'alliance');
        const boromir = asCard('13S62', 'boromir');
        boromir.attachments = [kingsfoil, alliance];
        boromir.wounds = 1;
        const stew = asCard('19P31', 'stew');
        const merry = asCard('11C168', 'merry');
        merry.attachments = [stew];
        const engine = createEngineClient({
            startPhase: 'fellowship',
            playerID: '0',
            G: {
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [ringBearer(), boromir, merry],
                    }),
                },
            },
        });
        const ability = kingsfoil.abilities![0] as Ability;
        engine.moves.activateAbility('kingsfoil', ability.id, 'boromir');
        const G = engine.getG();
        const healed = G.players['0']!.fellowshipArea.find(
            (c) => c.instanceId === 'boromir'
        );
        expect(healed?.wounds).toBe(0);
        expect(healed?.attachments?.map((c) => c.id)).toEqual(['1R49']);
        expect(G.pendingWhenPlayed).toBeUndefined();
        engine.stop();
    });
});
