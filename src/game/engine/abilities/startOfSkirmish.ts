import type { Ability, CardState, GameState } from '../../types';
import { setStatus } from '../../../i18n/status';
import { applyAbilityEffect } from './applyAbilityEffect';
import {
    abilityOwnerPlayerId,
    canPayAbilityCost,
    payAbilityCost,
} from './payAbilityCost';
import { collectCardAbilities } from './collectAbilities';
import {
    forEachInPlayCard,
    resolveCostTarget,
} from './resolveCostTarget';
import {
    skirmishMatchesInvolving,
    skirmishMatchesStartTrigger,
} from './cancelSkirmish';
import { isRingBearerCard } from '../../../utils/cardUtils';
import { getEffectiveVitality } from '../../../utils/cardStats';
import { findForcedChoiceSource } from './startOfManeuver';
import { recordAbilityUseThisPhase } from '../../logic/abilityPhaseUses';
import { abilityHasLegalEffectTarget } from './designation';
import { pauseActionYieldForResponses } from '../responseWindow';
import { addCardToPlayerHand } from '../../logic/initiative';
import { cardMatchesTarget } from '../validations/matchers';

function abilityHasChooseOne(ability: Ability): boolean {
    return (ability.effects || []).some((e) => e.type === 'CHOOSE_ONE');
}

function openForcedChoice(
    G: GameState,
    source: CardState,
    ability: Ability,
    skirmishId: string
): void {
    const sourceInstanceId = source.instanceId || source.id;
    if (!sourceInstanceId) return;
    const fpId = G.fpPlayerId || '0';
    const choose = (ability.effects || []).find((e) => e.type === 'CHOOSE_ONE');
    G.pendingForcedChoice = {
        playerId: fpId,
        sourceInstanceId,
        abilityId: ability.id,
        skirmishId,
        ...(choose && choose.type === 'CHOOSE_ONE'
            ? {
                  options: choose.options.map((o) => ({
                      label: o.label,
                      effects: o.effects,
                  })),
              }
            : {}),
    };
    setStatus(G, 'RING_BEARER_CONSTRAINT_CHOICE');
}

/**
 * « At the start of each skirmish involving X… » — appliqué quand le combat
 * devient actif (selectSkirmish), pas à l’entrée de phase startOfSkirmish.
 * Retourne true si un choix forcé bloque encore la fenêtre d’actions.
 */
export function applyStartOfSkirmishTriggers(
    G: GameState,
    skirmishId: string
): boolean {
    const skirmish = (G.skirmishes || []).find((s) => s.id === skirmishId);
    if (!skirmish) return false;

    forEachInPlayCard(G, (card) => {
        for (const { source, ability } of collectCardAbilities(card)) {
            if (ability.trigger?.type !== 'START_OF_SKIRMISH') continue;
            if (
                !skirmishMatchesStartTrigger(
                    G,
                    skirmish,
                    source,
                    ability.trigger
                )
            ) {
                continue;
            }
            if (
                ability.trigger.whileRingBearer &&
                !isRingBearerCard(source)
            ) {
                continue;
            }
            if (abilityHasChooseOne(ability)) {
                if (!G.pendingForcedChoice) {
                    openForcedChoice(G, source, ability, skirmishId);
                }
                continue;
            }
            // Bilbo… : optionnel → toaster Activer / Passer (pendingWhenPlayed).
            if (ability.optional) {
                if (G.pendingWhenPlayed) continue;
                const ownerId = abilityOwnerPlayerId(G, source);
                if (!ownerId) continue;
                if (!canPayAbilityCost(G, source, ability.cost, ownerId)) {
                    continue;
                }
                if (
                    !abilityHasLegalEffectTarget(
                        G,
                        source,
                        ability,
                        ownerId
                    )
                ) {
                    continue;
                }
                const sourceId = source.instanceId || source.id;
                if (!sourceId) continue;
                G.pendingWhenPlayed = {
                    playerId: ownerId,
                    sourceInstanceId: sourceId,
                    abilityId: ability.id,
                    phase: 'skirmish',
                };
                setStatus(G, 'OPTIONAL_EFFECT_AVAILABLE');
                pauseActionYieldForResponses(G, ownerId);
                continue;
            }
            applyAbilityEffect(G, source, ability);
        }
    });

    return Boolean(G.pendingForcedChoice || G.pendingWhenPlayed);
}

/** Applique l’option choisie d’un `pendingForcedChoice`. */
export function resolveForcedChoice(
    G: GameState,
    playerID: string,
    optionIndex: number,
    discardedHandIds?: string[],
    exertTargetIds?: string[]
): boolean {
    const pending = G.pendingForcedChoice;
    if (!pending || pending.playerId !== playerID) return false;

    const source = findForcedChoiceSource(G, pending.sourceInstanceId);
    const ability = source?.abilities?.find((ab) => ab.id === pending.abilityId);
    const optionFromSnapshot = pending.options?.[optionIndex];
    const choose = ability?.effects?.find((e) => e.type === 'CHOOSE_ONE');
    const option =
        optionFromSnapshot ||
        (choose && choose.type === 'CHOOSE_ONE'
            ? choose.options[optionIndex]
            : undefined);
    if (!source || !option) {
        G.pendingForcedChoice = undefined;
        return false;
    }

    const needsExert = option.effects.find(
        (e) =>
            e.type === 'EXERT' &&
            typeof e.multiCount === 'number' &&
            e.multiCount > 1
    );
    if (needsExert && needsExert.type === 'EXERT') {
        const need = needsExert.multiCount || 0;
        const pool = resolveCostTarget(G, source, needsExert.target).filter(
            (card) =>
                Boolean(card) &&
                !card.isDead &&
                getEffectiveVitality(card, G) > (needsExert.count || 1)
        );
        if (pool.length < need) {
            // Option illégale : pas assez de compagnons exerçables.
            return false;
        }
        if (!exertTargetIds || exertTargetIds.length !== need) {
            // Premier clic : mémoriser l’option, l’UI demandera la désignation.
            G.pendingForcedChoice = {
                ...pending,
                pendingOptionIndex: optionIndex,
                needsExertTargets: need,
            };
            setStatus(G, 'CHOOSE_EXERT_COMPANIONS', { count: need });
            return true;
        }
        if (new Set(exertTargetIds).size !== exertTargetIds.length) {
            return false;
        }
    }

    const needsHand = option.effects.find(
        (e) => e.type === 'DISCARD_FROM_HAND'
    );
    if (
        needsHand &&
        needsHand.type === 'DISCARD_FROM_HAND' &&
        !needsHand.upTo
    ) {
        const need = needsHand.count || 0;
        const filters =
            needsHand.filters && needsHand.filters.length > 0
                ? needsHand.filters
                : undefined;
        const hand = G.players[playerID]?.hand || [];
        const eligible = hand.filter(
            (card) =>
                Boolean(card) && (!filters || cardMatchesTarget(card, filters))
        );
        if (eligible.length < need && !discardedHandIds) {
            // Option illégale : pas assez de cartes.
            return false;
        }
        if (!discardedHandIds || discardedHandIds.length !== need) {
            // Premier clic : mémoriser l’option, l’UI demandera la défausse.
            G.pendingForcedChoice = {
                ...pending,
                pendingOptionIndex: optionIndex,
                needsHandDiscard: need,
                ...(filters ? { needsHandDiscardFilters: filters } : {}),
            };
            setStatus(G, 'CHOOSE_DISCARD_HAND', { count: need });
            return true;
        }
        if (
            filters &&
            !discardedHandIds.every((id) =>
                eligible.some((card) => (card.instanceId || card.id) === id)
            )
        ) {
            return false;
        }
    }

    if (pending.unpaidCost) {
        if (
            pending.unpaidCost.length > 0 &&
            !payAbilityCost(
                G,
                source,
                pending.unpaidCost,
                pending.costChosenTargetId,
                pending.costDiscardedHandIds,
                undefined,
                pending.actingPlayerId
            )
        ) {
            return false;
        }
        if (ability) recordAbilityUseThisPhase(G, source, ability);
    }

    const synthetic: Ability = {
        id: ability?.id || pending.abilityId,
        phases: ability?.phases || [],
        cost: [],
        effects: option.effects,
        source: ability?.source || 'SELF',
        text: ability?.text || '',
    };
    // Option « Passer » (aucun effet) : rien à appliquer.
    if (
        synthetic.effects.length > 0 &&
        !applyAbilityEffect(
            G,
            source,
            synthetic,
            exertTargetIds && exertTargetIds.length > 0
                ? exertTargetIds
                : pending.effectChosenTargetId,
            discardedHandIds
        )
    ) {
        return false;
    }

    G.pendingForcedChoice = undefined;
    if (G.pendingEvent?.type === 'LOSES_SKIRMISH') {
        G.pendingEvent = undefined;
    }
    return true;
}

/** Annule un choix d’effet optionnel (Échap) : le coût n’a pas encore été payé. */
export function cancelForcedChoice(
    G: GameState,
    playerID: string
): boolean {
    const pending = G.pendingForcedChoice;
    if (!pending?.cancelable || pending.playerId !== playerID) {
        return false;
    }

    const restore = pending.cancelRestoreEvent;
    if (restore) {
        const player = G.players[restore.playerId];
        if (player) {
            const discard = player.discard || [];
            const idx = discard.findIndex(
                (c) =>
                    c &&
                    (c.instanceId === pending.sourceInstanceId ||
                        c.id === pending.sourceInstanceId)
            );
            if (idx >= 0) {
                const [card] = discard.splice(idx, 1);
                if (card) {
                    addCardToPlayerHand(G, restore.playerId, card);
                }
            }
            G.twilightPool = Math.max(
                0,
                (G.twilightPool || 0) + restore.twilightDelta
            );
        }
    }

    G.pendingForcedChoice = undefined;
    setStatus(G, 'ACTION_CANCELLED');
    return true;
}

/** Combat encore jouable : les deux côtés ont au moins un vivant. */
function activeSkirmishStillContested(G: GameState): boolean {
    if (!G.activeSkirmishId) return false;
    const skirmish = (G.skirmishes || []).find(
        (s) => s.id === G.activeSkirmishId
    );
    if (!skirmish || skirmish.resolved) return false;

    const fpId = G.fpPlayerId || '0';
    const companion = (G.players[fpId]?.fellowshipArea || []).find(
        (c) =>
            (c.instanceId || c.id) === skirmish.companionId &&
            !c.isDead &&
            getEffectiveVitality(c, G) > 0
    );
    if (!companion) return false;

    const minionIds =
        skirmish.minionIds ||
        (skirmish.minionId ? [skirmish.minionId] : []);
    return (G.battlefield || []).some(
        (c) =>
            !c.isDead &&
            getEffectiveVitality(c, G) > 0 &&
            (minionIds.includes(c.instanceId || '') ||
                minionIds.includes(c.id))
    );
}

export function openSkirmishActionWindow(G: GameState): void {
    const fpId = G.fpPlayerId || '0';
    // Aragorn Guide / blessure mid-combat : ne pas rouvrir un combat déjà
    // vidé ou résolu (le toaster YOU_PLAY le rouvrait à tort).
    if (!activeSkirmishStillContested(G)) return;
    G.actionWindow = {
        isOpen: true,
        activePlayerId: fpId,
        title: 'PHASE DE COMBAT',
        message:
            'Phase d’actions de combat : jouez des cartes / effets ou passez.',
        canPass: true,
        passesCount: 0,
    };
}
