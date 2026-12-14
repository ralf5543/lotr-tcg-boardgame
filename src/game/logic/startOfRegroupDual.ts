import type { GameState } from '../types';

/**
 * Début de ralliement = dual parallèle (CR) : chaque camp gère son
 * rassembleur et ses capacités de début **en même temps**.
 * L’attente n’apparaît que quand **ce** joueur n’a plus rien à faire
 * et que l’adversaire si.
 */

export function musterPendingFor(
    G: GameState,
    playerId: string
): boolean {
    const slot = G.musterState?.players?.[String(playerId)];
    return Boolean(slot && !slot.isDone);
}

export function startOfPhasePendingFor(
    G: GameState,
    playerId: string
): boolean {
    const slot = G.startOfPhaseState?.players?.[String(playerId)];
    return Boolean(slot && !slot.isDone);
}

/** Encore du travail de début de ralliement pour ce joueur. */
export function hasPendingStartOfRegroupWork(
    G: GameState,
    playerId: string
): boolean {
    return (
        musterPendingFor(G, playerId) ||
        startOfPhasePendingFor(G, playerId)
    );
}

/**
 * J’ai fini mon début ; l’adversaire non → toaster « en attente » +
 * pas d’action de jeu (chrome seul).
 */
export function waitingOnOpponentStartOfRegroup(
    G: GameState,
    playerId: string
): boolean {
    const pid = String(playerId);
    const fpId = String(G.fpPlayerId || '0');
    const otherId = pid === fpId ? (fpId === '0' ? '1' : '0') : fpId;

    // Pas en dual-wait de début de ralliement.
    if (!G.musterState && !G.startOfPhaseState) return false;

    if (hasPendingStartOfRegroupWork(G, pid)) return false;
    return hasPendingStartOfRegroupWork(G, otherId);
}
