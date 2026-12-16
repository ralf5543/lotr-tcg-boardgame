import type { Ability, AbilityEffect, CardState, GameState } from '../../types';
import { setStatus } from '../../../i18n/status';
import { applyAbilityEffect } from './applyAbilityEffect';
import { abilityOwnerPlayerId } from './payAbilityCost';
import { forEachInPlayCard } from './resolveCostTarget';
import { areBurdenRemovalsForbidden } from '../../logic/sites';

/** Une suite sans effet possible (0 fardeau…) n’ouvre pas de toaster. */
function winFollowUpHasEffect(G: GameState, effects: AbilityEffect[]): boolean {
    return effects.every((effect) => {
        if (effect.type === 'REMOVE_BURDENS') {
            const fpId = G.fpPlayerId || '0';
            return (
                !areBurdenRemovalsForbidden(G) &&
                (G.players[fpId]?.burdens || 0) > 0
            );
        }
        return true;
    });
}

/**
 * « If that X wins this skirmish, you may … » : à la victoire du combat
 * `skirmishId`, offre (toaster Activer / Passer) ou applique la suite armée
 * par `ARM_WIN_FOLLOW_UP`. Les suites du combat sont consommées, gagnant ou non.
 */
export function offerWinFollowUps(
    G: GameState,
    winnerIds: string[],
    skirmishId?: string
): void {
    if (!skirmishId) return;
    const armed: CardState[] = [];
    forEachInPlayCard(G, (card) => {
        if (card.tempWinFollowUp?.skirmishId === skirmishId) armed.push(card);
    });

    for (const card of armed) {
        const followUp = card.tempWinFollowUp;
        delete card.tempWinFollowUp;
        if (!followUp) continue;
        const cardId = card.instanceId || card.id;
        if (!cardId || !winnerIds.includes(cardId)) continue;
        if (!winFollowUpHasEffect(G, followUp.effects)) continue;
        const ownerId = abilityOwnerPlayerId(G, card);
        if (!ownerId) continue;

        const ability: Ability = {
            id: `${followUp.abilityId || followUp.sourceCardId || cardId}:win-follow-up`,
            phases: [],
            cost: [],
            effects: followUp.effects,
            source: 'SELF',
            text: followUp.text || '',
        };

        if (!followUp.optional) {
            applyAbilityEffect(G, card, ability);
            continue;
        }

        const entry = {
            playerId: ownerId,
            sourceInstanceId: cardId,
            abilityId: ability.id,
            phase: 'skirmish',
            syntheticAbility: ability,
            ...(followUp.sourceCardId
                ? { clauseCardId: followUp.sourceCardId }
                : {}),
        };
        if (G.pendingWhenPlayed) {
            if (!G.pendingYouPlayQueue) G.pendingYouPlayQueue = [];
            G.pendingYouPlayQueue.push(entry);
            continue;
        }
        G.pendingWhenPlayed = entry;
        setStatus(G, 'OPTIONAL_EFFECT_AVAILABLE');
    }
}
