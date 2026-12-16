import { describe, expect, it } from 'vitest';
import { parseAbilities } from './parseAbilitiesTyped';
import { getCardById } from '../cardsData';
import {
    applyAbilityEffect,
    clearExpiredTempKeywords,
} from '../engine/abilities/applyAbilityEffect';
import { applyEventAbility } from '../engine/abilities/playEventAbility';
import { resolveForcedChoice } from '../engine/abilities/startOfSkirmish';
import {
    acceptPendingWhenPlayed,
    declinePendingWhenPlayed,
} from '../engine/abilities/whenPlayed';
import { placeCardIntoDiscardPile } from '../logic/sites';
import { resolveSkirmish } from '../logic/skirmish';
import { getCalculatedStrength } from '../logic/stats/statCalculator';
import type { CardState, GameState } from '../types';
import { createEngineClient } from './createEngineClient';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
    createSite,
    createSkirmishActionWindow,
} from './createGameState';

const STRANGE_TEXT =
    'Spot an <symbol>urukhai</symbol> minion to draw 3 cards. Then discard 2 cards from hand or discard an <symbol>urukhai</symbol> minion from hand.';
const NO_WORSE_TEXT =
    'Prevent a Hobbit from being overwhelmed unless his or her strength is tripled. Then, if the fellowship is at a dwelling site, you may discard 2 cards from hand to return this event to your hand.';
const HOPE_TEXT =
    'Make a Hobbit strength +2. If that Hobbit wins this skirmish, you may remove a burden.';

const realCard = (id: string, instanceId: string): CardState => {
    const card = getCardById(id);
    if (!card) throw new Error(`Carte introuvable : ${id}`);
    return { ...card, instanceId };
};

const filler = (instanceId: string, kind: 'SHADOW' | 'FREE_PEOPLE') =>
    createMinion({
        id: instanceId,
        instanceId,
        kind,
        type: 'CONDITION',
        culture: kind === 'SHADOW' ? 'MORIA' : 'SHIRE',
    });

const uruk = (instanceId: string) =>
    createMinion({
        id: instanceId,
        instanceId,
        culture: 'URUK-HAI',
        race: 'URUK-HAI',
    });

/** Même ordre que playCard : main → effets → défausse. */
function playEventFromHand(
    G: GameState,
    playerId: string,
    instanceId: string,
    phase: string,
    target?: string
): boolean {
    const player = G.players[playerId]!;
    const idx = player.hand.findIndex((c) => c.instanceId === instanceId);
    const [event] = player.hand.splice(idx, 1);
    if (!applyEventAbility(G, event!, phase, target)) return false;
    placeCardIntoDiscardPile(G, playerId, event!);
    return true;
}

describe('Starter Black Rider Saruman — vague 3 (parse)', () => {
    it('12C146 Strange Device : spot uruk → pioche 3 puis défausse 2 ou un uruk', () => {
        expect(parseAbilities(STRANGE_TEXT, 'Strange Device', '12C146')).toEqual([
            expect.objectContaining({
                cost: [
                    {
                        spot: [
                            { count: 1, target: [['URUK-HAI', 'MINION']] },
                        ],
                    },
                ],
                effects: [
                    { type: 'DRAW', count: 3 },
                    {
                        type: 'CHOOSE_ONE',
                        options: [
                            expect.objectContaining({
                                effects: [
                                    { type: 'DISCARD_FROM_HAND', count: 2 },
                                ],
                            }),
                            expect.objectContaining({
                                label: 'Défausser un séide <symbol>urukhai</symbol> de votre main',
                                effects: [
                                    {
                                        type: 'DISCARD_FROM_HAND',
                                        count: 1,
                                        filters: [['URUK-HAI', 'MINION']],
                                    },
                                ],
                            }),
                        ],
                    },
                ],
            }),
        ]);
        expect(getCardById('12C146')?.abilities).toHaveLength(1);
    });

    it('12S126 No Worse for Wear : ×3 + reprise en résidence', () => {
        expect(
            parseAbilities(NO_WORSE_TEXT, 'No Worse for Wear', '12S126')
        ).toEqual([
            expect.objectContaining({
                cost: [],
                effects: [
                    {
                        type: 'SET_OVERWHELM_FACTOR',
                        target: [['HOBBIT']],
                        factor: 3,
                        expiresAtPhase: 'SKIRMISH',
                    },
                    {
                        type: 'CHOOSE_ONE',
                        options: [
                            { label: 'Passer', effects: [] },
                            {
                                label: 'Défausser 2 cartes pour reprendre cet événement',
                                requiresAtSiteKeyword: 'DWELLING',
                                effects: [
                                    { type: 'DISCARD_FROM_HAND', count: 2 },
                                    { type: 'RETURN_TO_HAND', target: 'SELF' },
                                ],
                            },
                        ],
                    },
                ],
            }),
        ]);
        expect(getCardById('12S126')?.abilities).toHaveLength(1);
    });

    it('12C123 Hope is Kindled : +2 et suite de victoire (fardeau)', () => {
        expect(parseAbilities(HOPE_TEXT, 'Hope is Kindled', '12C123')).toEqual([
            expect.objectContaining({
                effects: [
                    expect.objectContaining({
                        type: 'ADD_TEMP_STAT',
                        stat: 'STRENGTH',
                        value: 2,
                        target: [['HOBBIT']],
                    }),
                    expect.objectContaining({
                        type: 'ARM_WIN_FOLLOW_UP',
                        target: [['HOBBIT']],
                        optional: true,
                        effects: [{ type: 'REMOVE_BURDENS', count: 1 }],
                    }),
                ],
            }),
        ]);
    });

    it('4R307 Sam : même suite de victoire collée au bonus', () => {
        const ability = getCardById('4R307')!.abilities![0]!;
        expect(ability.effects).toEqual([
            expect.objectContaining({ type: 'ADD_TEMP_STAT', value: 3 }),
            expect.objectContaining({
                type: 'ARM_WIN_FOLLOW_UP',
                target: [['Sam']],
                effects: [{ type: 'REMOVE_BURDENS', count: 1 }],
            }),
        ]);
    });
});

describe('12C146 Strange Device (moteur)', () => {
    function shadowState(hand: CardState[]) {
        return createGameState({
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1', {
                    hand: [realCard('12C146', 'device'), ...hand],
                    deck: [
                        filler('d1', 'SHADOW'),
                        filler('d2', 'SHADOW'),
                        filler('d3', 'SHADOW'),
                        filler('d4', 'SHADOW'),
                    ],
                }),
            },
            battlefield: [uruk('spotted')],
        });
    }

    it('pioche 3 puis choix non annulable ; option uruk filtrée', () => {
        const G = shadowState([uruk('hand-uruk'), filler('h1', 'SHADOW')]);
        expect(playEventFromHand(G, '1', 'device', 'shadow')).toBe(true);
        const shadow = G.players['1']!;
        expect(shadow.hand).toHaveLength(5);
        expect(shadow.deck).toHaveLength(1);
        const pending = G.pendingForcedChoice!;
        expect(pending.playerId).toBe('1');
        expect(pending.cancelable).toBeFalsy();
        expect(pending.options).toHaveLength(2);

        // Option uruk : désignation filtrée (un non-uruk est refusé).
        expect(resolveForcedChoice(G, '1', 1)).toBe(true);
        expect(G.pendingForcedChoice?.needsHandDiscard).toBe(1);
        expect(G.pendingForcedChoice?.needsHandDiscardFilters).toEqual([
            ['URUK-HAI', 'MINION'],
        ]);
        expect(resolveForcedChoice(G, '1', 1, ['h1'])).toBe(false);
        expect(resolveForcedChoice(G, '1', 1, ['hand-uruk'])).toBe(true);
        expect(G.pendingForcedChoice).toBeUndefined();
        expect(shadow.hand.map((c) => c.instanceId)).not.toContain('hand-uruk');
        expect(shadow.discard.map((c) => c.instanceId)).toEqual(
            expect.arrayContaining(['device', 'hand-uruk'])
        );
    });

    it('sans uruk en main : seule « défausser 2 » reste (désignation)', () => {
        const G = shadowState([]);
        expect(playEventFromHand(G, '1', 'device', 'shadow')).toBe(true);
        const pending = G.pendingForcedChoice!;
        expect(pending.options).toHaveLength(1);
        expect(resolveForcedChoice(G, '1', 0)).toBe(true);
        expect(G.pendingForcedChoice?.needsHandDiscard).toBe(2);
        expect(resolveForcedChoice(G, '1', 0, ['d1', 'd2'])).toBe(true);
        expect(G.players['1']!.hand.map((c) => c.instanceId)).toEqual(['d3']);
    });

    it('pas d’uruk à spotter : injouable', () => {
        const G = shadowState([]);
        G.battlefield = [];
        expect(playEventFromHand(G, '1', 'device', 'shadow')).toBe(false);
    });
});

describe('12S126 No Worse for Wear (moteur)', () => {
    function skirmishState(atDwelling: boolean) {
        const merry = createCompanion({
            id: 'merry',
            instanceId: 'merry',
            race: 'HOBBIT',
            culture: 'SHIRE',
            strength: 3,
            vitality: 4,
        });
        const path = Array.from({ length: 9 }, () => null) as GameState['path'];
        path[0] = createSite({
            id: 'site-1',
            keywords: atDwelling ? ['DWELLING'] : [],
        });
        return createGameState({
            path,
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [merry],
                    hand: [
                        realCard('12S126', 'noworse'),
                        filler('f1', 'FREE_PEOPLE'),
                        filler('f2', 'FREE_PEOPLE'),
                        filler('f3', 'FREE_PEOPLE'),
                    ],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [
                createMinion({ id: 'orc', instanceId: 'orc', strength: 7 }),
            ],
            skirmishes: [
                { id: 'sk', companionId: 'merry', minionIds: ['orc'] },
            ],
            activeSkirmishId: 'sk',
        });
    }

    it('hors résidence : ×3 sans choix', () => {
        const G = skirmishState(false);
        expect(playEventFromHand(G, '0', 'noworse', 'skirmish', 'merry')).toBe(
            true
        );
        expect(G.pendingForcedChoice).toBeUndefined();
        const merry = G.players['0']!.fellowshipArea[0]!;
        expect(merry.tempOverwhelmFactor?.factor).toBe(3);
        expect(G.players['0']!.discard.map((c) => c.instanceId)).toEqual([
            'noworse',
        ]);
    });

    it('en résidence : défausser 2 → l’événement revient en main', () => {
        const G = skirmishState(true);
        expect(playEventFromHand(G, '0', 'noworse', 'skirmish', 'merry')).toBe(
            true
        );
        expect(G.pendingForcedChoice?.options?.map((o) => o.label)).toEqual([
            'Passer',
            'Défausser 2 cartes pour reprendre cet événement',
        ]);
        expect(resolveForcedChoice(G, '0', 1)).toBe(true);
        expect(G.pendingForcedChoice?.needsHandDiscard).toBe(2);
        expect(resolveForcedChoice(G, '0', 1, ['f1', 'f2'])).toBe(true);
        const fp = G.players['0']!;
        expect(fp.hand.map((c) => c.instanceId).sort()).toEqual([
            'f3',
            'noworse',
        ]);
        expect(fp.discard.map((c) => c.instanceId).sort()).toEqual([
            'f1',
            'f2',
        ]);
    });

    it('en résidence : Passer laisse l’événement en défausse', () => {
        const G = skirmishState(true);
        playEventFromHand(G, '0', 'noworse', 'skirmish', 'merry');
        expect(resolveForcedChoice(G, '0', 0)).toBe(true);
        expect(G.pendingForcedChoice).toBeUndefined();
        expect(G.players['0']!.discard.map((c) => c.instanceId)).toEqual([
            'noworse',
        ]);
    });

    it('en résidence, moins de 2 cartes : pas de reprise proposée', () => {
        const G = skirmishState(true);
        G.players['0']!.hand = G.players['0']!.hand.slice(0, 2);
        expect(playEventFromHand(G, '0', 'noworse', 'skirmish', 'merry')).toBe(
            true
        );
        expect(G.pendingForcedChoice).toBeUndefined();
    });

    it('partie complète : jouer en combat puis reprendre', () => {
        const base = skirmishState(true);
        base.players['0']!.fellowshipArea.push(
            createCompanion({
                id: 'frodo',
                instanceId: 'frodo',
                race: 'HOBBIT',
                keywords: ['RING-BEARER', 'RING-BOUND'],
            })
        );
        const engine = createEngineClient({
            startPhase: 'skirmish',
            G: { ...base, ...createSkirmishActionWindow('sk', '0') },
        });
        engine.moves.playCard(0, 'merry');
        expect(engine.getG().pendingForcedChoice?.options).toHaveLength(2);
        engine.moves.resolveForcedChoiceMove(1);
        engine.moves.resolveForcedChoiceMove(1, ['f1', 'f2']);
        const G = engine.getG();
        expect(G.pendingForcedChoice).toBeUndefined();
        expect(G.players['0']!.hand.map((c) => c.instanceId)).toContain(
            'noworse'
        );
        // Priorité cédée à l’Ombre une fois le choix tranché.
        expect(G.actionWindow?.activePlayerId).toBe('1');
        engine.stop();
    });
});

describe('12C123 Hope is Kindled (moteur)', () => {
    function hopeState(orcStrength: number) {
        const merry = createCompanion({
            id: 'merry',
            instanceId: 'merry',
            race: 'HOBBIT',
            culture: 'SHIRE',
            strength: 3,
            vitality: 4,
        });
        return createGameState({
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [merry],
                    burdens: 2,
                    hand: [realCard('12C123', 'hope')],
                }),
                '1': createPlayerState('1'),
            },
            battlefield: [
                createMinion({
                    id: 'orc',
                    instanceId: 'orc',
                    strength: orcStrength,
                    vitality: 1,
                }),
            ],
            skirmishes: [
                { id: 'sk', companionId: 'merry', minionIds: ['orc'] },
            ],
            activeSkirmishId: 'sk',
        });
    }

    it('victoire → toaster « retirer un fardeau » (accepter)', () => {
        const G = hopeState(4);
        expect(playEventFromHand(G, '0', 'hope', 'skirmish', 'merry')).toBe(
            true
        );
        const merry = G.players['0']!.fellowshipArea[0]!;
        expect(getCalculatedStrength(G, merry)).toBe(5);
        expect(merry.tempWinFollowUp?.skirmishId).toBe('sk');

        resolveSkirmish(G);
        expect(merry.tempWinFollowUp).toBeUndefined();
        const pending = G.pendingWhenPlayed!;
        expect(pending.playerId).toBe('0');
        expect(pending.sourceInstanceId).toBe('merry');
        expect(pending.clauseCardId).toBe('12C123');
        expect(pending.syntheticAbility?.effects).toEqual([
            { type: 'REMOVE_BURDENS', count: 1 },
        ]);
        expect(acceptPendingWhenPlayed(G, '0')).toBe(true);
        expect(G.players['0']!.burdens).toBe(1);
        expect(G.pendingWhenPlayed).toBeUndefined();
    });

    it('victoire → Passer : fardeaux inchangés', () => {
        const G = hopeState(4);
        playEventFromHand(G, '0', 'hope', 'skirmish', 'merry');
        resolveSkirmish(G);
        expect(declinePendingWhenPlayed(G, '0')).toBe(true);
        expect(G.players['0']!.burdens).toBe(2);
    });

    it('défaite : rien n’est proposé, la suite est consommée', () => {
        const G = hopeState(9);
        playEventFromHand(G, '0', 'hope', 'skirmish', 'merry');
        resolveSkirmish(G);
        expect(G.pendingWhenPlayed).toBeUndefined();
        expect(G.players['0']!.burdens).toBe(2);
    });

    it('partie complète : le toaster bloque la fin de phase jusqu’au choix', () => {
        const base = hopeState(4);
        base.players['0']!.fellowshipArea.push(
            createCompanion({
                id: 'frodo',
                instanceId: 'frodo',
                race: 'HOBBIT',
                keywords: ['RING-BEARER', 'RING-BOUND'],
            })
        );
        const engine = createEngineClient({
            startPhase: 'skirmish',
            G: { ...base, ...createSkirmishActionWindow('sk', '0') },
        });
        engine.moves.playCard(0, 'merry');
        expect(engine.getG().players['0']!.discard.map((c) => c.instanceId)).toEqual(
            ['hope']
        );
        for (let i = 0; i < 4 && !engine.getG().pendingWhenPlayed; i++) {
            const active = engine.getG().actionWindow?.activePlayerId;
            if (!active) break;
            engine.updatePlayerID(active);
            engine.moves.passActionWindow();
        }
        expect(engine.getG().pendingWhenPlayed?.clauseCardId).toBe('12C123');
        engine.updatePlayerID('0');
        engine.moves.clearSkirmishAnimation();
        expect(engine.getG().pendingWhenPlayed).toBeDefined();
        expect(engine.getCtx().phase).toBe('skirmish');
        engine.moves.resolveWhenPlayedChoice(true);
        expect(engine.getG().players['0']!.burdens).toBe(1);
        expect(engine.getG().pendingWhenPlayed).toBeUndefined();
        expect(engine.getCtx().phase).not.toBe('skirmish');
        engine.stop();
    });

    it('sans fardeau : pas de toaster inutile', () => {
        const G = hopeState(4);
        G.players['0']!.burdens = 0;
        playEventFromHand(G, '0', 'hope', 'skirmish', 'merry');
        resolveSkirmish(G);
        expect(G.pendingWhenPlayed).toBeUndefined();
    });
});

describe('Expiration des temporaires de combat', () => {
    it('submersion ×3 et suite de victoire expirent sans mot-clé temporaire', () => {
        const merry = createCompanion({
            id: 'merry',
            instanceId: 'merry',
            race: 'HOBBIT',
            tempOverwhelmFactor: { factor: 3, expiresAtPhase: 'SKIRMISH' },
            tempWinFollowUp: {
                skirmishId: 'sk',
                effects: [{ type: 'REMOVE_BURDENS', count: 1 }],
                optional: true,
                expiresAtPhase: 'SKIRMISH',
            },
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', { fellowshipArea: [merry] }),
                '1': createPlayerState('1'),
            },
        });
        clearExpiredTempKeywords(G, 'SKIRMISH');
        expect(merry.tempOverwhelmFactor).toBeUndefined();
        expect(merry.tempWinFollowUp).toBeUndefined();
    });

    it('hors combat actif : ARM_WIN_FOLLOW_UP inerte', () => {
        const hope = realCard('12C123', 'hope');
        const merry = createCompanion({
            id: 'merry',
            instanceId: 'merry',
            race: 'HOBBIT',
        });
        const G = createGameState({
            players: {
                '0': createPlayerState('0', { fellowshipArea: [merry] }),
                '1': createPlayerState('1'),
            },
        });
        expect(
            applyAbilityEffect(G, hope, hope.abilities![0]!, 'merry')
        ).toBe(true);
        expect(merry.tempWinFollowUp).toBeUndefined();
    });
});
