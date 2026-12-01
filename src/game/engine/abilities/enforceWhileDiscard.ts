import type { Ability, CardState, GameState } from '../../types';
import { discardCardFromPlay } from '../../../utils/discardCardFromPlay';
import { onBoardCardsChanged } from '../../logic/boardPassives';
import { whileConditionHolds } from '../../logic/stats/mechanics/whileModifier';
import { forEachInPlayCard } from './resolveCostTarget';

function abilityHasSelfDiscard(ability: Ability): boolean {
    return (ability.effects || []).some(
        (effect) =>
            effect.type === 'DISCARD' &&
            effect.target === 'SELF' &&
            (effect.count ?? 1) >= 1
    );
}

/** Évite la re-entrée (défausse → rescan → même carte). */
let enforcingWhileSelfDiscards = false;

/**
 * Capacités WHILE avec défausse SELF (Balrog hors souterrain,
 * Orques maraudeurs sans autre Orque…) : rescanne le plateau ;
 * si la condition tient, défausse immédiatement.
 */
export function enforceWhileSelfDiscards(G: GameState): void {
    if (enforcingWhileSelfDiscards) return;
    enforcingWhileSelfDiscards = true;
    try {
        // Boucle : une défausse peut en déclencher une autre (chaîne).
        for (let guard = 0; guard < 16; guard++) {
            const toDiscard: CardState[] = [];
            forEachInPlayCard(G, (card) => {
                if (card.isDead) return;
                for (const ability of card.abilities || []) {
                    if (ability.trigger?.type !== 'WHILE') continue;
                    if (!abilityHasSelfDiscard(ability)) continue;
                    if (!whileConditionHolds(G, card, ability)) continue;
                    toDiscard.push(card);
                    break;
                }
            });
            if (toDiscard.length === 0) break;
            for (const card of toDiscard) {
                discardCardFromPlay(G, card);
            }
        }
    } finally {
        enforcingWhileSelfDiscards = false;
    }
}

onBoardCardsChanged(enforceWhileSelfDiscards);
