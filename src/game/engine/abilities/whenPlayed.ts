import type { Ability, CardState, GameState } from '../../types';
import { setStatus } from '../../../i18n/status';
import {
    applyAbilityEffect,
    abilityNeedsSiteReplace,
    abilityNeedsSiteExchange,
    abilityReplaceSiteEffect,
} from './applyAbilityEffect';
import {
    abilityOwnerPlayerId,
    canPayAbilityCost,
    payAbilityCost,
} from './payAbilityCost';
import { findTargetCard } from '../../../utils/cardUtils';
import { cardMatchesTarget } from '../validations/matchers';
import { pauseActionYieldForResponses } from '../responseWindow';
import {
    canReplaceCurrentSite,
    canReplaceOpponentPathSiteForPlayer,
    canReplaceSiteInCurrentRegionForPlayer,
} from '../../logic/siteReplaceRestrictions';
import {
    canExchangeOwnedPathSite,
    canPlayNextSiteFromDeck,
    countSitesWithKeyword,
    isAtSiteWithKeyword,
} from '../../logic/sites';
import { findBearer } from './resolveCostTarget';
import { abilityNeedsEffectDesignation } from './designation';
import {
    getDeckOrDiscardPlayCandidates,
    getDeckSearchToDiscardCandidates,
} from '../../logic/playFromOutOfPlay';

export function isWhenPlayedAbility(ability: Ability): boolean {
    return ability.trigger?.type === 'WHEN_PLAYED';
}

function whenPlayedSpotSiteMet(G: GameState, ability: Ability): boolean {
    const trigger = ability.trigger;
    if (!trigger || trigger.type !== 'WHEN_PLAYED') return true;
    if (!trigger.spotSiteKeyword) return true;
    const needed = trigger.spotSiteKeyword.count || 1;
    return (
        countSitesWithKeyword(G, trigger.spotSiteKeyword.keyword) >= needed
    );
}

/** « When you play this at a plains site… » */
function whenPlayedAtSiteMet(G: GameState, ability: Ability): boolean {
    const trigger = ability.trigger;
    if (!trigger || trigger.type !== 'WHEN_PLAYED') return true;
    if (!trigger.atSiteKeyword) return true;
    return isAtSiteWithKeyword(G, trigger.atSiteKeyword);
}

/** « … on a minion that has a twilight cost of N or more… » */
function whenPlayedHostTwilightMet(
    G: GameState,
    card: CardState,
    ability: Ability
): boolean {
    const trigger = ability.trigger;
    if (!trigger || trigger.type !== 'WHEN_PLAYED') return true;
    if (typeof trigger.hostMinTwilightCost !== 'number') return true;
    const host = findBearer(G, card);
    if (!host) return false;
    return (Number(host.twilightCost) || 0) >= trigger.hostMinTwilightCost;
}

function whenPlayedExceptStartingMet(
    card: CardState,
    ability: Ability
): boolean {
    const trigger = ability.trigger;
    if (!trigger || trigger.type !== 'WHEN_PLAYED') return true;
    if (!trigger.exceptStartingFellowship) return true;
    return !card.isStartingMember;
}

function abilityForPhase(ability: Ability, phase?: string): Ability {
    if (phase === 'fellowship' && !(ability.phases || []).length) {
        return { ...ability, phases: ['FELLOWSHIP'] };
    }
    return ability;
}

function canFulfillWhenPlayedEffects(
    G: GameState,
    card: CardState,
    ability: Ability
): boolean {
    if (!whenPlayedSpotSiteMet(G, ability)) return false;
    if (!whenPlayedAtSiteMet(G, ability)) return false;
    if (!whenPlayedHostTwilightMet(G, card, ability)) return false;
    if (!whenPlayedExceptStartingMet(card, ability)) return false;

    const playFromDeck = (ability.effects || []).find(
        (item) => item.type === 'PLAY_FROM_DECK_OR_DISCARD'
    );
    if (playFromDeck && playFromDeck.type === 'PLAY_FROM_DECK_OR_DISCARD') {
        const ownerId = abilityOwnerPlayerId(G, card);
        if (!ownerId) return false;
        const attachHost =
            playFromDeck.attachTo === 'SELF' ? card : null;
        // Aucun candidat : inerte — on laisse jouer la carte, toaster n’apparaît pas.
        return (
            getDeckOrDiscardPlayCandidates(
                G,
                ownerId,
                playFromDeck.target,
                'shadow',
                attachHost,
                playFromDeck.from || 'DECK_OR_DISCARD'
            ).length > 0
        );
    }

    const searchToDiscard = (ability.effects || []).find(
        (item) => item.type === 'SEARCH_DECK_TO_DISCARD'
    );
    if (searchToDiscard && searchToDiscard.type === 'SEARCH_DECK_TO_DISCARD') {
        const ownerId = abilityOwnerPlayerId(G, card);
        if (!ownerId) return false;
        return (
            getDeckSearchToDiscardCandidates(
                G,
                ownerId,
                searchToDiscard.target
            ).length > 0
        );
    }

    const reinforce = (ability.effects || []).find(
        (item) => item.type === 'REINFORCE_CULTURE_TOKEN'
    );
    if (reinforce && reinforce.type === 'REINFORCE_CULTURE_TOKEN') {
        const ownerId = abilityOwnerPlayerId(G, card);
        if (!ownerId) return false;
        // Pas de candidat = effet inerte OK ; on laisse jouer la carte.
        // Plusieurs candidats = désignation (toaster).
        return true;
    }

    const takeFromDiscard = (ability.effects || []).find(
        (item) => item.type === 'TAKE_FROM_DISCARD'
    );
    if (takeFromDiscard && takeFromDiscard.type === 'TAKE_FROM_DISCARD') {
        const ownerId = abilityOwnerPlayerId(G, card);
        if (!ownerId) return false;
        const discard = G.players[ownerId]?.discard || [];
        return discard.some(
            (c) => c && cardMatchesTarget(c, takeFromDiscard.target)
        );
    }

    if (abilityNeedsSiteExchange(ability)) {
        const ownerId = abilityOwnerPlayerId(G, card);
        if (!ownerId) return false;
        return canExchangeOwnedPathSite(G, ownerId);
    }
    if (!abilityNeedsSiteReplace(ability)) return true;
    const ownerId = abilityOwnerPlayerId(G, card);
    if (!ownerId) return false;
    // PLAY_NEXT_SITE (Rôdeur de Westernesse…) — pas un REPLACE_SITE.
    if (
        (ability.effects || []).some((item) => item.type === 'PLAY_NEXT_SITE')
    ) {
        return canPlayNextSiteFromDeck(G, ownerId);
    }
    const effect = abilityReplaceSiteEffect(ability);
    if (!effect) return false;
    if (effect.scope === 'REGION') {
        return canReplaceSiteInCurrentRegionForPlayer(
            G,
            ownerId,
            effect.siteKeyword
        );
    }
    if (effect.scope === 'OPPONENT') {
        return canReplaceOpponentPathSiteForPlayer(
            G,
            ownerId,
            effect.siteKeyword
        );
    }
    return canReplaceCurrentSite(G, ownerId, effect.siteKeyword);
}

function applyWhenPlayedAbility(
    G: GameState,
    card: CardState,
    ability: Ability,
    phase?: string,
    discardedHandIds?: string[],
    chosenTargetId?: string
): boolean {
    const prepared = abilityForPhase(ability, phase);
    if (!canPayAbilityCost(G, card, prepared.cost)) return false;
    if (!payAbilityCost(G, card, prepared.cost)) return false;
    return applyAbilityEffect(
        G,
        card,
        prepared,
        chosenTargetId,
        discardedHandIds
    );
}

function beginOptionalWhenPlayed(
    G: GameState,
    card: CardState,
    ability: Ability,
    playerId: string,
    phase?: string
): void {
    const sourceInstanceId = card.instanceId || card.id;
    if (!sourceInstanceId) return;

    G.pendingWhenPlayed = {
        playerId,
        sourceInstanceId,
        abilityId: ability.id,
        phase,
    };
    // Texte affiché côté UI via getCardText (langue du joueur), pas ability.text EN.
    setStatus(G, 'OPTIONAL_EFFECT_AVAILABLE');
    pauseActionYieldForResponses(G, playerId);
}

/**
 * « When you play this » :
 * - requis : appliqué tout de suite si le coût est payable ;
 * - optionnel (« you may ») : toaster, le joueur accepte ou passe.
 */
export function resolveWhenPlayed(
    G: GameState,
    card: CardState,
    options?: { playerId?: string; phase?: string }
): void {
    const phase = options?.phase;
    const playerId =
        options?.playerId ||
        (card.kind === 'SHADOW'
            ? G.fpPlayerId === '0'
                ? '1'
                : '0'
            : G.fpPlayerId || '0');

    let firstOptional: Ability | undefined;

    for (const ability of card.abilities || []) {
        if (!isWhenPlayedAbility(ability)) continue;
        if (!whenPlayedSpotSiteMet(G, ability)) continue;
        if (!whenPlayedAtSiteMet(G, ability)) continue;
        if (!whenPlayedHostTwilightMet(G, card, ability)) continue;
        if (!whenPlayedExceptStartingMet(card, ability)) continue;

        if (ability.optional) {
            if (
                !firstOptional &&
                canPayAbilityCost(G, card, ability.cost) &&
                canFulfillWhenPlayedEffects(G, card, ability)
            ) {
                firstOptional = ability;
            }
            continue;
        }

        // Désignation d’effet (reinforce, spot unbound → résist. Intimidating…) :
        // toaster même si l’effet n’est pas « you may » — sinon apply sans cible.
        if (abilityNeedsEffectDesignation(G, card, ability)) {
            if (
                !firstOptional &&
                canPayAbilityCost(G, card, ability.cost) &&
                canFulfillWhenPlayedEffects(G, card, ability)
            ) {
                firstOptional = ability;
            }
            continue;
        }

        applyWhenPlayedAbility(G, card, ability, phase);
    }

    if (firstOptional) {
        beginOptionalWhenPlayed(G, card, firstOptional, playerId, phase);
    }
}

/** Après un pendingWhenPlayed : enfiler le YOU_PLAY en attente (Throne…). */
export function flushPendingYouPlayQueue(G: GameState): void {
    if (G.pendingWhenPlayed) return;
    const next = G.pendingYouPlayQueue?.shift();
    if (!next) {
        if (G.pendingYouPlayQueue && G.pendingYouPlayQueue.length === 0) {
            delete G.pendingYouPlayQueue;
        }
        return;
    }
    if (G.pendingYouPlayQueue && G.pendingYouPlayQueue.length === 0) {
        delete G.pendingYouPlayQueue;
    }
    G.pendingWhenPlayed = next;
    if (next.syntheticAbility) {
        setStatus(G, 'OPTIONAL_EFFECT_AVAILABLE');
        return;
    }
    setStatus(G, 'DESIGNATE_TRIGGERED_TARGET');
    pauseActionYieldForResponses(G, next.playerId);
}

/** Capacité d’un `pendingWhenPlayed` (synthétique ou sur la source). */
export function findPendingWhenPlayedAbility(
    source: CardState | null | undefined,
    pending:
        | { abilityId: string; syntheticAbility?: Ability }
        | null
        | undefined
): Ability | undefined {
    if (!pending) return undefined;
    if (pending.syntheticAbility) return pending.syntheticAbility;
    return source?.abilities?.find((ab) => ab.id === pending.abilityId);
}

export function acceptPendingWhenPlayed(
    G: GameState,
    playerID: string,
    discardedHandIds?: string[],
    chosenTargetId?: string | string[]
): boolean {
    const pending = G.pendingWhenPlayed;
    if (!pending || pending.playerId !== playerID) return false;

    let source = findTargetCard(
        G,
        pending.sourceInstanceId
    ) as CardState | null;
    // Trollshaw : la source est le site courant (clé = instanceId ou id sur le chemin).
    if ((!source || !source.abilities?.length) && pending.fromSite) {
        const site = (G.path || []).find(
            (s) =>
                s &&
                ((s as { instanceId?: string }).instanceId ===
                    pending.sourceInstanceId ||
                    s.id === pending.sourceInstanceId)
        );
        source = (site as unknown as CardState) || null;
    }
    const ability = findPendingWhenPlayedAbility(source, pending);
    if (!source || !ability) {
        G.pendingWhenPlayed = undefined;
        return false;
    }

    const applied = applyWhenPlayedAbility(
        G,
        source,
        ability,
        pending.phase,
        discardedHandIds,
        Array.isArray(chosenTargetId) ? chosenTargetId[0] : chosenTargetId
    );
    if (!applied) return false;
    G.pendingWhenPlayed = undefined;
    flushPendingYouPlayQueue(G);
    return true;
}

export function declinePendingWhenPlayed(
    G: GameState,
    playerID: string
): boolean {
    const pending = G.pendingWhenPlayed;
    if (!pending || pending.playerId !== playerID) return false;
    G.pendingWhenPlayed = undefined;
    setStatus(G, 'OPTIONAL_EFFECT_DECLINED');
    flushPendingYouPlayQueue(G);
    return true;
}
