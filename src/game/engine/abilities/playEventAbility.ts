import type { Ability, CardState, GameState } from '../../types';
import { applyFormatCardOverrides } from '../../../decks/formatCardOverrides';
import { abilityMatchesPhase } from './collectAbilities';
import { applyAbilityEffect } from './applyAbilityEffect';
import {
    abilityNeedsHandDiscard,
    canPayAbilityCost,
    payAbilityCost,
} from './payAbilityCost';
import {
    abilityHasLegalEffectTarget,
    abilityNeedsCostDesignation,
    abilityNeedsEffectDesignation,
    costAndEffectShareHandDesignation,
    getCostDesignationCount,
    pickSharedEffectTargetId,
} from './designation';
import { abilityMeetsPlayRestrictions } from './abilityRestrictions';
import { isResponseWindowOpen } from '../responseWindow';

function abilityPhaseToMatch(G: GameState, rawPhase: string): string {
    return isResponseWindowOpen(G) ? 'RESPONSE' : rawPhase;
}

function eventAbilityMatchesPhase(
    card: CardState,
    ability: Ability,
    rawPhase: string
): boolean {
    if (ability.phases?.length) {
        return abilityMatchesPhase(ability, rawPhase);
    }
    if (card.phases?.length) {
        return abilityMatchesPhase(
            { ...ability, phases: card.phases },
            rawPhase
        );
    }
    return true;
}

/**
 * Première capacité d’événement jouable pour la phase.
 * Si `G` est fourni, respecte aussi les restrictions de site / assignation,
 * le coût, et l’existence d’une cible d’effet légale (Incognito dwelling
 * sans Hobbit au combat → on tente l’autre clause, etc.).
 */
export function findEventAbilityForPhase(
    card: CardState,
    rawPhase: string,
    G?: GameState
): Ability | undefined {
    if (card.type !== 'EVENT' || !card.abilities?.length) return undefined;
    const effective = G
        ? applyFormatCardOverrides(card, G.setupState?.matchFormat)
        : card;
    const phaseMatches = (effective.abilities || []).filter((ability) =>
        eventAbilityMatchesPhase(effective, ability, rawPhase)
    );
    if (!G) return phaseMatches[0];

    const restricted = phaseMatches.filter((ability) =>
        abilityMeetsPlayRestrictions(G, effective, ability)
    );
    const fullyPlayable = restricted.find(
        (ability) =>
            canPayAbilityCost(G, effective, ability.cost) &&
            abilityHasLegalEffectTarget(G, effective, ability)
    );
    return fullyPlayable ?? restricted[0];
}

/**
 * Événement depuis la main : le texte parsé est le coût / effet du play,
 * pas une capacité « déjà en jeu ».
 */
export function canPayEventAbility(
    G: GameState,
    card: CardState,
    rawPhase: string
): { valid: boolean; reason?: string } {
    if (card.type !== 'EVENT') {
        return { valid: true };
    }
    if (!card.abilities?.length) {
        return {
            valid: false,
            reason: 'Cet événement n’a pas d’effet connu.',
        };
    }

    const ability = findEventAbilityForPhase(
        card,
        abilityPhaseToMatch(G, rawPhase),
        G
    );
    if (!ability) {
        return {
            valid: false,
            reason: 'Aucune capacité de cet événement ne correspond à la phase actuelle.',
        };
    }

    if (!canPayAbilityCost(G, card, ability.cost)) {
        return {
            valid: false,
            reason: 'Le coût de cet événement ne peut pas être payé.',
        };
    }

    if (!abilityHasLegalEffectTarget(G, card, ability)) {
        return {
            valid: false,
            reason: 'Aucune cible valide pour cet événement.',
        };
    }

    return { valid: true };
}

export function applyEventAbility(
    G: GameState,
    card: CardState,
    rawPhase: string,
    chosenTargetId?: string | string[],
    discardedHandIds?: string[]
): boolean {
    if (card.type !== 'EVENT') return true;
    if (!card.abilities?.length) return false;

    const ability = findEventAbilityForPhase(
        card,
        abilityPhaseToMatch(G, rawPhase),
        G
    );
    if (!ability) return false;

    if (abilityNeedsHandDiscard(ability) && !discardedHandIds?.length) {
        return false;
    }

    const needsCost = abilityNeedsCostDesignation(G, card, ability);
    const needsEffect = abilityNeedsEffectDesignation(G, card, ability);
    const ids = Array.isArray(chosenTargetId)
        ? chosenTargetId
        : chosenTargetId
          ? [chosenTargetId]
          : [];

    const costNeed = getCostDesignationCount(ability);
    const costArg =
        costNeed > 1 ? ids.slice(0, costNeed) : ids[0];

    const pay = (chosen?: string | string[], effectId?: string) =>
        payAbilityCost(
            G,
            card,
            ability.cost,
            chosen,
            discardedHandIds,
            effectId
        );

    // Coût désigné + effet désigné
    if (needsCost && needsEffect) {
        // Même filtre (Hobbit → Hobbit) ou sous-ensemble (Fallen Lord :
        // Porteur + Nain → effet sur le Nain) : pas de 3ᵉ clic.
        if (costAndEffectShareHandDesignation(ability)) {
            if (costNeed > 1) {
                if (ids.length < costNeed) return false;
                const costIds = ids.slice(0, costNeed);
                if (!pay(costIds)) {
                    return false;
                }
                const effectId = pickSharedEffectTargetId(
                    G,
                    card,
                    ability,
                    costIds
                );
                return applyAbilityEffect(
                    G,
                    card,
                    ability,
                    effectId,
                    discardedHandIds,
                    costIds
                );
            }
            const sharedId = ids[0];
            if (!sharedId) return false;
            if (!pay(sharedId)) return false;
            return applyAbilityEffect(
                G,
                card,
                ability,
                sharedId,
                discardedHandIds,
                sharedId
            );
        }
        // Coût ×N distincts + effet : [cost1…costN, effectId]
        const effectTargetId = ids[costNeed];
        if (
            !effectTargetId ||
            (costNeed > 1
                ? ids.length < costNeed + 1
                : !ids[0])
        ) {
            return false;
        }
        if (!pay(costArg, effectTargetId)) return false;
        return applyAbilityEffect(
            G,
            card,
            ability,
            effectTargetId,
            discardedHandIds,
            costArg
        );
    }

    // Multi-défausse : au plus le compte imprimé ; le détail (autant que
    // possible) est validé dans applyAbilityEffect.
    const discardMulti = (ability.effects || []).find(
        (item) =>
            item.type === 'DISCARD' &&
            !item.chooser &&
            Array.isArray(item.target) &&
            (item.count || 1) > 1
    );
    if (discardMulti && discardMulti.type === 'DISCARD') {
        const max = discardMulti.count || 1;
        if (ids.length > max || new Set(ids).size !== ids.length) {
            return false;
        }
    }

    // Coût seul / effet seul / replace REGION ([path, deck]) / pas de cible
    if (needsCost && costNeed > 1 && ids.length < costNeed) {
        return false;
    }

    // Même règle que activateAbility : CHOOSE_ONE (toi) → coût reporté + Annuler.
    // Seulement en premier effet : après une pioche (Strange Device…), le
    // « Then » ne s’annule plus.
    const chooseOne = ability.effects?.[0];
    const delayCostUntilChoice =
        chooseOne?.type === 'CHOOSE_ONE' &&
        (!chooseOne.chooser || chooseOne.chooser === 'OWNER');

    if (delayCostUntilChoice) {
        if (!canPayAbilityCost(G, card, ability.cost)) return false;
        if (!applyAbilityEffect(G, card, ability, chosenTargetId)) {
            return false;
        }
        if (G.pendingForcedChoice) {
            G.pendingForcedChoice.cancelable = true;
            G.pendingForcedChoice.unpaidCost = ability.cost;
            G.pendingForcedChoice.costChosenTargetId =
                typeof costArg === 'string' ? costArg : costArg?.[0];
            G.pendingForcedChoice.costDiscardedHandIds = discardedHandIds;
        }
        return true;
    }

    if (!pay(costArg, Array.isArray(chosenTargetId) ? chosenTargetId[0] : chosenTargetId)) {
        return false;
    }
    // Effet ancré sur le coût (Courroux Sanguinaire…) : l’id sert de
    // COST_TARGET, pas de cible de blessure — sinon on cherche le séide
    // affaibli parmi les compagnons et l’événement revient en main.
    const effectUsesCostTarget = (ability.effects || []).some(
        (item) =>
            ('involving' in item && item.involving === 'COST_TARGET') ||
            ('target' in item && item.target === 'COST_TARGET') ||
            ('host' in item && item.host === 'COST_TARGET') ||
            ('minion' in item && item.minion === 'COST_TARGET')
    );
    if (
        (needsCost && !needsEffect) ||
        (effectUsesCostTarget && costArg)
    ) {
        return applyAbilityEffect(
            G,
            card,
            ability,
            undefined,
            undefined,
            costArg
        );
    }
    return applyAbilityEffect(G, card, ability, chosenTargetId);
}
