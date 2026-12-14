import type { CardState, GameState } from '../types';
import { setStatus } from '../../i18n/status';
import { applyAbilityEffect } from '../engine/abilities/applyAbilityEffect';
import {
    findUniqueCardByTargetId,
    getFpDiscardCandidates,
} from '../engine/abilities/designation';
import { findTargetCard } from '../../utils/cardUtils';

/**
 * FP désigne après un effet Ombre (Dol Guldur : défausse ; Arc : affaiblir…).
 */
export function resolvePendingFpDiscard(
    G: GameState,
    playerID: string,
    chosenTargetId: string
): boolean {
    const pending = G.pendingFpDiscard;
    if (!pending || pending.playerId !== playerID) return false;

    const source = findTargetCard(
        G,
        pending.sourceInstanceId
    ) as CardState | null;
    const ability = source?.abilities?.find((ab) => ab.id === pending.abilityId);
    if (!source || !ability) {
        G.pendingFpDiscard = undefined;
        return false;
    }

    const legal = getFpDiscardCandidates(G, source, ability);
    const target = findUniqueCardByTargetId(legal, chosenTargetId);
    if (!target) return false;

    const kind = pending.kind || 'DISCARD';
    // Appliquer seulement l’effet chooser FP (coût déjà payé à l’activation).
    const effectOnly = {
        ...ability,
        effects: (ability.effects || []).filter(
            (e) =>
                e.chooser === 'FREE_PEOPLE' &&
                (kind === 'EXERT'
                    ? e.type === 'EXERT'
                    : e.type === 'DISCARD')
        ),
    };
    if (
        !applyAbilityEffect(
            G,
            source,
            effectOnly,
            chosenTargetId,
            undefined,
            undefined,
            playerID
        )
    ) {
        return false;
    }

    G.pendingFpDiscard = undefined;
    if (kind === 'EXERT') {
        const name =
            target.i18n?.fr?.title || target.title || 'Le personnage';
        setStatus(G, 'CHARACTER_EXERTED', { card: name });
    } else {
        const name =
            target.i18n?.fr?.title || target.title || 'La situation';
        setStatus(G, 'CARD_DISCARDED', { card: name });
    }
    return true;
}
