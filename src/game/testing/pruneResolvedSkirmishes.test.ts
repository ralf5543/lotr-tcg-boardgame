import { describe, expect, it } from 'vitest';
import { pruneResolvedSkirmishes } from '../logic/skirmish';
import { cleanupPendingDeaths } from '../moves/commonMoves';
import {
    createCompanion,
    createGameState,
    createMinion,
    createPlayerState,
} from './createGameState';

describe('pruneResolvedSkirmishes', () => {
    it('retire tous les combats résolus, pas seulement l’actif', () => {
        const companionA = createCompanion({
            id: 'comp-a',
            instanceId: 'comp-a',
        });
        const companionB = createCompanion({
            id: 'comp-b',
            instanceId: 'comp-b',
        });
        const enquea = createMinion({
            id: '17R140',
            instanceId: 'enquea-1',
            keywords: ['FIERCE'],
        });
        const other = createMinion({
            id: 'minion-2',
            instanceId: 'minion-2',
            keywords: ['FIERCE'],
        });

        const G = createGameState({
            battlefield: [enquea, other],
            skirmishes: [
                {
                    id: 'skirmish_comp-a',
                    companionId: 'comp-a',
                    minionIds: ['enquea-1'],
                    resolved: true,
                },
                {
                    id: 'skirmish_comp-b',
                    companionId: 'comp-b',
                    minionIds: ['minion-2'],
                    resolved: false,
                },
            ],
            // Actif = le 2ᵉ : l’ancien résolu serait orphelin sans prune global.
            activeSkirmishId: 'skirmish_comp-b',
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [companionA, companionB],
                }),
                '1': createPlayerState('1'),
            },
        });

        expect(pruneResolvedSkirmishes(G)).toBe(true);
        expect(G.skirmishes).toHaveLength(1);
        expect(G.skirmishes[0]?.id).toBe('skirmish_comp-b');
        expect(G.activeSkirmishId).toBe('skirmish_comp-b');
    });

    it('cleanupPendingDeaths détache aussi un combat résolu non actif', () => {
        const companion = createCompanion({
            id: 'comp-1',
            instanceId: 'comp-1',
            wounds: 1,
        });
        const enquea = createMinion({
            id: '17R140',
            instanceId: 'enquea-1',
            keywords: ['FIERCE'],
        });

        const G = createGameState({
            battlefield: [enquea],
            skirmishes: [
                {
                    id: 'skirmish_comp-1',
                    companionId: 'comp-1',
                    minionIds: ['enquea-1'],
                    resolved: true,
                },
            ],
            // Simule l’orphelins : actif déjà vidé, combat résolu encore là.
            activeSkirmishId: undefined,
            lastWoundedCardIds: ['comp-1'],
            players: {
                '0': createPlayerState('0', {
                    fellowshipArea: [companion],
                }),
                '1': createPlayerState('1'),
            },
        });

        cleanupPendingDeaths({ G } as never);

        expect(G.skirmishes).toHaveLength(0);
        expect(G.lastWoundedCardIds).toEqual([]);
    });

    it('ne prune pas tant qu’une réponse WINS/LOSES est ouverte', () => {
        const G = createGameState({
            skirmishes: [
                {
                    id: 'skirmish_comp-1',
                    companionId: 'comp-1',
                    minionIds: ['enquea-1'],
                    resolved: true,
                },
            ],
            activeSkirmishId: 'skirmish_comp-1',
            pendingWinsSkirmish: {
                winnerIds: ['enquea-1'],
                skirmishId: 'skirmish_comp-1',
            },
        });

        expect(pruneResolvedSkirmishes(G)).toBe(false);
        expect(G.skirmishes).toHaveLength(1);
        expect(G.activeSkirmishId).toBe('skirmish_comp-1');
    });

    it('scénario 3 acharnés : orphelin après enchaînement → prune détache', () => {
        const G = createGameState({
            skirmishes: [
                {
                    id: 'skirmish_a',
                    companionId: 'comp-a',
                    minionIds: ['enquea-1'],
                    resolved: true,
                },
                {
                    id: 'skirmish_b',
                    companionId: 'comp-b',
                    minionIds: ['nazgul-2'],
                    resolved: true,
                },
                {
                    id: 'skirmish_c',
                    companionId: 'comp-c',
                    minionIds: ['nazgul-3'],
                    resolved: false,
                },
            ],
            activeSkirmishId: 'skirmish_c',
        });

        pruneResolvedSkirmishes(G);
        expect(G.skirmishes.map((s) => s.id)).toEqual(['skirmish_c']);
        expect(G.activeSkirmishId).toBe('skirmish_c');

        G.skirmishes[0]!.resolved = true;
        pruneResolvedSkirmishes(G);
        expect(G.skirmishes).toHaveLength(0);
        expect(G.activeSkirmishId).toBeUndefined();
    });
});
