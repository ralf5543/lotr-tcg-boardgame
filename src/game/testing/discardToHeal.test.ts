import { describe, expect, it } from 'vitest';
import { canPlayCard } from '../engine/canPlayCard';
import {
    canDiscardToHeal,
    findDiscardToHealTarget,
} from '../logic/discardToHeal';
import { createEngineClient } from './createEngineClient';
import {
    createCompanion,
    createPlayerState,
} from './createGameState';

describe('Défausse → soin (phase Compagnie)', () => {
    const guide = () =>
        createCompanion({
            id: '11S53',
            instanceId: 'aragorn-guide',
            title: 'Aragorn',
            subtitle: 'Guide and Protector',
            isUnique: true,
            twilightCost: 4,
            vitality: 4,
            wounds: 2,
        });

    const ranger = () =>
        createCompanion({
            id: '1R89',
            instanceId: 'aragorn-ranger',
            title: 'Aragorn',
            subtitle: 'Ranger of the North',
            isUnique: true,
            twilightCost: 4,
            vitality: 4,
            wounds: 0,
        });

    it('détecte la cible blessée du même titre (sous-titre différent)', () => {
        const inPlay = guide();
        const hand = ranger();
        const G = {
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [inPlay],
                    hand: [hand],
                }),
            },
        } as any;

        expect(findDiscardToHealTarget(G, '0', hand)?.instanceId).toBe(
            'aragorn-guide'
        );
        expect(canDiscardToHeal(G, '0', hand, 'fellowship')).toBe(true);
        expect(canDiscardToHeal(G, '0', hand, 'shadow')).toBe(false);
    });

    it('refuse si le personnage en jeu n’est pas blessé', () => {
        const inPlay = { ...guide(), wounds: 0 };
        const hand = ranger();
        const G = {
            fpPlayerId: '0',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [inPlay],
                    hand: [hand],
                }),
            },
        } as any;

        expect(canDiscardToHeal(G, '0', hand, 'fellowship')).toBe(false);
        expect(
            canPlayCard(hand, {
                G,
                ctx: { phase: 'fellowship' },
                playerID: '0',
            }).valid
        ).toBe(false);
    });

    it('playCard : défausse sans crépuscule et soigne 1 blessure', () => {
        const inPlay = guide();
        const hand = ranger();
        const engine = createEngineClient({
            startPhase: 'fellowship',
            playerID: '0',
            G: {
                twilightPool: 0,
                players: {
                    '0': createPlayerState('0', {
                        fellowshipArea: [
                            createCompanion({
                                id: '11S164',
                                title: 'Frodo',
                                isUnique: true,
                                isRingBearer: true,
                                vitality: 4,
                            }),
                            inPlay,
                        ],
                        hand: [hand],
                    }),
                },
            },
        });

        expect(
            canPlayCard(hand, {
                G: engine.getG(),
                ctx: { phase: 'fellowship' },
                playerID: '0',
            }).valid
        ).toBe(true);

        engine.moves.playCard(0);

        const g = engine.getG();
        const board = g.players['0']?.fellowshipArea || [];
        const aragorn = board.find((c) => c.instanceId === 'aragorn-guide');
        expect(aragorn?.wounds).toBe(1);
        expect(g.players['0']?.hand).toHaveLength(0);
        expect(g.players['0']?.discard.some((c) => c.id === '1R89')).toBe(
            true
        );
        expect(g.twilightPool).toBe(0);
        expect(board.some((c) => c.id === '1R89')).toBe(false);
    });
});
