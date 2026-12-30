import { formatStatusNotice, setStatus } from '../../i18n/status';
import type { StatusKey, StatusParams } from '../../i18n/status';
import type {
    Ability,
    CardState,
    GameState,
    PendingEvent,
} from '../types';
import { applyWoundAndCheckDeath } from '../../utils/applyWoundAndCheckDeath';
import { applyExhaust } from '../../utils/applyExhaust';
import { findTargetCard, isRingBearerCard } from '../../utils/cardUtils';
import { clearActionableFlags } from '../../utils/clearActionableFlags';
import {
    canPayAbilityCost,
    payAbilityCost,
    abilityNeedsHandDiscard,
} from './abilities/payAbilityCost';
import {
    abilityHasLegalEffectTarget,
    abilityNeedsCostDesignation,
    abilityNeedsEffectDesignation,
    findUniqueCardByTargetId,
    getEffectDesignationCandidates,
} from './abilities/designation';
import { abilityMeetsPlayRestrictions } from './abilities/abilityRestrictions';
import {
    findBearer,
    forEachInPlayCard,
    resolveLoserTargets,
    resolveWinnerTargets,
} from './abilities/resolveCostTarget';
import { skirmishMatchesInvolving } from './abilities/cancelSkirmish';
import { cardMatchesTarget } from './validations/matchers';
import {
    abilityMatchesPhase,
    abilityUsesResponseToaster,
    collectProjectedAbilities,
} from './abilities/collectAbilities';
import { applyAbilityEffect } from './abilities/applyAbilityEffect';
import { offerWinFollowUps } from './abilities/winFollowUp';
import { appendAbilityUsedJournal } from '../logic/journal';
import {
    getEffectiveResistance,
    getEffectiveVitality,
    matchesResistanceFilter,
} from '../../utils/cardStats';
import { applyExert } from '../../utils/applyExert';
import { getEffectiveTwilightCost } from '../../utils/roamingDetection';
import {
    getWhileRoamingPenaltyModifier,
    getWhileTwilightCostModifier,
} from '../logic/stats/mechanics/whileModifier';
import {
    canCardTakeWound,
    getCurrentSiteIndex,
    isWoundPreventionForbidden,
} from '../logic/sites';
import { yieldPriorityAfterAction } from './actionWindow';
import { cancelSkirmish } from './abilities/cancelSkirmish';
import { enterPhase } from '../logic/phaseEntry';
import { addThreats } from '../logic/threats';
import {
    otherPlayerId,
    playerDisplayName,
} from '../logic/playerName';
import { discardCardFromPlay } from '../../utils/discardCardFromPlay';

const matchCard = (card: CardState, targetId: string): boolean =>
    card.instanceId === targetId || card.id === targetId;

function responseKey(source: CardState, ability: Ability): string {
    return `${source.instanceId || source.id}::${ability.id}`;
}

function isResponseAlreadyUsed(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    const used = G.responseWindow?.usedResponseKeys;
    if (!used || used.length === 0) return false;
    return used.includes(responseKey(source, ability));
}

export function markResponseUsed(
    G: GameState,
    source: CardState,
    ability: Ability
): void {
    // Peut être appelé avant l’ouverture (auto-résolution obligatoire).
    if (!G.responseWindow) {
        G.responseWindow = {
            isOpen: false,
            activePlayerId: G.fpPlayerId || '0',
            title: '',
            message: '',
            canPass: true,
            passesCount: 0,
            usedResponseKeys: [],
        };
    }
    const key = responseKey(source, ability);
    const used = G.responseWindow.usedResponseKeys || [];
    if (used.includes(key)) return;
    G.responseWindow.usedResponseKeys = [...used, key];
}

export function responseAbilityStillAvailable(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    return !isResponseAlreadyUsed(G, source, ability);
}

export function isResponseWindowOpen(G: GameState): boolean {
    return Boolean(G.responseWindow?.isOpen);
}

/**
 * Réponses / choix encore ouverts après un combat — le joueur ne doit pas
 * encore choisir le prochain combat (halo + bandeau + SKIRMISH_SELECT).
 * Aligné sur le garde de `selectSkirmish`.
 */
export function hasPendingSkirmishResponses(G: GameState): boolean {
    return Boolean(
        G.responseWindow?.isOpen ||
            G.pendingEvent ||
            G.pendingWinsSkirmish ||
            G.pendingLosesSkirmish ||
            G.pendingForcedChoice ||
            G.pendingWhenPlayed
    );
}

export function canActInResponseWindow(
    G: GameState,
    playerID: string
): boolean {
    if (!G.responseWindow?.isOpen) return true;
    return String(G.responseWindow.activePlayerId) === String(playerID);
}

export function abilityMatchesTrigger(
    ability: Ability,
    event: PendingEvent | undefined,
    source: CardState,
    G: GameState
): boolean {
    if (!ability.trigger || !event) return false;
    if (ability.trigger.type !== event.type) return false;

    if (event.type === 'WINS_SKIRMISH') {
        if (ability.trigger.type !== 'WINS_SKIRMISH') return false;
        if (
            ability.trigger.byOverwhelm &&
            !event.byOverwhelm
        ) {
            return false;
        }
        if (
            typeof ability.trigger.spotThreats === 'number' &&
            ability.trigger.spotThreats > 0
        ) {
            const fpId = G.fpPlayerId || '0';
            const threats = G.players[fpId]?.threats || 0;
            if (threats < ability.trigger.spotThreats) return false;
        }
        if (resolveWinnerTargets(G, source, ability).length === 0) {
            return false;
        }
        return true;
    }

    if (event.type === 'LOSES_SKIRMISH') {
        if (ability.trigger.type !== 'LOSES_SKIRMISH') return false;
        if (ability.trigger.fierce && !G.isFierceAssignment) {
            return false;
        }
        if (resolveLoserTargets(G, source, ability).length === 0) {
            return false;
        }
        const involving = ability.trigger.involving;
        if (involving) {
            const skirmish = (G.skirmishes || []).find(
                (s) => s.id === event.skirmishId
            );
            if (!skirmish) return false;
            if (
                !skirmishMatchesInvolving(G, skirmish, source, involving)
            ) {
                return false;
            }
        }
        return true;
    }

    if (event.type === 'FELLOWSHIP_MOVES') {
        return ability.trigger.type === 'FELLOWSHIP_MOVES';
    }

    if (event.type === 'PUTS_ON_THE_ONE_RING') {
        return ability.trigger.type === 'PUTS_ON_THE_ONE_RING';
    }

    if (event.type === 'ABOUT_TO_USE_ABILITY') {
        if (ability.trigger.type !== 'ABOUT_TO_USE_ABILITY') return false;
        const trigger = ability.trigger;
        const fpId = G.fpPlayerId || '0';
        if (trigger.usedBy === 'FREE_PEOPLE') {
            if (String(event.actingPlayerId) !== String(fpId)) return false;
        } else if (trigger.usedBy === 'SHADOW') {
            if (String(event.actingPlayerId) === String(fpId)) return false;
        }
        const usedSource = findTargetCard(
            G,
            event.sourceInstanceId
        ) as CardState | null;
        if (trigger.abilityPhases && trigger.abilityPhases.length > 0) {
            const usedAbility = usedSource?.abilities?.find(
                (ab) => ab.id === event.abilityId
            );
            if (!usedAbility) return false;
            const phases = (usedAbility.phases || []).map((p) =>
                String(p).toUpperCase()
            );
            const wanted = trigger.abilityPhases.map((p) =>
                String(p).toUpperCase()
            );
            if (!wanted.some((phase) => phases.includes(phase))) {
                return false;
            }
        }
        if (trigger.sourceTarget != null) {
            if (!usedSource) return false;
            if (trigger.sourceTarget === 'SELF') {
                if (
                    !matchCard(
                        usedSource,
                        source.instanceId || source.id
                    )
                ) {
                    return false;
                }
            } else if (Array.isArray(trigger.sourceTarget)) {
                if (!cardMatchesTarget(usedSource, trigger.sourceTarget)) {
                    return false;
                }
            } else {
                return false;
            }
        }
        if (typeof trigger.resistanceAtMost === 'number') {
            if (!usedSource) return false;
            const burdens =
                G.players[G.fpPlayerId || '0']?.burdens || 0;
            if (
                getEffectiveResistance(usedSource, burdens, G) >
                trigger.resistanceAtMost
            ) {
                return false;
            }
        }
        if (trigger.requiresExertCost) {
            const usedAbility = usedSource?.abilities?.find(
                (ab) => ab.id === event.abilityId
            );
            const hasExert = (usedAbility?.cost || []).some(
                (opt) => (opt.exert?.length || 0) > 0
            );
            if (!hasExert) return false;
        }
        return true;
    }

    if (event.type === 'CHARACTER_DIES') {
        if (ability.trigger.type !== 'CHARACTER_DIES') return false;
        const dead = findTargetCard(G, event.deadCardId) as CardState | null;
        if (!dead || !dead.isDead) return false;
        const target = ability.trigger.target;
        let targetOk = false;
        if (target === 'SELF') {
            targetOk = matchCard(dead, source.instanceId || source.id);
        } else if (Array.isArray(target)) {
            targetOk = cardMatchesTarget(dead, target);
        }
        if (!targetOk) return false;
        if (ability.trigger.inSkirmish && !event.skirmishId) return false;

        const involving = ability.trigger.involving;
        if (involving) {
            const skirmishId = event.skirmishId || G.activeSkirmishId;
            const skirmish = (G.skirmishes || []).find(
                (s) => s.id === skirmishId
            );
            if (!skirmish) return false;
            if (
                !skirmishMatchesInvolving(G, skirmish, source, involving)
            ) {
                return false;
            }
        }
        return true;
    }

    if (event.type === 'TAKES_WOUND') {
        if (ability.trigger.type !== 'TAKES_WOUND') return false;
        if (ability.trigger.inSkirmish && !isInSkirmish(G)) return false;

        const wounded = findTargetCard(G, event.targetId) as CardState | null;
        if (!wounded) return false;

        const target = ability.trigger.target;
        let targetOk = false;
        if (target === 'SELF') {
            targetOk = matchCard(wounded, source.instanceId || source.id);
        } else if (target === 'BEARER') {
            const bearer = findBearer(G, source);
            targetOk = Boolean(
                bearer && matchCard(bearer, event.targetId)
            );
        } else if (Array.isArray(target)) {
            targetOk = cardMatchesTarget(wounded, target);
        }
        if (!targetOk) return false;

        const involving = ability.trigger.involving;
        if (involving) {
            const skirmishId = event.skirmishId || G.activeSkirmishId;
            const skirmish = (G.skirmishes || []).find(
                (s) => s.id === skirmishId
            );
            if (!skirmish) return false;
            if (
                !skirmishMatchesInvolving(G, skirmish, source, involving)
            ) {
                return false;
            }
        }
        return true;
    }

    if (event.type === 'ABOUT_TO_DISCARD') {
        if (ability.trigger.type !== 'ABOUT_TO_DISCARD') return false;
        if (ability.trigger.byShadowCard && !event.byShadowCard) return false;
        const discarded = findTargetCard(G, event.targetId) as CardState | null;
        if (!discarded) return false;
        const target = ability.trigger.target;
        if (target === 'SELF') {
            return matchCard(discarded, source.instanceId || source.id);
        }
        if (Array.isArray(target)) {
            return cardMatchesTarget(discarded, target);
        }
        return false;
    }

    if (event.type === 'ABOUT_TO_ADD_BURDEN') {
        if (ability.trigger.type !== 'ABOUT_TO_ADD_BURDEN') return false;
        if (ability.trigger.byShadowCard && !event.byShadowCard) return false;
        return event.count > 0;
    }

    if (event.type === 'HEAL') {
        if (ability.trigger.type !== 'HEAL') return false;
        if (ability.trigger.byFreePeoples && !event.byFreePeoples) {
            return false;
        }
        const healed = findTargetCard(G, event.targetId) as CardState | null;
        if (!healed) return false;
        const target = ability.trigger.target;
        if (target === 'SELF') {
            return matchCard(healed, source.instanceId || source.id);
        }
        if (Array.isArray(target)) {
            return cardMatchesTarget(healed, target);
        }
        return false;
    }

    if (event.type === 'EXERTS') {
        if (ability.trigger.type !== 'EXERTS') return false;
        const exerted = findTargetCard(G, event.targetId) as CardState | null;
        if (!exerted || exerted.isDead) return false;
        const target = ability.trigger.target;
        if (target === 'SELF') {
            return matchCard(exerted, source.instanceId || source.id);
        }
        if (Array.isArray(target)) {
            return cardMatchesTarget(exerted, target);
        }
        return false;
    }

    if (event.type !== 'ABOUT_TO_WOUND') return false;
    if (ability.trigger.type !== 'ABOUT_TO_WOUND') return false;
    if (ability.trigger.inSkirmish && !isInSkirmish(G)) return false;
    // Steward's Tomb : « Wounds cannot be prevented ».
    if (
        isWoundPreventionForbidden(G) &&
        (ability.effects || []).some((e) => e.type === 'PREVENT_WOUND')
    ) {
        return false;
    }

    const wounded = findTargetCard(G, event.targetId) as CardState | null;
    if (!wounded) return false;

    const target = ability.trigger.target;
    if (target === 'SELF') return matchCard(wounded, source.instanceId || source.id);
    if (target === 'BEARER') {
        const bearer = findBearer(G, source);
        return Boolean(
            bearer && matchCard(bearer, event.targetId)
        );
    }
    if (Array.isArray(target)) {
        if (!cardMatchesTarget(wounded, target)) return false;
        if (
            ability.trigger.excludeSource &&
            matchCard(wounded, source.instanceId || source.id)
        ) {
            return false;
        }
        if (typeof ability.trigger.minResistance === 'number') {
            const burdens =
                G.players[G.fpPlayerId || '0']?.burdens || 0;
            if (
                !matchesResistanceFilter(
                    wounded,
                    burdens,
                    { minResistance: ability.trigger.minResistance },
                    G
                )
            ) {
                return false;
            }
        }
        return true;
    }
    return false;
}

function isResponseAbility(ability: Ability): boolean {
    return abilityMatchesPhase(ability, 'RESPONSE');
}


function cardOwnerId(G: GameState, card: CardState): string | null {
    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';
    if (card.kind === 'FREE_PEOPLE') return fpId;
    if (card.kind === 'SHADOW') return shadowId;
    return null;
}

function currentSiteAsCard(G: GameState): CardState | null {
    const site = G.path?.[getCurrentSiteIndex(G)];
    return site ? (site as CardState) : null;
}

/** Qui peut activer une réponse de site (Heights… → FP). */
function siteResponsePlayerId(
    G: GameState,
    ability: Ability
): string {
    const fpId = G.fpPlayerId || '0';
    if (ability.responsePlayer === 'SHADOW') {
        return fpId === '0' ? '1' : '0';
    }
    return fpId;
}

function forEachResponseSource(
    G: GameState,
    visit: (card: CardState) => void
): void {
    forEachInPlayCard(G, visit);
    const site = currentSiteAsCard(G);
    if (site) visit(site);
}

function isInSkirmish(G: GameState): boolean {
    return Boolean(G.activeSkirmishId);
}

function abilityWearsTheOneRing(ability: Ability): boolean {
    return (ability.effects || []).some((effect) => effect.type === 'WEAR_RING');
}

function pendingWoundIsRingBearer(G: GameState): boolean {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_WOUND') return false;
    const card = findTargetCard(G, event.targetId) as CardState | null;
    return Boolean(card && isRingBearerCard(card));
}

function responseWoundNotice(G: GameState): {
    key: StatusKey;
    params?: StatusParams;
} {
    if (G.wearingTheOneRing && pendingWoundIsRingBearer(G)) {
        return { key: 'RESPONSE_WINDOW_RING_WORN' };
    }
    return { key: 'RESPONSE_WINDOW_ABOUT_TO_WOUND_GENERIC' };
}

function shouldReplaceWoundWithBurdens(
    G: GameState,
    card: CardState
): boolean {
    const wearing = G.wearingTheOneRing;
    if (!wearing || card.isDead || !isRingBearerCard(card)) return false;
    if (wearing.onlyInSkirmish && !isInSkirmish(G)) return false;
    return true;
}

function addFpBurdens(G: GameState, count: number): void {
    const fpId = G.fpPlayerId || '0';
    const player = G.players[fpId];
    if (!player || count <= 0) return;
    player.burdens = (player.burdens || 0) + count;
}

function applyWoundOrRingReplacement(
    G: GameState,
    card: CardState,
    count: number
): void {
    if (shouldReplaceWoundWithBurdens(G, card)) {
        const each = G.wearingTheOneRing!.replaceWoundWithBurdens;
        const total = each * count;
        addFpBurdens(G, total);
        const name =
            card.i18n?.fr?.title || card.title || 'Le Porteur de l’Anneau';
        setStatus(G, 'RING_PUT_ON_BURDENS', { name, count: total });
        return;
    }
    applyWoundAndCheckDeath(G, card, count);
}

function responseEventIsActive(event: PendingEvent | undefined): boolean {
    if (!event) return false;
    if (event.type === 'ABOUT_TO_WOUND') return event.remaining > 0;
    if (event.type === 'TAKES_WOUND') return Boolean(event.targetId);
    if (event.type === 'WINS_SKIRMISH') return event.winnerIds.length > 0;
    if (event.type === 'LOSES_SKIRMISH') return event.loserIds.length > 0;
    if (event.type === 'CHARACTER_DIES') return Boolean(event.deadCardId);
    if (event.type === 'ABOUT_TO_CANCEL_SKIRMISH') {
        return Boolean(event.skirmishId);
    }
    if (event.type === 'ABOUT_TO_EXHAUST') {
        return Boolean(event.targetId);
    }
    if (event.type === 'ABOUT_TO_ADD_THREATS') {
        return (event.count || 0) > 0;
    }
    if (event.type === 'ABOUT_TO_FORCE_ASSIGN') {
        return Boolean(event.minionId && event.companionId);
    }
    if (event.type === 'ABOUT_TO_ADD_BURDEN') {
        return (event.count || 0) > 0;
    }
    if (event.type === 'ABOUT_TO_DISCARD') {
        return Boolean(event.targetId);
    }
    if (event.type === 'HEAL') {
        return Boolean(event.targetId);
    }
    if (event.type === 'EXERTS') {
        return Boolean(event.targetId);
    }
    if (event.type === 'FELLOWSHIP_MOVES') return true;
    if (event.type === 'PUTS_ON_THE_ONE_RING') return true;
    if (event.type === 'ABOUT_TO_USE_ABILITY') {
        return Boolean(event.sourceInstanceId && event.abilityId);
    }
    return false;
}

function shadowPlayerId(G: GameState): string {
    const fpId = G.fpPlayerId || '0';
    return fpId === '0' ? '1' : '0';
}

function shadowCanPreventCancel(G: GameState): boolean {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_CANCEL_SKIRMISH') return false;
    return (G.twilightPool || 0) >= event.removeTwilight;
}

function fpCanPreventExhaust(G: GameState): boolean {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_EXHAUST') return false;
    return event.addBurdens > 0;
}

function fpCanPreventDiscard(G: GameState): boolean {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_DISCARD') return false;
    return (
        (typeof event.addTwilight === 'number' && event.addTwilight > 0) ||
        (typeof event.addBurdens === 'number' && event.addBurdens > 0)
    );
}

function listUnboundCompanions(G: GameState): CardState[] {
    const fpId = G.fpPlayerId || '0';
    return (G.players[fpId]?.fellowshipArea || []).filter((card) => {
        if (!card || card.isDead || card.type !== 'COMPANION') return false;
        return cardMatchesTarget(card, [['UNBOUND', 'COMPANION']]);
    });
}

function fpCanPreventForceAssign(G: GameState): boolean {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_FORCE_ASSIGN') return false;
    if (event.preventDiscardUnbound) {
        return listUnboundCompanions(G).length > 0;
    }
    const companion = findTargetCard(G, event.companionId) as CardState | null;
    return Boolean(companion && getEffectiveVitality(companion, G) > 1);
}

function findLivingRingBearer(G: GameState): CardState | null {
    let found: CardState | null = null;
    forEachInPlayCard(G, (card) => {
        if (found) return;
        if (isRingBearerCard(card) && !card.isDead) found = card;
    });
    return found;
}

function fpCanPreventAddThreats(G: GameState): boolean {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_ADD_THREATS') return false;
    const rb = findLivingRingBearer(G);
    return Boolean(rb && canCardTakeWound(G, rb));
}

function aboutToWoundNotice(G: GameState): {
    key: StatusKey;
    params?: StatusParams;
} {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_WOUND') {
        return { key: 'RESPONSE_WINDOW_ABOUT_TO_WOUND_GENERIC' };
    }
    const target = findTargetCard(G, event.targetId) as CardState | null;
    const name =
        target?.i18n?.fr?.title ||
        target?.title ||
        (target as { name?: string } | null)?.name ||
        'Un personnage';
    return {
        key: 'RESPONSE_WINDOW_ABOUT_TO_WOUND',
        params: { name, count: event.remaining || 1 },
    };
}

function responseWindowNotice(G: GameState): {
    key: StatusKey;
    params?: StatusParams;
} {
    if (G.pendingEvent?.type === 'WINS_SKIRMISH') {
        return { key: 'RESPONSE_WINDOW_WINS' };
    }
    if (G.pendingEvent?.type === 'LOSES_SKIRMISH') {
        return { key: 'RESPONSE_WINDOW_LOSES' };
    }
    if (G.pendingEvent?.type === 'ABOUT_TO_WOUND') {
        return aboutToWoundNotice(G);
    }
    if (G.pendingEvent?.type === 'TAKES_WOUND') {
        return { key: 'RESPONSE_WINDOW_TOOK_WOUND' };
    }
    if (G.pendingEvent?.type === 'CHARACTER_DIES') {
        return { key: 'RESPONSE_WINDOW_DIED' };
    }
    if (G.pendingEvent?.type === 'ABOUT_TO_CANCEL_SKIRMISH') {
        return {
            key: 'RESPONSE_WINDOW_CANCEL_SKIRMISH',
            params: { count: G.pendingEvent.removeTwilight },
        };
    }
    if (G.pendingEvent?.type === 'ABOUT_TO_EXHAUST') {
        return {
            key: 'RESPONSE_WINDOW_EXHAUST',
            params: { count: G.pendingEvent.addBurdens },
        };
    }
    if (G.pendingEvent?.type === 'ABOUT_TO_FORCE_ASSIGN') {
        if (G.pendingEvent.preventDiscardUnbound) {
            return { key: 'RESPONSE_WINDOW_FORCE_ASSIGN_UNBOUND' };
        }
        return { key: 'RESPONSE_WINDOW_FORCE_ASSIGN_EXERT' };
    }
    if (G.pendingEvent?.type === 'ABOUT_TO_ADD_THREATS') {
        return {
            key: 'RESPONSE_WINDOW_ADD_THREATS',
            params: { count: G.pendingEvent.count },
        };
    }
    if (G.pendingEvent?.type === 'ABOUT_TO_ADD_BURDEN') {
        return {
            key: 'RESPONSE_WINDOW_ADD_BURDEN',
            params: { count: G.pendingEvent.count },
        };
    }
    if (G.pendingEvent?.type === 'ABOUT_TO_DISCARD') {
        const twilight = G.pendingEvent.addTwilight;
        if (typeof twilight === 'number' && twilight > 0) {
            return {
                key: 'RESPONSE_WINDOW_DISCARD_TWILIGHT',
                params: { count: twilight },
            };
        }
        const burdens = G.pendingEvent.addBurdens;
        if (typeof burdens === 'number' && burdens > 0) {
            return {
                key: 'RESPONSE_WINDOW_DISCARD_BURDENS',
                params: { count: burdens },
            };
        }
        return { key: 'RESPONSE_WINDOW_DISCARD' };
    }
    if (G.pendingEvent?.type === 'HEAL') {
        return { key: 'RESPONSE_WINDOW_HEALED' };
    }
    if (G.pendingEvent?.type === 'EXERTS') {
        return { key: 'RESPONSE_WINDOW_EXERTED' };
    }
    if (G.pendingEvent?.type === 'FELLOWSHIP_MOVES') {
        return { key: 'RESPONSE_WINDOW_MOVED' };
    }
    if (G.pendingEvent?.type === 'PUTS_ON_THE_ONE_RING') {
        return { key: 'RESPONSE_WINDOW_PUT_ON_RING' };
    }
    if (G.pendingEvent?.type === 'ABOUT_TO_USE_ABILITY') {
        return { key: 'RESPONSE_ABOUT_TO_USE_ABILITY' };
    }
    return responseWoundNotice(G);
}

/** Consigne toaster de la fenêtre (clé + repli FR) — sans écraser le bandeau. */
function buildResponseWindowPrompt(G: GameState): {
    message: string;
    notice: { key: StatusKey; params?: StatusParams };
} {
    const notice = responseWindowNotice(G);
    const message = formatStatusNotice(
        'fr',
        notice.key,
        notice.params || {}
    );
    return { message, notice };
}

function inPlayResponseIsLegal(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    if (!isResponseAbility(ability)) return false;
    const event = G.pendingEvent;
    if (!responseEventIsActive(event)) {
        return false;
    }
    if (isResponseAlreadyUsed(G, source, ability)) return false;
    if (abilityWearsTheOneRing(ability) && G.wearingTheOneRing) return false;
    if (!abilityMatchesTrigger(ability, event, source, G)) return false;
    if (!abilityMeetsPlayRestrictions(G, source, ability)) return false;
    if (!canPayAbilityCost(G, source, ability.cost)) return false;
    return abilityHasLegalEffectTarget(G, source, ability);
}

function twilightPayableForEvent(
    G: GameState,
    card: CardState,
    playerID: string
): boolean {
    const fpId = G.fpPlayerId || '0';
    if (playerID === fpId || card.kind !== 'SHADOW') return true;
    const cost = getEffectiveTwilightCost(
        card,
        getCurrentSiteIndex(G),
        getWhileTwilightCostModifier(G, card),
        getWhileRoamingPenaltyModifier(G, card)
    );
    return (G.twilightPool || 0) >= cost;
}

function handResponseIsLegal(
    G: GameState,
    card: CardState,
    playerID: string
): boolean {
    if (card.type !== 'EVENT' || card.kind === 'NONE') return false;
    const event = G.pendingEvent;
    if (!responseEventIsActive(event)) {
        return false;
    }
    const owner = cardOwnerId(G, card);
    if (owner !== playerID) return false;
    const ability = (card.abilities || []).find(isResponseAbility);
    if (!ability) return false;
    if (isResponseAlreadyUsed(G, card, ability)) return false;
    if (!abilityMatchesTrigger(ability, event, card, G)) return false;
    if (!twilightPayableForEvent(G, card, playerID)) return false;
    if (!canPayAbilityCost(G, card, ability.cost)) return false;
    return abilityHasLegalEffectTarget(G, card, ability);
}

export function playerHasEligibleResponse(
    G: GameState,
    playerID: string
): boolean {
    if (!G.pendingEvent) return false;

    if (G.pendingEvent.type === 'ABOUT_TO_CANCEL_SKIRMISH') {
        return (
            playerID === shadowPlayerId(G) && shadowCanPreventCancel(G)
        );
    }

    if (G.pendingEvent.type === 'ABOUT_TO_EXHAUST') {
        return (
            playerID === (G.fpPlayerId || '0') && fpCanPreventExhaust(G)
        );
    }

    if (G.pendingEvent.type === 'ABOUT_TO_FORCE_ASSIGN') {
        return (
            playerID === (G.fpPlayerId || '0') && fpCanPreventForceAssign(G)
        );
    }

    if (G.pendingEvent.type === 'ABOUT_TO_ADD_THREATS') {
        return (
            playerID === (G.fpPlayerId || '0') && fpCanPreventAddThreats(G)
        );
    }

    if (
        G.pendingEvent.type === 'ABOUT_TO_DISCARD' &&
        fpCanPreventDiscard(G)
    ) {
        return playerID === (G.fpPlayerId || '0');
    }

    const player = G.players[playerID];
    if (player?.hand?.some((card) => card && handResponseIsLegal(G, card, playerID))) {
        return true;
    }

    let found = false;
    forEachInPlayCard(G, (card) => {
        if (found) return;
        if (cardOwnerId(G, card) !== playerID) return;
        const legal = (card.abilities || []).some((ability) =>
            inPlayResponseIsLegal(G, card, ability)
        );
        if (legal) {
            found = true;
            return;
        }
        // Projection site → perso uniquement si coût exert (Watch-tower…).
        const projected = collectProjectedAbilities(G, card).some(
            ({ source, ability }) =>
                inPlayResponseIsLegal(G, source, ability) &&
                siteResponsePlayerId(G, ability) === String(playerID)
        );
        if (projected) found = true;
    });
    const site = currentSiteAsCard(G);
    if (!found && site) {
        found = (site.abilities || []).some(
            (ability) =>
                inPlayResponseIsLegal(G, site, ability) &&
                siteResponsePlayerId(G, ability) === String(playerID)
        );
    }
    return found;
}

/**
 * Première réponse optionnelle « toaster Activer » légale — **sites seulement**
 * (Starkhorn, Heights…). Cartes en jeu : bulle + toaster générique.
 * Voir `.cursor/rules/support-area-ability-host.mdc`.
 */
export function findOptionalToasterResponseAbility(
    G: GameState,
    playerID: string
): { source: CardState; ability: Ability } | null {
    if (!G.pendingEvent) return null;
    const pid = String(playerID);

    const site = currentSiteAsCard(G);
    if (!site) return null;

    for (const ability of site.abilities || []) {
        if (!abilityUsesResponseToaster(ability, site)) continue;
        if (siteResponsePlayerId(G, ability) !== pid) continue;
        if (!inPlayResponseIsLegal(G, site, ability)) continue;
        if (abilityNeedsCostDesignation(G, site, ability, pid)) continue;
        return { source: site, ability };
    }
    return null;
}

/** Alias site-only (tests Starkhorn…). */
export function findOptionalSiteResponseAbility(
    G: GameState,
    playerID: string
): { site: CardState; ability: Ability } | null {
    const found = findOptionalToasterResponseAbility(G, playerID);
    if (!found) return null;
    const site = currentSiteAsCard(G);
    if (
        !site ||
        (found.source.instanceId || found.source.id) !==
            (site.instanceId || site.id)
    ) {
        return null;
    }
    return { site: found.source, ability: found.ability };
}

function hasAnyEligibleResponse(G: GameState): boolean {
    return Object.keys(G.players || {}).some((id) =>
        playerHasEligibleResponse(G, id)
    );
}

function openResponseWindow(G: GameState): void {
    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';
    const activePlayerId = playerHasEligibleResponse(G, fpId)
        ? fpId
        : shadowId;

    const priorUsed = G.responseWindow?.usedResponseKeys || [];
    const prompt = buildResponseWindowPrompt(G);
    G.responseWindow = {
        isOpen: true,
        activePlayerId,
        title: 'RÉPONSE',
        message: prompt.message,
        notice: prompt.notice,
        canPass: true,
        passesCount: 0,
        usedResponseKeys: priorUsed,
    };
    setStatus(G, prompt.notice.key, prompt.notice.params || {});
    clearActionableFlags(G);
}

export function closeResponseWindow(G: GameState): void {
    G.responseWindow = undefined;
    clearActionableFlags(G);
}

/**
 * Met de côté l’événement de réponse courant pour traiter des blessures
 * engendrées par une réponse (sinon la file reste bloquée jusqu’à la fin
 * de toutes les réponses WINS — double blessure Liar, etc.).
 */
function suspendResponseForNestedWounds(G: GameState): void {
    const event = G.pendingEvent;
    if (!event || event.type === 'ABOUT_TO_WOUND') return;
    G.suspendedResponse = {
        event,
        usedResponseKeys: [...(G.responseWindow?.usedResponseKeys || [])],
        activePlayerId:
            G.responseWindow?.activePlayerId || String(G.fpPlayerId || '0'),
    };
    G.pendingEvent = undefined;
}

function resumeSuspendedResponse(G: GameState): 'APPLIED' | 'WAITING' {
    const sus = G.suspendedResponse;
    if (!sus) return 'APPLIED';
    G.suspendedResponse = undefined;
    G.pendingEvent = sus.event;
    G.responseWindow = {
        isOpen: false,
        activePlayerId: sus.activePlayerId,
        title: '',
        message: '',
        canPass: true,
        passesCount: 0,
        usedResponseKeys: sus.usedResponseKeys,
    };
    if (!hasAnyEligibleResponse(G)) {
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        return 'APPLIED';
    }
    openResponseWindow(G);
    return 'WAITING';
}

function processWoundQueue(G: GameState): 'APPLIED' | 'WAITING' {
    while (G.woundQueue && G.woundQueue.length > 0) {
        const next = G.woundQueue.shift()!;
        const card = findTargetCard(G, next.targetId) as CardState | null;
        if (!card || card.isDead || next.count <= 0) continue;

        G.pendingEvent = {
            type: 'ABOUT_TO_WOUND',
            targetId: next.targetId,
            remaining: next.count,
        };

        if (!hasAnyEligibleResponse(G)) {
            applyWoundOrRingReplacement(G, card, next.count);
            G.pendingEvent = undefined;
            continue;
        }

        openResponseWindow(G);
        return 'WAITING';
    }

    G.woundQueue = undefined;
    G.pendingEvent = undefined;
    closeResponseWindow(G);
    if (tryOpenTakesWound(G) === 'WAITING') return 'WAITING';
    if (tryOpenCharacterDies(G) === 'WAITING') return 'WAITING';
    if (resumeSuspendedResponse(G) === 'WAITING') return 'WAITING';
    if (tryOpenWinsSkirmish(G) === 'WAITING') return 'WAITING';
    if (tryOpenLosesSkirmish(G) === 'WAITING') return 'WAITING';
    if (tryOpenPutsOnTheOneRing(G) === 'WAITING') return 'WAITING';
    tryResumeArcheryAfterResponses(G);
    flushPendingActionYield(G);
    return 'APPLIED';
}

export function tryOpenTakesWound(G: GameState): 'APPLIED' | 'WAITING' {
    if (G.responseWindow?.isOpen || G.pendingEvent) {
        return G.responseWindow?.isOpen ? 'WAITING' : 'APPLIED';
    }

    while (G.takesWoundQueue && G.takesWoundQueue.length > 0) {
        const next = G.takesWoundQueue.shift()!;
        G.pendingEvent = {
            type: 'TAKES_WOUND',
            targetId: next.targetId,
            ...(next.skirmishId ? { skirmishId: next.skirmishId } : {}),
        };

        if (!hasAnyEligibleResponse(G)) {
            G.pendingEvent = undefined;
            continue;
        }

        openResponseWindow(G);
        return 'WAITING';
    }

    G.takesWoundQueue = undefined;
    return 'APPLIED';
}

export function continueAfterCurrentWound(
    G: GameState
): 'APPLIED' | 'WAITING' {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_WOUND' || event.remaining <= 0) {
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        return processWoundQueue(G);
    }

    const card = findTargetCard(G, event.targetId) as CardState | null;
    if (!card || card.isDead) {
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        return processWoundQueue(G);
    }

    if (hasAnyEligibleResponse(G)) {
        openResponseWindow(G);
        return 'WAITING';
    }

    applyWoundOrRingReplacement(G, card, event.remaining);
    G.pendingEvent = undefined;
    closeResponseWindow(G);
    return processWoundQueue(G);
}

function applyOnePendingWound(G: GameState): void {
    const event = G.pendingEvent;
    if (!event || event.type !== 'ABOUT_TO_WOUND' || event.remaining <= 0) {
        return;
    }
    const card = findTargetCard(G, event.targetId) as CardState | null;
    if (card && !card.isDead) {
        applyWoundOrRingReplacement(G, card, 1);
    }
    event.remaining -= 1;
}

export function requestWounds(
    G: GameState,
    card: CardState,
    count = 1
): 'APPLIED' | 'WAITING' {
    if (!card || count <= 0) return 'APPLIED';

    // Cible invalide (Uplands, etc.) : ne pas enfiler — l’appelant doit déjà
    // avoir refusé l’action (canCardTakeWound / candidats de désignation).
    if (!canCardTakeWound(G, card)) {
        return 'APPLIED';
    }

    const item = { targetId: card.instanceId || card.id, count };
    if (!G.woundQueue) G.woundQueue = [];

    const busy = Boolean(G.pendingEvent || G.responseWindow?.isOpen);
    G.woundQueue.push(item);
    if (busy) return 'WAITING';
    return processWoundQueue(G);
}

/**
 * Réponses obligatoires sans choix (Boromir : défausse auto des séides…).
 * Pas de bulle / toaster — on applique puis on laisse les réponses optionnelles.
 */
function autoResolveMandatoryResponses(G: GameState): void {
    const event = G.pendingEvent;
    if (!event) return;

    forEachResponseSource(G, (card) => {
        for (const ability of card.abilities || []) {
            if (ability.optional) continue;
            if (!inPlayResponseIsLegal(G, card, ability)) continue;
            if (abilityNeedsCostDesignation(G, card, ability)) continue;
            if (abilityNeedsHandDiscard(ability)) continue;
            let effectTargetId: string | undefined;
            if (abilityNeedsEffectDesignation(G, card, ability)) {
                // Une seule cible légale → on la prend sans toaster.
                const cands = getEffectDesignationCandidates(G, card, ability);
                if (cands.length !== 1) continue;
                effectTargetId =
                    cands[0]!.instanceId || cands[0]!.id || undefined;
                if (!effectTargetId) continue;
            }
            if (!payAbilityCost(G, card, ability.cost)) continue;
            if (
                !applyAbilityEffect(
                    G,
                    card,
                    ability,
                    effectTargetId
                )
            ) {
                continue;
            }
            markResponseUsed(G, card, ability);
            const title =
                card.i18n?.fr?.title ||
                card.title ||
                (card as { name?: string }).name ||
                card.id;
            setStatus(G, 'RESPONSE_AUTO_EFFECT', { title });
        }
    });
}

export function tryOpenWinsSkirmish(G: GameState): 'APPLIED' | 'WAITING' {
    if (G.responseWindow?.isOpen || G.pendingEvent) {
        return G.responseWindow?.isOpen ? 'WAITING' : 'APPLIED';
    }
    const pending = G.pendingWinsSkirmish;
    if (!pending || pending.winnerIds.length === 0) return 'APPLIED';

    // « Each time X wins » : un vainqueur à la fois (deux séides
    // dans le même combat = deux déclenchements).
    const [currentWinnerId, ...remainingWinnerIds] = pending.winnerIds;
    if (!currentWinnerId) {
        G.pendingWinsSkirmish = undefined;
        return 'APPLIED';
    }
    G.pendingWinsSkirmish =
        remainingWinnerIds.length > 0
            ? { ...pending, winnerIds: remainingWinnerIds }
            : undefined;
    // Hope is Kindled… : toaster en file derrière la fenêtre de réponses.
    offerWinFollowUps(G, pending.winnerIds, pending.skirmishId);
    G.pendingEvent = {
        type: 'WINS_SKIRMISH',
        winnerIds: [currentWinnerId],
        skirmishId: pending.skirmishId,
        ...(pending.byOverwhelm ? { byOverwhelm: true } : {}),
    };

    autoResolveMandatoryResponses(G);

    if (!hasAnyEligibleResponse(G)) {
        G.pendingEvent = undefined;
        // Stub markResponseUsed, ou fenêtre orpheline (Drawn + fardeau…).
        G.responseWindow = undefined;
        // KILL pendant la victoire (Mûmak…) → réponses « meurt » puis anim.
        if (tryOpenCharacterDies(G) === 'WAITING') return 'WAITING';
        if (G.pendingWinsSkirmish?.winnerIds.length) {
            return tryOpenWinsSkirmish(G);
        }
        return 'APPLIED';
    }

    openResponseWindow(G);
    return 'WAITING';
}

export function tryOpenLosesSkirmish(G: GameState): 'APPLIED' | 'WAITING' {
    if (G.responseWindow?.isOpen || G.pendingEvent) {
        return G.responseWindow?.isOpen ? 'WAITING' : 'APPLIED';
    }
    const pending = G.pendingLosesSkirmish;
    if (!pending || pending.loserIds.length === 0) return 'APPLIED';

    G.pendingLosesSkirmish = undefined;
    G.pendingEvent = {
        type: 'LOSES_SKIRMISH',
        loserIds: pending.loserIds,
        skirmishId: pending.skirmishId,
    };

    // Contrainte obligatoire (Worry…) : choix FP immédiat.
    const forcedBucket: { source: CardState; ability: Ability }[] = [];
    forEachInPlayCard(G, (card) => {
        if (forcedBucket.length > 0) return;
        for (const ability of card.abilities || []) {
            if (ability.optional) continue;
            if (!ability.effects?.some((e) => e.type === 'CHOOSE_ONE')) continue;
            if (!abilityMatchesTrigger(ability, G.pendingEvent, card, G)) {
                continue;
            }
            forcedBucket.push({ source: card, ability });
            break;
        }
    });
    const forced = forcedBucket[0];
    if (forced) {
        const fpId = G.fpPlayerId || '0';
        const choose = (forced.ability.effects || []).find(
            (e) => e.type === 'CHOOSE_ONE'
        );
        G.pendingForcedChoice = {
            playerId: fpId,
            sourceInstanceId:
                forced.source.instanceId || forced.source.id,
            abilityId: forced.ability.id,
            skirmishId: pending.skirmishId,
            ...(choose && choose.type === 'CHOOSE_ONE'
                ? {
                      options: choose.options.map((o) => ({
                          label: o.label,
                          effects: o.effects,
                      })),
                  }
                : {}),
        };
        setStatus(G, 'CONSTRAINT_EXERT_OR_BURDEN');
        return 'WAITING';
    }

    if (!hasAnyEligibleResponse(G)) {
        G.pendingEvent = undefined;
        return 'APPLIED';
    }

    openResponseWindow(G);
    return 'WAITING';
}

/**
 * Each time the fellowship moves… — effets forcés d’abord (Aragorn Strider…),
 * puis fenêtre si une réponse optionnelle reste éligible.
 */
export function tryOpenFellowshipMoves(G: GameState): 'APPLIED' | 'WAITING' {
    if (G.responseWindow?.isOpen || G.pendingEvent) {
        return G.responseWindow?.isOpen ? 'WAITING' : 'APPLIED';
    }

    G.pendingEvent = { type: 'FELLOWSHIP_MOVES' };

    autoResolveMandatoryResponses(G);

    if (!hasAnyEligibleResponse(G)) {
        G.pendingEvent = undefined;
        G.responseWindow = undefined;
        return 'APPLIED';
    }

    openResponseWindow(G);
    return 'WAITING';
}

/**
 * Après que le Porteur a mis l’Anneau Unique (Uruk Spy…).
 * Appelé dès que l’événement / la fenêtre courante est clos.
 */
export function tryOpenPutsOnTheOneRing(
    G: GameState
): 'APPLIED' | 'WAITING' {
    if (!G.pendingPutsOnTheOneRing) return 'APPLIED';
    if (G.responseWindow?.isOpen || G.pendingEvent) {
        return G.responseWindow?.isOpen ? 'WAITING' : 'APPLIED';
    }

    G.pendingPutsOnTheOneRing = false;
    G.pendingEvent = { type: 'PUTS_ON_THE_ONE_RING' };

    if (!hasAnyEligibleResponse(G)) {
        G.pendingEvent = undefined;
        return 'APPLIED';
    }

    openResponseWindow(G);
    return 'WAITING';
}

export function notifyCharacterDied(G: GameState, card: CardState): void {
    const id = card.instanceId || card.id;
    if (!id) return;
    if (!G.pendingDeathQueue) G.pendingDeathQueue = [];
    if (!G.pendingDeathQueue.includes(id)) {
        G.pendingDeathQueue.push(id);
    }
}

export function tryOpenCharacterDies(G: GameState): 'APPLIED' | 'WAITING' {
    if (G.responseWindow?.isOpen || G.pendingEvent) {
        return G.responseWindow?.isOpen ? 'WAITING' : 'APPLIED';
    }

    while (G.pendingDeathQueue && G.pendingDeathQueue.length > 0) {
        const deadCardId = G.pendingDeathQueue.shift()!;
        const dead = findTargetCard(G, deadCardId) as CardState | null;
        if (!dead || !dead.isDead) continue;

        const skirmish = (G.skirmishes || []).find(
            (s) =>
                s.companionId === deadCardId ||
                (s.minionIds || []).includes(deadCardId) ||
                s.minionId === deadCardId
        );
        G.pendingEvent = {
            type: 'CHARACTER_DIES',
            deadCardId,
            ...(skirmish?.id ? { skirmishId: skirmish.id } : {}),
        };

        autoResolveMandatoryResponses(G);

        if (!hasAnyEligibleResponse(G)) {
            G.pendingEvent = undefined;
            // Stub markResponseUsed, ou fenêtre orpheline (Drawn + fardeau…).
            G.responseWindow = undefined;
            continue;
        }

        openResponseWindow(G);
        return 'WAITING';
    }

    G.pendingDeathQueue = undefined;
    if (G.responseWindow && !G.responseWindow.isOpen) {
        G.responseWindow = undefined;
    }
    return 'APPLIED';
}

function concludeOpenResponse(G: GameState): 'APPLIED' | 'WAITING' {
    if (G.pendingEvent?.type === 'ABOUT_TO_WOUND') {
        applyOnePendingWound(G);
        return continueAfterCurrentWound(G);
    }

    if (G.pendingEvent?.type === 'TAKES_WOUND') {
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        if (tryOpenTakesWound(G) === 'WAITING') return 'WAITING';
        if (tryOpenCharacterDies(G) === 'WAITING') return 'WAITING';
        if (resumeSuspendedResponse(G) === 'WAITING') return 'WAITING';
        if (tryOpenWinsSkirmish(G) === 'WAITING') return 'WAITING';
        if (tryOpenLosesSkirmish(G) === 'WAITING') return 'WAITING';
        if (tryOpenPutsOnTheOneRing(G) === 'WAITING') return 'WAITING';
        return processWoundQueue(G);
    }

    if (G.pendingEvent?.type === 'CHARACTER_DIES') {
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        if (tryOpenTakesWound(G) === 'WAITING') return 'WAITING';
        if (tryOpenCharacterDies(G) === 'WAITING') return 'WAITING';
        if (resumeSuspendedResponse(G) === 'WAITING') return 'WAITING';
        if (tryOpenWinsSkirmish(G) === 'WAITING') return 'WAITING';
        if (tryOpenLosesSkirmish(G) === 'WAITING') return 'WAITING';
        if (tryOpenPutsOnTheOneRing(G) === 'WAITING') return 'WAITING';
        return processWoundQueue(G);
    }

    if (G.pendingEvent?.type === 'ABOUT_TO_CANCEL_SKIRMISH') {
        const skirmishId = G.pendingEvent.skirmishId;
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        cancelSkirmish(G, skirmishId);
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'ABOUT_TO_EXHAUST') {
        const targetId = G.pendingEvent.targetId;
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        const card = findTargetCard(G, targetId) as CardState | null;
        if (card) applyExhaust(G, card);
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'ABOUT_TO_FORCE_ASSIGN') {
        const { minionId, companionId } = G.pendingEvent;
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        applyForceAssign(G, minionId, companionId);
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'ABOUT_TO_ADD_THREATS') {
        const count = G.pendingEvent.count;
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        addThreats(G, count);
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'ABOUT_TO_ADD_BURDEN') {
        const count = G.pendingEvent.count;
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        if (count > 0) addFpBurdens(G, count);
        if (resumeSuspendedResponse(G) === 'WAITING') return 'WAITING';
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'ABOUT_TO_DISCARD') {
        const targetId = G.pendingEvent.targetId;
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        const card = findTargetCard(G, targetId) as CardState | null;
        if (card) discardCardFromPlay(G, card);
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'HEAL') {
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        if (tryOpenHealResponse(G) === 'WAITING') return 'WAITING';
        if (tryOpenExertResponse(G) === 'WAITING') return 'WAITING';
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'EXERTS') {
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        if (tryOpenExertResponse(G) === 'WAITING') return 'WAITING';
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'ABOUT_TO_USE_ABILITY') {
        const pending = G.pendingEvent;
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        const source = findTargetCard(
            G,
            pending.sourceInstanceId
        ) as CardState | null;
        const ability = source?.abilities?.find(
            (ab) => ab.id === pending.abilityId
        );
        if (source && ability) {
            applyAbilityEffect(
                G,
                source,
                ability,
                pending.effectTargetId,
                pending.discardedHandIds,
                pending.costChosenTargetId,
                pending.actingPlayerId
            );
            if (ability.omitFromArcheryTotal) {
                source.omitFromArcheryTotal = true;
            }
            appendAbilityUsedJournal(
                G,
                source,
                ability,
                pending.effectTargetId
            );
        }
        if (tryOpenPutsOnTheOneRing(G) === 'WAITING') return 'WAITING';
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (G.pendingEvent?.type === 'PUTS_ON_THE_ONE_RING') {
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    G.pendingEvent = undefined;
    closeResponseWindow(G);
    if (tryOpenTakesWound(G) === 'WAITING') return 'WAITING';
    if (tryOpenCharacterDies(G) === 'WAITING') return 'WAITING';
    if (tryOpenPutsOnTheOneRing(G) === 'WAITING') return 'WAITING';
    return processWoundQueue(G);
}

export function passResponseWindow(
    G: GameState,
    playerID: string
): 'APPLIED' | 'WAITING' | 'INVALID' {
    if (!G.responseWindow?.isOpen) return 'INVALID';
    if (String(G.responseWindow.activePlayerId) !== String(playerID)) {
        return 'INVALID';
    }

    const other = otherPlayerId(String(playerID));
    if (!playerHasEligibleResponse(G, other)) {
        return concludeOpenResponse(G);
    }

    const currentPasses = (G.responseWindow.passesCount || 0) + 1;
    if (currentPasses >= 2) {
        return concludeOpenResponse(G);
    }

    const prompt = buildResponseWindowPrompt(G);
    G.responseWindow = {
        ...G.responseWindow,
        activePlayerId: other,
        passesCount: currentPasses,
        message: prompt.message,
        notice: prompt.notice,
    };
    setStatus(G, 'TURN_TO_RESPOND', {
        name: playerDisplayName(G, other),
    });
    clearActionableFlags(G);
    return 'WAITING';
}

export function yieldResponsePriorityAfterAction(
    G: GameState,
    playerID: string
): void {
    if (!G.responseWindow?.isOpen) return;
    const pid = String(playerID);
    if (String(G.responseWindow.activePlayerId) !== pid) return;

    // Blessures créées par la réponse qui vient d’être jouée (Liar…) :
    // les appliquer avant d’autres réponses au même événement.
    if (
        (G.woundQueue?.length || 0) > 0 &&
        G.pendingEvent &&
        G.pendingEvent.type !== 'ABOUT_TO_WOUND'
    ) {
        suspendResponseForNestedWounds(G);
        if (processWoundQueue(G) === 'WAITING') return;
        if (resumeSuspendedResponse(G) === 'WAITING') return;
        return;
    }

    const other = otherPlayerId(pid);
    const fpId = G.fpPlayerId || '0';

    if (playerHasEligibleResponse(G, other)) {
        const prompt = buildResponseWindowPrompt(G);
        G.responseWindow = {
            ...G.responseWindow,
            activePlayerId: other,
            passesCount: 0,
            message: prompt.message,
            notice: prompt.notice,
        };
        setStatus(G, 'TURN_TO_RESPOND', {
            name: playerDisplayName(G, other),
        });
        clearActionableFlags(G);
        return;
    }

    if (playerHasEligibleResponse(G, pid)) {
        const prompt = buildResponseWindowPrompt(G);
        G.responseWindow = {
            ...G.responseWindow,
            activePlayerId: pid,
            passesCount: 1,
            message: prompt.message,
            notice: prompt.notice,
        };
        setStatus(
            G,
            pid === fpId ? 'RESPONSE_CHAIN_OR_PASS' : 'RESPONSE_PLAY_OR_PASS'
        );
        clearActionableFlags(G);
        return;
    }

    resolvePendingResponse(G);
}

function resolvePendingResponse(G: GameState): void {
    concludeOpenResponse(G);
}

export function afterResponseResolved(
    G: GameState,
    playerID: string,
    ability: Ability,
    source?: CardState
): void {
    if (!G.responseWindow?.isOpen) return;
    if (source) {
        // Chaque blessure / fardeau = une occurrence distincte.
        const isPreventWound = (ability.effects || []).some(
            (effect) => effect.type === 'PREVENT_WOUND'
        );
        const woundsStillPending =
            G.pendingEvent?.type === 'ABOUT_TO_WOUND' &&
            G.pendingEvent.remaining > 0;
        const isPreventBurden = (ability.effects || []).some(
            (effect) => effect.type === 'PREVENT_BURDEN'
        );
        const burdensStillPending =
            G.pendingEvent?.type === 'ABOUT_TO_ADD_BURDEN' &&
            G.pendingEvent.count > 0;
        if (
            !(isPreventWound && woundsStillPending) &&
            !(isPreventBurden && burdensStillPending)
        ) {
            markResponseUsed(G, source, ability);
        }
    }
    // Annulation / empêchement : pending déjà vidé par l’effet → clôturer.
    const cancelledAbility = (ability.effects || []).some(
        (effect) =>
            effect.type === 'CANCEL_ABILITY_EFFECT' ||
            effect.type === 'PREVENT_DISCARD' ||
            effect.type === 'PREVENT_BURDEN'
    );
    if (cancelledAbility && !G.pendingEvent) {
        closeResponseWindow(G);
        const effects = ability.effects || [];
        setStatus(
            G,
            effects.some((e) => e.type === 'PREVENT_DISCARD')
                ? 'DISCARD_PREVENTED'
                : effects.some((e) => e.type === 'PREVENT_BURDEN')
                  ? 'BURDEN_PREVENTED'
                  : 'ABILITY_CANCELLED'
        );
        if (resumeSuspendedResponse(G) === 'WAITING') return;
        flushPendingActionYield(G);
        return;
    }
    // PREVENT_BURDEN partiel : encore des fardeaux → priorité au même joueur.
    if (
        (ability.effects || []).some((e) => e.type === 'PREVENT_BURDEN') &&
        G.pendingEvent?.type === 'ABOUT_TO_ADD_BURDEN' &&
        G.pendingEvent.count > 0
    ) {
        yieldResponsePriorityAfterAction(G, playerID);
        return;
    }
    yieldResponsePriorityAfterAction(G, playerID);
}

/** Applique une transition de phase différée après une fenêtre de réponse. */
export function flushPendingPhaseAfterResponse(
    G: GameState,
    events?: { setPhase?: (phase: string) => void }
): void {
    if (G.responseWindow?.isOpen || G.pendingEvent) return;
    const next = G.pendingPhaseAfterResponse;
    if (!next) return;
    G.pendingPhaseAfterResponse = undefined;
    events?.setPhase?.(next);
}

export function flushPendingActionYield(G: GameState): void {
    const playerID = G.pendingActionYieldPlayerId;
    G.pendingActionYieldPlayerId = undefined;
    if (!playerID) return;
    yieldPriorityAfterAction(G, playerID);
}

export function pauseActionYieldForResponses(
    G: GameState,
    playerID: string
): void {
    G.pendingActionYieldPlayerId = playerID;
}

/**
 * Annulation d’escarmouche : si l’Ombre peut payer le prevent, ouvre la
 * fenêtre ; sinon annule tout de suite.
 */
export function requestCancelSkirmish(
    G: GameState,
    skirmishId: string,
    shadowMayPrevent?: { removeTwilight: number }
): boolean {
    const exists = (G.skirmishes || []).some((s) => s.id === skirmishId);
    if (!exists) return false;

    const cost = shadowMayPrevent?.removeTwilight;
    if (typeof cost === 'number' && cost > 0 && (G.twilightPool || 0) >= cost) {
        G.pendingEvent = {
            type: 'ABOUT_TO_CANCEL_SKIRMISH',
            skirmishId,
            removeTwilight: cost,
        };
        openResponseWindow(G);
        setStatus(G, 'RESPONSE_PREVENT_CANCEL_SKIRMISH');
        return true;
    }

    return cancelSkirmish(G, skirmishId);
}

/**
 * Capacité spéciale sur le point de résoudre : ouvre une fenêtre s’il existe
 * une réponse ABOUT_TO_USE_ABILITY éligible. Sinon retourne false (appliquer
 * l’effet tout de suite).
 */
export function requestAboutToUseAbility(
    G: GameState,
    source: CardState,
    ability: Ability,
    actingPlayerId: string,
    effectTargetId?: string | string[],
    discardedHandIds?: string[],
    costChosenTargetId?: string | string[]
): boolean {
    const sourceId = source.instanceId || source.id;
    if (!sourceId || !ability.id) return false;
    // Événements / réponses : pas de re-fenêtre.
    if (source.type === 'EVENT') return false;
    if (abilityMatchesPhase(ability, 'RESPONSE')) return false;

    G.pendingEvent = {
        type: 'ABOUT_TO_USE_ABILITY',
        sourceInstanceId: sourceId,
        abilityId: ability.id,
        actingPlayerId,
        effectTargetId,
        discardedHandIds,
        costChosenTargetId,
    };
    if (!hasAnyEligibleResponse(G)) {
        G.pendingEvent = undefined;
        return false;
    }
    openResponseWindow(G);
    setStatus(G, 'RESPONSE_ABOUT_TO_USE_ABILITY');
    return true;
}

/**
 * Exhaust : si le FP peut empêcher (fardeaux), ouvre la fenêtre ;
 * sinon épuise tout de suite.
 */
export function requestExhaust(
    G: GameState,
    target: CardState,
    fpMayPrevent?: { addBurdens: number }
): boolean {
    if (!target || target.isDead) return false;
    if (getEffectiveVitality(target, G) <= 1) return false;

    const burdens = fpMayPrevent?.addBurdens;
    if (typeof burdens === 'number' && burdens > 0) {
        G.pendingEvent = {
            type: 'ABOUT_TO_EXHAUST',
            targetId: target.instanceId || target.id,
            addBurdens: burdens,
        };
        openResponseWindow(G);
        setStatus(G, 'RESPONSE_PREVENT_EXHAUST');
        return true;
    }

    return applyExhaust(G, target);
}

/**
 * Affectation forcée : si le FP peut empêcher, ouvre la fenêtre ;
 * sinon assigne tout de suite.
 */
export function requestForceAssign(
    G: GameState,
    minion: CardState,
    companion: CardState,
    fpMayPrevent?: { exert: true } | { discardUnboundCompanion: true }
): boolean {
    if (!minion || !companion || companion.isDead) return false;
    const minionId = minion.instanceId || minion.id;
    const companionId = companion.instanceId || companion.id;
    if (!minionId || !companionId) return false;

    if (
        fpMayPrevent &&
        'discardUnboundCompanion' in fpMayPrevent &&
        fpMayPrevent.discardUnboundCompanion &&
        listUnboundCompanions(G).length > 0
    ) {
        G.pendingEvent = {
            type: 'ABOUT_TO_FORCE_ASSIGN',
            minionId,
            companionId,
            preventDiscardUnbound: true,
        };
        openResponseWindow(G);
        setStatus(G, 'RESPONSE_PREVENT_ASSIGN_DISCARD_UNBOUND');
        return true;
    }

    if (
        fpMayPrevent &&
        'exert' in fpMayPrevent &&
        fpMayPrevent.exert &&
        getEffectiveVitality(companion, G) > 1
    ) {
        G.pendingEvent = {
            type: 'ABOUT_TO_FORCE_ASSIGN',
            minionId,
            companionId,
        };
        openResponseWindow(G);
        setStatus(G, 'RESPONSE_PREVENT_ASSIGN_EXERT');
        return true;
    }

    return applyForceAssign(G, minionId, companionId);
}

function applyForceAssign(
    G: GameState,
    minionId: string,
    companionId: string
): boolean {
    const fpId = G.fpPlayerId || '0';
    const companion = G.players[fpId]?.fellowshipArea?.find(
        (c) => c.instanceId === companionId || c.id === companionId
    );
    const minion = (G.battlefield || []).find(
        (c) => c.instanceId === minionId || c.id === minionId
    );
    if (!companion || !minion) return false;

    G.skirmishes.forEach((s) => {
        s.minionIds = s.minionIds.filter(
            (id) => id !== minionId && id !== (minion.instanceId || minion.id)
        );
    });
    const resolvedCompanionId = companion.instanceId || companion.id;
    const resolvedMinionId = minion.instanceId || minion.id;
    const existing = G.skirmishes.find(
        (s) =>
            s.companionId === companionId ||
            s.companionId === resolvedCompanionId
    );
    if (existing) {
        if (!existing.minionIds.includes(resolvedMinionId)) {
            existing.minionIds.push(resolvedMinionId);
        }
    } else {
        G.skirmishes.push({
            id: `skirmish_${resolvedCompanionId}`,
            companionId: resolvedCompanionId,
            minionIds: [resolvedMinionId],
        });
    }
    G.skirmishes = G.skirmishes.filter((s) => s.minionIds.length > 0);
    setStatus(G, 'ASSIGNED', {
        minion: minion.i18n?.fr?.title || minion.title || 'Séide',
        companion: companion.i18n?.fr?.title || companion.title || 'compagnon',
    });
    return true;
}

/**
 * Empêche l’effet pending (Escape : Ombre −crépuscule ;
 * Can You Protect Me : FP +fardeaux).
 */
export function preventPendingEffect(
    G: GameState,
    playerID: string
): 'APPLIED' | 'INVALID' {
    if (!G.responseWindow?.isOpen) return 'INVALID';
    if (String(G.responseWindow.activePlayerId) !== String(playerID)) {
        return 'INVALID';
    }

    const event = G.pendingEvent;
    if (!event) return 'INVALID';

    if (event.type === 'ABOUT_TO_CANCEL_SKIRMISH') {
        if (playerID !== shadowPlayerId(G)) return 'INVALID';

        const cost = event.removeTwilight;
        if ((G.twilightPool || 0) < cost) return 'INVALID';

        G.twilightPool = (G.twilightPool || 0) - cost;
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        setStatus(G, 'PREVENT_CANCEL_PAID', { count: cost });
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (event.type === 'ABOUT_TO_EXHAUST') {
        if (playerID !== (G.fpPlayerId || '0')) return 'INVALID';

        const n = event.addBurdens;
        if (n <= 0) return 'INVALID';

        addFpBurdens(G, n);
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        setStatus(G, 'PREVENT_EXHAUST_PAID', { count: n });
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (event.type === 'ABOUT_TO_FORCE_ASSIGN') {
        if (playerID !== (G.fpPlayerId || '0')) return 'INVALID';
        if (event.preventDiscardUnbound) {
            const unbound = listUnboundCompanions(G);
            if (unbound.length === 0) return 'INVALID';
            if (unbound.length === 1) {
                const victim = unbound[0]!;
                discardCardFromPlay(G, victim);
                G.pendingEvent = undefined;
                closeResponseWindow(G);
                setStatus(G, 'FORCE_ASSIGN_PREVENTED', {
                    victim: victim.i18n?.fr?.title || victim.title || 'compagnon',
                });
                flushPendingActionYield(G);
                return 'APPLIED';
            }
            G.pendingForceAssignPreventDiscard = {
                playerId: String(playerID),
                minionId: event.minionId,
                companionId: event.companionId,
            };
            G.pendingEvent = undefined;
            closeResponseWindow(G);
            setStatus(G, 'CHOOSE_UNBOUND_DISCARD_PREVENT');
            return 'APPLIED';
        }
        const companion = findTargetCard(
            G,
            event.companionId
        ) as CardState | null;
        if (!companion || !applyExert(G, companion)) return 'INVALID';
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        setStatus(G, 'FORCE_ASSIGN_PREVENTED_EXERT');
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (event.type === 'ABOUT_TO_ADD_THREATS') {
        if (playerID !== (G.fpPlayerId || '0')) return 'INVALID';
        const rb = findLivingRingBearer(G);
        if (!rb || !canCardTakeWound(G, rb)) return 'INVALID';
        applyWoundAndCheckDeath(G, rb, 1);
        G.pendingEvent = undefined;
        closeResponseWindow(G);
        setStatus(G, 'THREATS_PREVENTED_WOUND_BEARER');
        flushPendingActionYield(G);
        return 'APPLIED';
    }

    if (event.type === 'ABOUT_TO_DISCARD') {
        if (playerID !== (G.fpPlayerId || '0')) return 'INVALID';
        if (typeof event.addTwilight === 'number' && event.addTwilight > 0) {
            const n = event.addTwilight;
            G.twilightPool = (G.twilightPool || 0) + n;
            G.pendingEvent = undefined;
            closeResponseWindow(G);
            setStatus(G, 'DISCARD_PREVENTED_TWILIGHT', { count: n });
            flushPendingActionYield(G);
            return 'APPLIED';
        }
        if (typeof event.addBurdens === 'number' && event.addBurdens > 0) {
            const n = event.addBurdens;
            addFpBurdens(G, n);
            G.pendingEvent = undefined;
            closeResponseWindow(G);
            setStatus(G, 'DISCARD_PREVENTED_BURDENS', { count: n });
            flushPendingActionYield(G);
            return 'APPLIED';
        }
        return 'INVALID';
    }

    return 'INVALID';
}

/**
 * Ajout de menaces : si le FP peut blesser le Porteur pour empêcher,
 * ouvre la fenêtre ; sinon ajoute tout de suite.
 */
export function requestAddThreats(
    G: GameState,
    count: number,
    fpMayPrevent?: { woundRingBearer: true }
): boolean {
    if (count <= 0) return false;
    if (
        fpMayPrevent?.woundRingBearer &&
        (() => {
            const rb = findLivingRingBearer(G);
            return Boolean(rb && canCardTakeWound(G, rb));
        })()
    ) {
        G.pendingEvent = { type: 'ABOUT_TO_ADD_THREATS', count };
        openResponseWindow(G);
        setStatus(G, 'RESPONSE_PREVENT_THREATS');
        return true;
    }
    addThreats(G, count);
    return true;
}

/**
 * Ajout de fardeaux : ouvre ABOUT_TO_ADD_BURDEN s’il existe une réponse
 * (Tolman…), sinon ajoute tout de suite.
 *
 * Pendant une autre réponse (CHARACTER_DIES / HEAL…), on ne suspend
 * l’événement externe **que** s’il y a vraiment une réponse empêcher-
 * fardeau. Sinon Drawn (auto) suspendait CHARACTER_DIES, rouvrait une
 * fenêtre orpheline avant `markResponseUsed`, et bloquait WINS_SKIRMISH.
 */
export function requestAddBurdens(
    G: GameState,
    count: number,
    options?: { byShadowCard?: boolean }
): boolean {
    if (count <= 0) return false;
    const byShadow = Boolean(options?.byShadowCard);
    const outer = G.pendingEvent;
    if (
        byShadow &&
        outer &&
        outer.type !== 'ABOUT_TO_ADD_BURDEN'
    ) {
        G.pendingEvent = {
            type: 'ABOUT_TO_ADD_BURDEN',
            count,
            byShadowCard: true,
        };
        const canPrevent = hasAnyEligibleResponse(G);
        if (!canPrevent) {
            G.pendingEvent = outer;
            addFpBurdens(G, count);
            return true;
        }
        G.pendingEvent = outer;
        suspendResponseForNestedWounds(G);
        G.pendingEvent = {
            type: 'ABOUT_TO_ADD_BURDEN',
            count,
            byShadowCard: true,
        };
        openResponseWindow(G);
        setStatus(G, 'RESPONSE_PREVENT_BURDEN');
        return true;
    }
    if (G.responseWindow?.isOpen || G.pendingEvent) {
        addFpBurdens(G, count);
        return true;
    }
    G.pendingEvent = {
        type: 'ABOUT_TO_ADD_BURDEN',
        count,
        ...(byShadow ? { byShadowCard: true } : {}),
    };
    if (!hasAnyEligibleResponse(G)) {
        G.pendingEvent = undefined;
        addFpBurdens(G, count);
        if (resumeSuspendedResponse(G) === 'WAITING') return true;
        return true;
    }
    openResponseWindow(G);
    setStatus(G, 'RESPONSE_PREVENT_BURDEN');
    return true;
}

/** Cibles pour empêcher une affectation en défaussant un dissocié. */
export function getForceAssignPreventDiscardCandidates(
    G: GameState
): CardState[] {
    return listUnboundCompanions(G);
}

/**
 * FP a choisi le compagnon dissocié à défausser pour empêcher l’affectation.
 */
export function resolveForceAssignPreventDiscard(
    G: GameState,
    playerID: string,
    chosenTargetId: string
): boolean {
    const pending = G.pendingForceAssignPreventDiscard;
    if (!pending || String(pending.playerId) !== String(playerID)) {
        return false;
    }
    const victim = findUniqueCardByTargetId(
        listUnboundCompanions(G),
        chosenTargetId
    );
    if (!victim) return false;
    discardCardFromPlay(G, victim);
    G.pendingForceAssignPreventDiscard = undefined;
    setStatus(G, 'FORCE_ASSIGN_PREVENTED', {
        victim: victim.i18n?.fr?.title || victim.title || 'compagnon',
    });
    flushPendingActionYield(G);
    return true;
}

/**
 * Défausse depuis le jeu : ouvre ABOUT_TO_DISCARD s’il existe une réponse
 * (Scouring…) ou un coût FP pour empêcher (Trample…), sinon défausse tout
 * de suite.
 */
export function requestDiscardFromPlay(
    G: GameState,
    card: CardState,
    options?: {
        byShadowCard?: boolean;
        fpMayPrevent?: { addTwilight: number } | { addBurdens: number };
    }
): boolean {
    if (!card) return false;
    const targetId = card.instanceId || card.id;
    if (!targetId) return false;
    if (G.responseWindow?.isOpen || G.pendingEvent) {
        return discardCardFromPlay(G, card);
    }
    const prevent = options?.fpMayPrevent;
    const addTwilight =
        prevent && 'addTwilight' in prevent ? prevent.addTwilight : undefined;
    const addBurdens =
        prevent && 'addBurdens' in prevent ? prevent.addBurdens : undefined;
    G.pendingEvent = {
        type: 'ABOUT_TO_DISCARD',
        targetId,
        ...(options?.byShadowCard ? { byShadowCard: true } : {}),
        ...(typeof addTwilight === 'number' && addTwilight > 0
            ? { addTwilight }
            : {}),
        ...(typeof addBurdens === 'number' && addBurdens > 0
            ? { addBurdens }
            : {}),
    };
    if (!hasAnyEligibleResponse(G)) {
        G.pendingEvent = undefined;
        return discardCardFromPlay(G, card);
    }
    openResponseWindow(G);
    if (typeof addTwilight === 'number' && addTwilight > 0) {
        setStatus(G, 'RESPONSE_PREVENT_DISCARD_TWILIGHT', {
            count: addTwilight,
        });
    } else if (typeof addBurdens === 'number' && addBurdens > 0) {
        setStatus(G, 'RESPONSE_PREVENT_DISCARD_BURDENS', {
            count: addBurdens,
        });
    } else {
        setStatus(G, 'RESPONSE_PREVENT_DISCARD');
    }
    return true;
}

/**
 * Après un soin réel (file `pendingHealQueue`) : ouvre HEAL s’il existe
 * une réponse (Enquëa…).
 */
export function tryOpenHealResponse(G: GameState): 'APPLIED' | 'WAITING' {
    while (G.pendingHealQueue && G.pendingHealQueue.length > 0) {
        if (G.responseWindow?.isOpen || G.pendingEvent) {
            return 'WAITING';
        }
        const next = G.pendingHealQueue.shift()!;
        const healed = findTargetCard(G, next.targetId) as CardState | null;
        if (!healed || healed.isDead) continue;

        G.pendingEvent = {
            type: 'HEAL',
            targetId: next.targetId,
            ...(next.byFreePeoples !== false ? { byFreePeoples: true } : {}),
        };
        if (!hasAnyEligibleResponse(G)) {
            G.pendingEvent = undefined;
            continue;
        }
        openResponseWindow(G);
        setStatus(G, 'RESPONSE_HEAL_SHADOW');
        return 'WAITING';
    }
    G.pendingHealQueue = undefined;
    return 'APPLIED';
}

/**
 * Après un affaiblissement réel (file `pendingExertQueue`) : ouvre EXERTS
 * s’il existe une réponse (Demoralized…).
 */
export function tryOpenExertResponse(G: GameState): 'APPLIED' | 'WAITING' {
    while (G.pendingExertQueue && G.pendingExertQueue.length > 0) {
        if (G.responseWindow?.isOpen || G.pendingEvent) {
            return 'WAITING';
        }
        const next = G.pendingExertQueue.shift()!;
        const exerted = findTargetCard(G, next.targetId) as CardState | null;
        if (!exerted || exerted.isDead) continue;

        G.pendingEvent = {
            type: 'EXERTS',
            targetId: next.targetId,
        };
        if (!hasAnyEligibleResponse(G)) {
            G.pendingEvent = undefined;
            continue;
        }
        openResponseWindow(G);
        setStatus(G, 'RESPONSE_EXERT_SHADOW');
        return 'WAITING';
    }
    G.pendingExertQueue = undefined;
    return 'APPLIED';
}

function livingBattlefieldMinions(G: GameState): CardState[] {
    return (G.battlefield || []).filter(
        (card) =>
            card.kind === 'SHADOW' &&
            card.type === 'MINION' &&
            !card.isDead &&
            getEffectiveVitality(card, G) > 0
    );
}

function startShadowArcheryAssign(G: GameState): boolean {
    const shadowWoundsToAssign = G.archeryState?.fpTotal ?? 0;
    const livingMinions = livingBattlefieldMinions(G);
    if (shadowWoundsToAssign <= 0 || livingMinions.length === 0) {
        return false;
    }

    G.archeryAssignStep = 'SHADOW';
    G.archeryWoundsToAssign = shadowWoundsToAssign;
    if (G.archeryState) {
        G.archeryState.step = 'SHADOW_ASSIGN';
        G.archeryState.shadowRemainingWounds = shadowWoundsToAssign;
        G.archeryState.fpRemainingWounds = 0;
    }
    setStatus(G, 'ARCHERY_TO_SHADOW_ASSIGN');
    return true;
}

function concludeArcheryPhase(G: GameState): void {
    G.archeryAssignStep = undefined;
    if (G.archeryState) G.archeryState.step = 'COMPLETE';

    const livingMinions = livingBattlefieldMinions(G);
    G.pendingPhaseEnd = true;
    G.nextPhase =
        livingMinions.length === 0
            ? enterPhase('regroup')
            : enterPhase('assignment');
    setStatus(
        G,
        livingMinions.length === 0 ? 'ARCHERY_NO_MINIONS' : 'ARCHERY_DONE'
    );
}

function tryResumeArcheryAfterResponses(G: GameState): void {
    if (!G.archeryAfterResponses) return;
    if (G.responseWindow?.isOpen || G.pendingEvent) return;

    const next = G.archeryAfterResponses;
    G.archeryAfterResponses = undefined;

    if (next === 'SHADOW_ASSIGN' && startShadowArcheryAssign(G)) {
        return;
    }
    concludeArcheryPhase(G);
}
