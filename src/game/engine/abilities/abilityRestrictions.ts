import type { Ability, CardKeyword, CardState, GameState } from '../../types';
import {
    countSitesControlledBy,
    getCurrentSite,
    getCurrentSiteIndex,
    getFellowshipNextSite,
    isAtSiteWithKeyword,
    isCardStackedOnControlledSite,
    siteHasKeyword,
} from '../../logic/sites';
import { playerHasInitiative } from '../../logic/initiative';
import { abilityOwnerPlayerId } from './payAbilityCost';
import { findBearer } from './resolveCostTarget';
import { cardMatchesTarget } from '../validations/matchers';
import {
    isSkirmishActionForbidden,
    isSkirmishSpecialAbility,
} from '../../logic/skirmishActionRestrictions';
import { abilityWithinPhaseLimit } from '../../logic/abilityPhaseUses';

function cardTitleOf(card: CardState): string {
    return (
        card.title ||
        card.i18n?.en?.title ||
        card.i18n?.fr?.title ||
        ''
    )
        .trim()
        .toLowerCase();
}

export function isAssignedToSkirmish(
    G: GameState,
    card: CardState
): boolean {
    const id = card.instanceId || card.id;
    if (!id) return false;
    return (G.skirmishes || []).some((skirmish) => {
        // Combat déjà résolu : le personnage n’est plus affecté.
        if (skirmish.resolved) return false;
        if (skirmish.companionId === id) return true;
        if (skirmish.minionIds?.some((mid) => mid === id)) return true;
        if (skirmish.minionId === id) return true;
        return false;
    });
}

/** Numéro de site courant (1–9), Standard. */
function getCurrentSiteNumber(G: GameState): number {
    const site = getCurrentSite(G);
    if (site?.siteNumber != null) return site.siteNumber;
    return getCurrentSiteIndex(G) + 1;
}

/** Restrictions hors coût / cible (ex. « not assigned to a skirmish »). */
export function abilityMeetsPlayRestrictions(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    if (ability.requiresUnassigned && isAssignedToSkirmish(G, source)) {
        return false;
    }
    if (ability.requiresAssigned && !isAssignedToSkirmish(G, source)) {
        return false;
    }
    if (ability.requiresInitiative) {
        const ownerId = abilityOwnerPlayerId(G, source);
        if (!ownerId || !playerHasInitiative(G, ownerId)) {
            return false;
        }
    }
    if (ability.requiresNoOpponentControlsSite) {
        const fpId = G.fpPlayerId || '0';
        const shadowId = fpId === '0' ? '1' : '0';
        const ownerId = abilityOwnerPlayerId(G, source);
        if (!ownerId) return false;
        const opponentId = ownerId === fpId ? shadowId : fpId;
        if (countSitesControlledBy(G, opponentId) > 0) return false;
    }
    if (ability.requiresBearerTitles && ability.requiresBearerTitles.length > 0) {
        const bearer = findBearer(G, source) || source;
        const title = cardTitleOf(bearer);
        const ok = ability.requiresBearerTitles.some(
            (t) => t.trim().toLowerCase() === title
        );
        if (!ok) return false;
    }
    if (
        ability.requiresBearerFilters &&
        ability.requiresBearerFilters.length > 0
    ) {
        const bearer = findBearer(G, source) || source;
        if (!cardMatchesTarget(bearer, ability.requiresBearerFilters)) {
            return false;
        }
    }
    if (
        ability.requiresDiscardMatching &&
        ability.requiresDiscardMatching.count > 0
    ) {
        const ownerId = abilityOwnerPlayerId(G, source);
        if (!ownerId) return false;
        const discard = G.players[ownerId]?.discard || [];
        const n = discard.filter(
            (c) =>
                c &&
                cardMatchesTarget(c, ability.requiresDiscardMatching!.target)
        ).length;
        if (n < ability.requiresDiscardMatching.count) return false;
    }
    if (
        typeof ability.requiresAtSiteNumber === 'number' &&
        ability.requiresAtSiteNumber > 0 &&
        getCurrentSiteNumber(G) !== ability.requiresAtSiteNumber
    ) {
        return false;
    }
    const siteNumber = getCurrentSiteNumber(G);
    if (
        typeof ability.requiresAtSiteNumberAtMost === 'number' &&
        ability.requiresAtSiteNumberAtMost > 0 &&
        siteNumber > ability.requiresAtSiteNumberAtMost
    ) {
        return false;
    }
    if (
        typeof ability.requiresAtSiteNumberAtLeast === 'number' &&
        ability.requiresAtSiteNumberAtLeast > 0 &&
        siteNumber < ability.requiresAtSiteNumberAtLeast
    ) {
        return false;
    }
    if (ability.requiresAtSiteKeyword) {
        const kw = ability.requiresAtSiteKeyword as CardKeyword;
        if (kw === 'SANCTUARY') {
            const n = getCurrentSiteNumber(G);
            if (n !== 3 && n !== 6) return false;
        } else if (!isAtSiteWithKeyword(G, kw)) {
            return false;
        }
    }
    if (ability.requiresNotAtSiteKeyword) {
        const kw = ability.requiresNotAtSiteKeyword as CardKeyword;
        if (kw === 'SANCTUARY') {
            const n = getCurrentSiteNumber(G);
            if (n === 3 || n === 6) return false;
        } else if (isAtSiteWithKeyword(G, kw)) {
            return false;
        }
    }
    if (ability.requiresNextSiteKeyword) {
        const kw = ability.requiresNextSiteKeyword as CardKeyword;
        if (!siteHasKeyword(getFellowshipNextSite(G), kw, G)) {
            return false;
        }
    }
    if (ability.requiresStackedOnControlledSite) {
        const ownerId = abilityOwnerPlayerId(G, source);
        if (!ownerId) return false;
        if (!isCardStackedOnControlledSite(G, source, ownerId)) return false;
    } else if (
        (ability.effects || []).some((e) => e.type === 'STACK_ON_CONTROLLED_SITE')
    ) {
        // Empiler : carte encore en jeu, pas déjà empilée
        if (findStacked(G, source)) return false;
    }
    if (isSkirmishSpecialAbility(ability)) {
        const ownerId = abilityOwnerPlayerId(G, source);
        if (
            ownerId &&
            isSkirmishActionForbidden(G, ownerId, 'SPECIAL_ABILITY')
        ) {
            return false;
        }
    }
    if (!abilityWithinPhaseLimit(G, source, ability)) {
        return false;
    }
    return true;
}

function findStacked(G: GameState, source: CardState): boolean {
    const id = source.instanceId || source.id;
    return (G.path || []).some((site) =>
        (site?.stacked || []).some(
            (c) => c && (c.instanceId === id || c.id === id)
        )
    );
}
