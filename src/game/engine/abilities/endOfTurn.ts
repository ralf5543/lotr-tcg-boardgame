import type { Ability, CardState, GameState } from '../../types';
import { applyAbilityEffect } from './applyAbilityEffect';
import { collectCardAbilities } from './collectAbilities';
import { forEachInPlayCard } from './resolveCostTarget';

/**
 * « Discard this condition at the end of (your|the) turn. »
 * Déclenché à l’entrée de `startOfFellowship` (= fin du tour précédent).
 */
export function applyEndOfTurnTriggers(G: GameState): void {
    const pending: { source: CardState; ability: Ability }[] = [];

    forEachInPlayCard(G, (card) => {
        for (const { source, ability } of collectCardAbilities(card)) {
            if (ability.trigger?.type !== 'END_OF_TURN') continue;
            pending.push({ source, ability });
        }
    });

    // Collecte d’abord : une défausse ne doit pas sauter les suivantes.
    for (const { source, ability } of pending) {
        applyAbilityEffect(G, source, ability);
    }
}
