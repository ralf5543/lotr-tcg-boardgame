import { describe, expect, it } from 'vitest';
import { parseAbilities } from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import { canPayAbilityCost } from '../engine/abilities/payAbilityCost';
import {
    abilityMatchesTrigger,
    playerHasEligibleResponse,
} from '../engine/responseWindow';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';

describe('Shire / Wraith deck vague 3 — parsers', () => {
    it('Dark Wings : victoire Nazgûl → défausser this pour situation PL', () => {
        const text =
            getCardById('11U208')?.i18n?.en?.gameText ||
            'Each time your Wraith minion wins a skirmish, you may discard this condition to discard a Free Peoples condition from play.';
        expect(parseAbilities(text, 'Dark Wings', '11U208')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    optional: true,
                    trigger: {
                        type: 'WINS_SKIRMISH',
                        winner: [['WRAITH', 'MINION']],
                        yours: true,
                    },
                    cost: [
                        {
                            discardFromPlay: [
                                { count: 1, target: 'SELF' },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'DISCARD',
                            count: 1,
                            target: [['FREE_PEOPLES', 'CONDITION']],
                        },
                    ],
                }),
            ])
        );
    });

    it('Prolonged Struggle : exert Wizard + spot 2 résist. ≥7 → blesser ×2', () => {
        const text =
            getCardById('11C39')?.i18n?.en?.gameText ||
            'Exert a Gandalf Wizard and spot 2 companions who each have resistance 7 or more to wound a minion that Wizard is skirmishing twice.';
        expect(parseAbilities(text, 'Prolonged Struggle', '11C39')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    cost: [
                        expect.objectContaining({
                            exert: [
                                expect.objectContaining({
                                    count: 1,
                                    target: [['GANDALF', 'WIZARD']],
                                }),
                            ],
                            spot: [
                                expect.objectContaining({
                                    count: 2,
                                    target: [['COMPANION']],
                                    minResistance: 7,
                                }),
                            ],
                        }),
                    ],
                    effects: [
                        expect.objectContaining({
                            type: 'WOUND',
                            count: 2,
                            involving: 'COST_TARGET',
                            match: [['MINION']],
                        }),
                    ],
                }),
            ])
        );
    });

    it('Riders in Black : révéler main → +1 / séide Nazgûl en main', () => {
        const text =
            getCardById('11S215')?.i18n?.en?.gameText ||
            'Reveal your hand to make a Wraith minion strength +1 for each Wraith minion in your hand.';
        expect(parseAbilities(text, 'Riders in Black', '11S215')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        { type: 'REVEAL_HAND', whose: 'SELF' },
                        expect.objectContaining({
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 1,
                            target: [['WRAITH', 'MINION']],
                            perCardsInHand: {
                                whose: 'OWNER',
                                match: [['WRAITH', 'MINION']],
                            },
                        }),
                    ],
                }),
            ])
        );
    });
});

describe('Shire / Wraith deck vague 3 — runtime', () => {
    it('Prolonged Struggle : spot résist. exige ≥2 compagnons ≥7', () => {
        const event = {
            ...getCardById('11C39')!,
            instanceId: 'prolonged',
        };
        const ability = event.abilities![0]!;
        const gandalf = createCompanion({
            id: 'gandalf',
            instanceId: 'gandalf',
            culture: 'GANDALF',
            race: 'WIZARD',
            vitality: 4,
            resistance: 6,
        });
        const weak = createCompanion({
            id: 'weak',
            instanceId: 'weak',
            culture: 'SHIRE',
            race: 'HOBBIT',
            resistance: 4,
        });
        const hardy = createCompanion({
            id: 'hardy',
            instanceId: 'hardy',
            culture: 'SHIRE',
            race: 'HOBBIT',
            resistance: 8,
        });
        const minion = createMinion({
            id: 'minion',
            instanceId: 'minion',
            vitality: 3,
        });
        const G = createGameState({
            phase: 'skirmish',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [gandalf, weak, hardy],
                    hand: [event],
                    burdens: 0,
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [minion],
            skirmishes: [
                {
                    id: 'sk',
                    companionId: 'gandalf',
                    minionIds: ['minion'],
                },
            ],
            activeSkirmishId: 'sk',
        });
        // Un seul compagnon ≥7 (hardy) + Frodo absent → pas assez.
        expect(canPayAbilityCost(G, event, ability.cost)).toBe(false);

        const merry = createCompanion({
            id: 'merry',
            instanceId: 'merry',
            culture: 'SHIRE',
            race: 'HOBBIT',
            resistance: 7,
        });
        G.players['0']!.fellowshipArea.push(merry);
        expect(canPayAbilityCost(G, event, ability.cost)).toBe(true);
    });

    it('Riders in Black : +N selon Nazgûl en main', () => {
        const event = {
            ...getCardById('11S215')!,
            instanceId: 'riders',
        };
        const ability = event.abilities![0]!;
        const tolda = {
            ...getCardById('11S225')!,
            instanceId: 'tolda',
        };
        const nelya = {
            ...getCardById('11S222')!,
            instanceId: 'nelya',
        };
        const orc = createMinion({
            id: 'orc',
            instanceId: 'orc',
            race: 'ORC',
        });
        const G = createGameState({
            phase: 'skirmish',
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    hand: [event, nelya, orc],
                }),
            },
            battlefield: [tolda],
        });
        const ok = applyAbilityEffect(G, event, ability, ['tolda']);
        expect(ok).toBe(true);
        // 1 Nazgûl en main (Nelya) — l’événement quitte la main avant l’effet
        // dans le play réel ; ici on applique depuis la main encore présente
        // → 2 séides Nazgûl (event n’est pas MINION) + Nelya = 1.
        const mod = G.tempModifiers?.find(
            (m) => m.targetCardId === 'tolda' && m.stat === 'STRENGTH'
        );
        expect(mod?.value).toBe(1);
    });

    it('Dark Wings : éligible sur victoire de ton séide Nazgûl', () => {
        const dark = {
            ...getCardById('11U208')!,
            instanceId: 'dark',
        };
        const ability = dark.abilities![0]!;
        const tolda = {
            ...getCardById('11S225')!,
            instanceId: 'tolda',
        };
        const fpCondition = {
            ...getCardById('11S32')!,
            instanceId: 'gfg',
        };
        const G = createGameState({
            players: {
                '0': createPlayerState('0', {
                    supportArea: [fpCondition],
                }),
                '1': createPlayerState('1', {
                    supportArea: [dark],
                }),
            },
            battlefield: [tolda],
            pendingEvent: {
                type: 'WINS_SKIRMISH',
                winnerIds: ['tolda'],
                skirmishId: 'sk',
            },
        });
        expect(
            abilityMatchesTrigger(ability, G.pendingEvent, dark, G)
        ).toBe(true);
        expect(playerHasEligibleResponse(G, '1')).toBe(true);
    });
});
