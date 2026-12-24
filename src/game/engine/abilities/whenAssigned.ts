import type { Ability, CardState, GameState } from '../../types';
import { applyAbilityEffect } from './applyAbilityEffect';
import { collectCardAbilities } from './collectAbilities';
import { forEachInPlayCard } from './resolveCostTarget';
import { cardMatchesTarget } from '../validations/matchers';
import { applyExert } from '../../../utils/applyExert';
import { tryOpenExertResponse } from '../responseWindow';
import { isExhausted } from '../../../utils/cardStats';
import { abilityMeetsPlayRestrictions } from './abilityRestrictions';
import { abilityOwnerPlayerId } from './payAbilityCost';
import { getEffectiveResistance, getEffectiveVitality } from '../../../utils/cardStats';
import { setStatus } from '../../../i18n/status';
import { pauseActionYieldForResponses } from '../responseWindow';

function assignedCompanionMeetsTrigger(
    G: GameState,
    ability: Ability,
    companion?: CardState | null
): boolean {
    const trigger = ability.trigger;
    if (!trigger || trigger.type !== 'WHEN_ASSIGNED') return false;
    if (trigger.toExhaustedCompanion) {
        if (
            !companion ||
            companion.type !== 'COMPANION' ||
            !isExhausted(companion, G)
        ) {
            return false;
        }
    }
    if (typeof trigger.companionMaxResistance === 'number') {
        if (!companion || companion.type !== 'COMPANION') return false;
        const fpId = G.fpPlayerId || '0';
        const burdens = G.players[fpId]?.burdens || 0;
        if (
            getEffectiveResistance(companion, burdens, G) >
            trigger.companionMaxResistance
        ) {
            return false;
        }
    }
    return true;
}

function assignedExertNeedsCompanion(
    ability: Ability,
    companion?: CardState | null,
    G?: GameState
): boolean {
    const exertsCompanion = (ability.effects || []).some(
        (effect) =>
            effect.type === 'EXERT' &&
            (effect.target === 'SKIRMISHING' ||
                (Array.isArray(effect.target) &&
                    effect.target.some((group) =>
                        group.includes('COMPANION')
                    )))
    );
    if (!exertsCompanion) return true;
    if (!companion || !G) return false;
    return getEffectiveVitality(companion, G) > 1;
}

function beginOptionalWhenAssigned(
    G: GameState,
    source: CardState,
    ability: Ability,
    companion: CardState
): void {
    const playerId = abilityOwnerPlayerId(G, source);
    const sourceInstanceId = source.instanceId || source.id;
    const companionId = companion.instanceId || companion.id;
    if (!playerId || !sourceInstanceId || !companionId) return;
    G.pendingWhenPlayed = {
        playerId,
        sourceInstanceId,
        abilityId: ability.id,
        assignedCompanionId: companionId,
    };
    setStatus(G, 'OPTIONAL_EFFECT_AVAILABLE');
    pauseActionYieldForResponses(G, playerId);
}

/**
 * À l’affectation d’un séide : effets WHEN_ASSIGNED (Mad Thing : +3 force
 * jusqu’au regroupement ; Brutal Easterling : épuisé → acharné ;
 * Wrathful Hillman : pas plaines → crépuscule ou défausse ;
 * Cimeterre / Mountain Orc : affaiblir le compagnon).
 * `companion` : compagnon assigné (Brutal Easterling…).
 */
export function resolveWhenAssigned(
    G: GameState,
    card: CardState,
    by: 'FREE_PEOPLE' | 'SHADOW',
    companion?: CardState | null
): void {
    const rows = collectCardAbilities(card);
    for (const { source, ability } of rows) {
        if (ability.trigger?.type !== 'WHEN_ASSIGNED') continue;
        if (ability.trigger.by && ability.trigger.by !== by) continue;
        if (!assignedCompanionMeetsTrigger(G, ability, companion)) continue;
        if (!abilityMeetsPlayRestrictions(G, source, ability)) continue;
        if (!assignedExertNeedsCompanion(ability, companion, G)) continue;

        if (ability.optional) {
            if (G.pendingWhenPlayed) continue;
            if (!companion) continue;
            beginOptionalWhenAssigned(G, source, ability, companion);
            continue;
        }

        const companionId = companion?.instanceId || companion?.id;
        applyAbilityEffect(
            G,
            source,
            ability,
            companionId
        );
    }
}

/**
 * Unferth : chaque fois que le FP assigne un compagnon/allié à un séide
 * matchant, ce personnage doit s’affaiblir.
 */
export function resolveWhenFpAssignsTo(
    G: GameState,
    companion: CardState,
    minion: CardState
): void {
    forEachInPlayCard(G, (card) => {
        for (const ability of card.abilities || []) {
            if (ability.trigger?.type !== 'WHEN_FP_ASSIGNS_TO') continue;
            if (!cardMatchesTarget(minion, ability.trigger.to)) continue;
            applyExert(G, companion);
        }
    });
    if (G.pendingExertQueue?.length) {
        tryOpenExertResponse(G);
    }
}
