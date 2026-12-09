import type { GameState, CardState } from '../game/types';
import { getEffectiveVitality } from './cardStats';
import { applyWoundAndCheckDeath } from './applyWoundAndCheckDeath';

/**
 * Exert = 1 blessure qui ne peut pas tuer.
 * Refuse (sans toucher la carte) si la vitalité effective ≤ 1.
 */
export const applyExert = (G: GameState, card: CardState): boolean => {
    if (!card) return false;

    const currentVitality = getEffectiveVitality(card, G);
    if (currentVitality <= 1) return false;

    applyWoundAndCheckDeath(G, card, 1, { fromExert: true });

    const cardId = card.instanceId || card.id;
    if (!G.lastExertedCardIds) G.lastExertedCardIds = [];
    if (cardId && !G.lastExertedCardIds.includes(cardId)) {
        G.lastExertedCardIds.push(cardId);
    }

    // File « each time a companion exerts » (Demoralized…).
    if (cardId && card.type === 'COMPANION') {
        if (!G.pendingExertQueue) G.pendingExertQueue = [];
        G.pendingExertQueue.push({ targetId: cardId });
    }

    return true;
};
