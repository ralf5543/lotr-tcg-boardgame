import { describe, expect, it } from 'vitest';
import {
    parseAbilities,
    parseSiteAbilities,
} from '../../../scripts/convert/parsers';
import { getCardById } from '../cardsData';
import { createEngineClient } from './createEngineClient';
import {
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
} from './createGameState';
import {
    getWhileRoamingPenaltyModifier,
    getWhileTwilightCostModifier,
} from '../logic/stats/mechanics/whileModifier';
import { getEffectiveTwilightCost } from '../../utils/roamingDetection';
import type { CardState } from '../types';

const SCOUT_TEXT =
    '<keyword>Tracker.</keyword><br>The roaming penalty for each <symbol>sauron</symbol> minion you play is -1.  <br><keyword>Skirmish:</keyword> Exert this minion to wound a character it is skirmishing.';
const UGLUK_TEXT =
    '<keyword>Tracker.</keyword> <keyword>Fierce.</keyword><br>The roaming penalty for each <symbol>isengard</symbol> tracker you play is -2.<br>While you can spot 2 <symbol>isengard</symbol> trackers, Uglúk is strength +3.';
const BREE_TEXT =
    'The roaming penalty for each Nazgûl you play to Bree Streets is -2.';

const asCard = (id: string, instanceId: string): CardState =>
    ({
        ...getCardById(id)!,
        instanceId,
        attachments: [],
        wounds: 0,
    }) as CardState;

const playCost = (G: ReturnType<typeof createGameState>, card: CardState) =>
    getEffectiveTwilightCost(
        card,
        G.players[G.fpPlayerId || '0']?.currentSiteIndex ?? 0,
        getWhileTwilightCostModifier(G, card),
        getWhileRoamingPenaltyModifier(G, card)
    );

describe('Pénalité d’errance −N', () => {
    it('parse 1U270 / Uglúk / Rues de Bree', () => {
        expect(parseAbilities(SCOUT_TEXT, 'Orc Scouting Band', '1U270')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    trigger: { type: 'WHILE' },
                    effects: [
                        expect.objectContaining({
                            type: 'MODIFY_STAT',
                            stat: 'TWILIGHT_COST',
                            value: -1,
                            target: [['SAURON', 'MINION']],
                            onlyIfRoaming: true,
                        }),
                    ],
                }),
                expect.objectContaining({
                    phases: ['SKIRMISH'],
                }),
            ])
        );
        expect(parseAbilities(UGLUK_TEXT, 'Uglúk', '4R176')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            value: -2,
                            target: [['ISENGARD', 'TRACKER']],
                            onlyIfRoaming: true,
                        }),
                    ],
                }),
            ])
        );
        expect(parseSiteAbilities(BREE_TEXT, '1U328')).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    effects: [
                        expect.objectContaining({
                            value: -2,
                            onlyIfRoaming: true,
                        }),
                    ],
                }),
            ])
        );
    });

    it('cartes converties : Éclaireurs, Uglúk, Rues de Bree', () => {
        expect(
            getCardById('1U270')?.abilities?.some((ability) =>
                ability.effects?.some(
                    (effect) =>
                        effect.type === 'MODIFY_STAT' &&
                        effect.onlyIfRoaming &&
                        effect.value === -1
                )
            )
        ).toBe(true);
        expect(
            getCardById('4R176')?.abilities?.some((ability) =>
                ability.effects?.some(
                    (effect) =>
                        effect.type === 'MODIFY_STAT' &&
                        effect.onlyIfRoaming &&
                        effect.value === -2
                )
            )
        ).toBe(true);
        expect(
            getCardById('1U328')?.abilities?.some((ability) =>
                ability.effects?.some(
                    (effect) =>
                        effect.type === 'MODIFY_STAT' &&
                        effect.onlyIfRoaming &&
                        effect.value === -2
                )
            )
        ).toBe(true);
    });

    it('Éclaireurs en jeu : séide Sauron errant −1, pas le coût de base', () => {
        const scout = asCard('1U270', 'scout');
        const roamingSauron = createMinion({
            id: 'sauron-hand',
            culture: 'SAURON',
            twilightCost: 3,
            minionSiteNumber: 6,
        });
        const homeSauron = createMinion({
            id: 'sauron-home',
            culture: 'SAURON',
            twilightCost: 3,
            minionSiteNumber: 1,
        });
        const roamingOther = createMinion({
            id: 'isengard-hand',
            culture: 'ISENGARD',
            twilightCost: 3,
            minionSiteNumber: 6,
        });
        const G = createGameState({
            currentSiteIndex: 0,
            battlefield: [scout],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });

        expect(getWhileRoamingPenaltyModifier(G, roamingSauron)).toBe(-1);
        expect(playCost(G, roamingSauron)).toBe(4); // 3 + 2 − 1
        expect(getWhileRoamingPenaltyModifier(G, homeSauron)).toBe(0);
        expect(playCost(G, homeSauron)).toBe(3);
        expect(getWhileRoamingPenaltyModifier(G, roamingOther)).toBe(0);
        expect(playCost(G, roamingOther)).toBe(5); // 3 + 2
        // Un autre Éclaireur déjà en jeu réduit aussi la copie jouée depuis la main.
        expect(playCost(G, asCard('1U270', 'scout-hand'))).toBe(4);
    });

    it('deux Éclaireurs : pénalité d’errance à 0, pas en dessous', () => {
        const a = asCard('1U270', 'scout-a');
        const b = asCard('1U270', 'scout-b');
        const roaming = createMinion({
            culture: 'SAURON',
            twilightCost: 3,
            minionSiteNumber: 6,
        });
        const G = createGameState({
            currentSiteIndex: 0,
            battlefield: [a, b],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });
        expect(getWhileRoamingPenaltyModifier(G, roaming)).toBe(-2);
        expect(playCost(G, roaming)).toBe(3);
    });

    it('partie : jouer un Orque Sauron errant coûte 1 de moins', () => {
        const scout = asCard('1U270', 'scout');
        const roaming = createMinion({
            id: 'sauron-hand',
            culture: 'SAURON',
            twilightCost: 2,
            minionSiteNumber: 6,
        });
        const engine = createEngineClient({
            startPhase: 'shadow',
            playerID: '1',
            G: {
                twilightPool: 3,
                currentSiteIndex: 0,
                battlefield: [scout],
                players: {
                    '0': createPlayerState('0', { currentSiteIndex: 0 }),
                    '1': createPlayerState('1', {
                        currentSiteIndex: 0,
                        hand: [roaming],
                    }),
                },
            },
        });
        engine.moves.playShadowCard(0);
        expect(engine.getG().twilightPool).toBe(0); // 2 + 2 − 1
        expect(engine.getG().battlefield.map((c) => c.instanceId)).toEqual(
            expect.arrayContaining(['scout', 'sauron-hand'])
        );
        engine.stop();
    });

    it('Rues de Bree : Nazgûl errant −2 seulement sur ce site', () => {
        const nazgul = asCard('0P20', 'nazgul-hand');
        nazgul.minionSiteNumber = 3;
        const streets = {
            ...createSite({
                id: '1U328',
                instanceId: 'bree',
                siteNumber: 2,
            }),
            abilities: getCardById('1U328')?.abilities,
        };
        const atBree = createGameState({
            currentSiteIndex: 1,
            path: [null, streets, null, null, null, null, null, null, null],
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 1 }),
                '1': createPlayerState('1', { currentSiteIndex: 1 }),
            },
        });
        const elsewhere = createGameState({
            currentSiteIndex: 0,
            players: {
                '0': createPlayerState('0', { currentSiteIndex: 0 }),
                '1': createPlayerState('1', { currentSiteIndex: 0 }),
            },
        });
        expect(nazgul.race).toBe('NAZGÛL');
        expect(getWhileRoamingPenaltyModifier(atBree, nazgul)).toBe(-2);
        expect(playCost(atBree, nazgul)).toBe(nazgul.twilightCost); // 5 + 2 − 2
        expect(getWhileRoamingPenaltyModifier(elsewhere, nazgul)).toBe(0);
        expect(playCost(elsewhere, nazgul)).toBe((nazgul.twilightCost || 0) + 2);
    });
});
