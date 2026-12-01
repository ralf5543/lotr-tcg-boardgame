import type { GameState } from '../types';

/**
 * Rescan des passifs plateau (WHILE auto-défausse…) après un départ / une mort.
 * Registre synchrone pour éviter les cycles d’import (commonMoves ↔ siteDeparture).
 */
type BoardPassiveWatcher = (G: GameState) => void;

const watchers: BoardPassiveWatcher[] = [];

export function onBoardCardsChanged(watcher: BoardPassiveWatcher): void {
    if (!watchers.includes(watcher)) watchers.push(watcher);
}

/** À appeler quand des cartes quittent le jeu ou meurent (isDead). */
export function notifyBoardCardsChanged(G: GameState): void {
    for (const watcher of watchers) {
        watcher(G);
    }
}
