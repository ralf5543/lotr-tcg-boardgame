import { describe, expect, it } from 'vitest';
import {
    hasPendingStartOfRegroupWork,
    waitingOnOpponentStartOfRegroup,
} from '../logic/startOfRegroupDual';
import { createGameState, createPlayerState } from './createGameState';

describe('début de ralliement — dual parallèle', () => {
    it('les deux camps avec rassembleur ouvert : personne n’attend', () => {
        const G = createGameState({
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
            musterState: {
                players: {
                    '0': { allowedCount: 1, discardedCount: 0, isDone: false },
                    '1': { allowedCount: 1, discardedCount: 0, isDone: false },
                },
            },
            startOfPhaseState: {
                players: {
                    '0': { isDone: true },
                    '1': { isDone: true },
                },
            },
        });

        expect(waitingOnOpponentStartOfRegroup(G, '0')).toBe(false);
        expect(waitingOnOpponentStartOfRegroup(G, '1')).toBe(false);
        expect(hasPendingStartOfRegroupWork(G, '0')).toBe(true);
        expect(hasPendingStartOfRegroupWork(G, '1')).toBe(true);
    });

    it('un camp valide son rassembleur : lui attend, l’autre continue', () => {
        const G = createGameState({
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
            musterState: {
                players: {
                    '0': { allowedCount: 1, discardedCount: 1, isDone: true },
                    '1': { allowedCount: 2, discardedCount: 0, isDone: false },
                },
            },
            startOfPhaseState: {
                players: {
                    '0': { isDone: true },
                    '1': { isDone: true },
                },
            },
        });

        expect(waitingOnOpponentStartOfRegroup(G, '0')).toBe(true);
        expect(waitingOnOpponentStartOfRegroup(G, '1')).toBe(false);
        expect(hasPendingStartOfRegroupWork(G, '1')).toBe(true);
    });

    it('rassembleur à 0 (auto-done) + capacité de début : pas d’attente', () => {
        // Cas Digne du Mordor : Ombre sans rassembleur au départ, FP en muster.
        const G = createGameState({
            players: {
                '0': createPlayerState('0'),
                '1': createPlayerState('1'),
            },
            musterState: {
                players: {
                    '0': { allowedCount: 1, discardedCount: 0, isDone: false },
                    '1': { allowedCount: 0, discardedCount: 0, isDone: true },
                },
            },
            startOfPhaseState: {
                players: {
                    '0': { isDone: true },
                    '1': { isDone: false }, // Worthy encore à jouer
                },
            },
        });

        expect(waitingOnOpponentStartOfRegroup(G, '1')).toBe(false);
        expect(hasPendingStartOfRegroupWork(G, '1')).toBe(true);
        expect(waitingOnOpponentStartOfRegroup(G, '0')).toBe(false);
    });
});
