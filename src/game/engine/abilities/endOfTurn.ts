import type { Ability, CardState, GameState } from '../../types';
import { applyAbilityEffect } from './applyAbilityEffect';
import { collectCardAbilities } from './collectAbilities';
import { findInPlayCardOwnerId } from '../../../utils/cardUtils';

function visitAllInPlay(
    G: GameState,
    visit: (card: CardState) => void
): void {
    const visitList = (list?: CardState[]) => {
        if (!list) return;
        for (const card of list) {
            if (!card) continue;
            visit(card);
            for (const att of card.attachments || []) {
                if (att) visit(att);
            }
        }
    };
    for (const player of Object.values(G.players || {})) {
        if (!player) continue;
        visitList(player.fellowshipArea);
        visitList(player.supportArea);
    }
    visitList(G.battlefield);
    for (const site of G.path || []) {
        if (!site) continue;
        for (const att of site.attachments || []) {
            if (att) visit(att as CardState);
        }
    }
}

/**
 * « Discard this condition at the end of (your|the) turn. »
 * Déclenché à l’entrée de `startOfFellowship` (= fin du tour précédent).
 * On parcourt aussi les cartes devenues inactives après le changement de côté.
 */
export function applyEndOfTurnTriggers(G: GameState): void {
    const pending: { source: CardState; ability: Ability }[] = [];
    const endedFor = String(
        G.endedTurnPlayerId || G.fpPlayerId || '0'
    );
    const moves =
        G.movesAtTurnEnd != null ? G.movesAtTurnEnd : G.movesThisTurn || 0;

    visitAllInPlay(G, (card) => {
        for (const { source, ability } of collectCardAbilities(card)) {
            if (ability.trigger?.type !== 'END_OF_TURN') continue;
            const trigger = ability.trigger;
            if (trigger.yourTurn) {
                const ownerId = findInPlayCardOwnerId(G, source);
                if (ownerId != null && String(ownerId) !== endedFor) {
                    continue;
                }
            }
            if (trigger.ifFellowshipMovedAtMostOnce && moves > 1) {
                continue;
            }
            pending.push({ source, ability });
        }
    });

    for (const { source, ability } of pending) {
        applyAbilityEffect(G, source, ability);
    }

    G.endedTurnPlayerId = undefined;
    G.movesAtTurnEnd = undefined;
}
