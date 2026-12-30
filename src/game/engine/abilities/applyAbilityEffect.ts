import { setRawStatus, setStatus } from '../../../i18n/status';
import type {
    Ability,
    AbilityEffectExpiry,
    CardState,
    GameState,
    SiteCardState,
} from '../../types';
import type { ModifierScope } from '../../logic/stats/types';
import {
    resolveAbilityTarget,
    forEachInPlayCard,
    resolveWinnerTargets,
    resolveCostTarget,
    resolveSkirmishingOpponents,
    findBearer,
} from './resolveCostTarget';
import {
    requestWounds,
    requestCancelSkirmish,
    requestExhaust,
    requestForceAssign,
    requestAddThreats,
    requestAddBurdens,
    requestDiscardFromPlay,
    tryOpenExertResponse,
    tryOpenHealResponse,
    pauseActionYieldForResponses,
} from '../responseWindow';
import { cardMatchesTarget } from '../validations/matchers';
import { drawCardsForPlayer } from '../../../utils/drawCards';
import {
    discardCardFromPlay,
    placeCardInDeadPile,
} from '../../../utils/discardCardFromPlay';
import { applyKillAndCheckDeath } from '../../../utils/applyWoundAndCheckDeath';
import {
    findInPlayCardOwnerId,
    findTargetCard,
    isRingBearerCard,
} from '../../../utils/cardUtils';
import { getCalculatedStrength } from '../../logic/stats/statCalculator';
import {
    abilityOwnerPlayerId,
    discardCardsFromHand,
    playNextSiteDeckPlayerId,
} from './payAbilityCost';
import {
    addCardToPlayerHand,
    playerHasInitiative,
} from '../../logic/initiative';
import { addThreats } from '../../logic/threats';
import { getMoveLimit } from '../../logic/moveLimit';
import { syncMusterStateAfterGain } from '../../logic/musterHelpers';
import { countDistinctCulturesInPlay } from './siteMove';
import {
    applyReinforce,
    getReinforceCandidates,
    placeCultureTokens,
    removeCultureTokensFromCard,
    tokenCountOnCard,
} from '../../logic/cultureTokens';
import {
    getEffectiveResistance,
    matchesResistanceFilter,
} from '../../../utils/cardStats';
import { getKeywordValue } from '../keywords/keywordUtils';
import { applyHeal } from '../../../utils/applyHeal';
import { applyExert } from '../../../utils/applyExert';
import { getEffectiveVitality } from '../../../utils/cardStats';
import {
    chooseOneOptionMeetsVitalityGate,
    findSkirmishToCancel,
} from './cancelSkirmish';
import {
    getReplaceSiteCandidates,
    replaceCurrentSiteFromDeck,
    replacePathSiteFromDeck,
    playNextSiteFromDeck,
    canPlayNextSiteFromDeck,
    countSitesWithKeyword,
    countSitesWithAnyKeyword,
    isAtSiteWithKeyword,
    getCurrentSiteIndex,
    takeControlOfSite,
    liberateSite,
    stackMinionOnControlledSite,
    playStackedMinion,
    areCultureTokenChangesForbidden,
    areHealsForbidden,
    areBurdenRemovalsForbidden,
    isWoundPreventionForbidden,
    canCardTakeWound,
    placeCardIntoDiscardPile,
    getSitesControlledBy,
} from '../../logic/sites';
import {
    stackCardOnHost,
    takeStackedCardToHand,
    playStackedMinionFromCard,
    getCardsStackedOnHost,
} from '../../logic/cardStack';
import { areThreatRemovalsForbiddenForFpCard } from '../../logic/threatRestrictions';
import {
    findInDeckOrDiscard,
    getDeckOrDiscardPlayCandidates,
    playPhaseForAbility,
    getHandPlayCandidates,
    playCardFromDeckOrDiscard,
    playCardFromHand,
    searchDeckCardToDiscard,
    shufflePlayerDeck,
} from '../../logic/playFromOutOfPlay';
import { getWhileTwilightCostModifier } from '../../logic/stats/mechanics/whileModifier';
import { isAssignedToSkirmish } from './abilityRestrictions';
import { isSiteReplaceForbidden } from '../../logic/siteReplaceRestrictions';
import { afterCardPlayed } from './eachTimeYouPlay';
import { enforceWhileSelfDiscards } from './enforceWhileDiscard';
import { applyEventAbility } from './playEventAbility';
import type { CardKeyword } from '../../types';
import {
    cardIsSkirmishingWith,
    countTrueConditions,
} from './trueConditions';

export function abilityReplaceSiteEffect(
    ability: Ability
): Extract<Ability['effects'][number], { type: 'REPLACE_SITE' }> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'REPLACE_SITE'
    );
    return effect && effect.type === 'REPLACE_SITE' ? effect : null;
}

export function abilityExchangeSiteEffect(
    ability: Ability
): Extract<Ability['effects'][number], { type: 'EXCHANGE_SITE' }> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'EXCHANGE_SITE'
    );
    return effect && effect.type === 'EXCHANGE_SITE' ? effect : null;
}

export function abilityNeedsSiteReplace(ability: Ability): boolean {
    return (
        Boolean(abilityReplaceSiteEffect(ability)) ||
        (ability.effects || []).some((item) => item.type === 'PLAY_NEXT_SITE')
    );
}

export function abilityNeedsSiteExchange(ability: Ability): boolean {
    return Boolean(abilityExchangeSiteEffect(ability));
}

/** Replace REGION / OPPONENT ou exchange : 1ʳᵉ cible path, 2ᵉ deck. */
export function abilityNeedsPathThenDeckSite(ability: Ability): boolean {
    const replace = abilityReplaceSiteEffect(ability);
    if (replace?.scope === 'REGION' || replace?.scope === 'OPPONENT') {
        return true;
    }
    return abilityNeedsSiteExchange(ability);
}

export function abilityNeedsStackSite(ability: Ability): boolean {
    return (ability.effects || []).some(
        (item) => item.type === 'STACK_ON_CONTROLLED_SITE'
    );
}

export function abilityStackSiteEffect(
    ability: Ability
): Extract<Ability['effects'][number], { type: 'STACK_ON_CONTROLLED_SITE' }> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'STACK_ON_CONTROLLED_SITE'
    );
    return effect && effect.type === 'STACK_ON_CONTROLLED_SITE' ? effect : null;
}

/** Empile un autre séide (filtre) plutôt que la source. */
export function abilityStacksOtherMinion(ability: Ability): boolean {
    const effect = abilityStackSiteEffect(ability);
    return Boolean(effect && Array.isArray(effect.target));
}

export function abilityPlayFromStackEffect(
    ability: Ability
): Extract<Ability['effects'][number], { type: 'PLAY_FROM_STACK' }> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'PLAY_FROM_STACK'
    );
    return effect && effect.type === 'PLAY_FROM_STACK' ? effect : null;
}

export function abilityPlayFromCardStackEffect(
    ability: Ability
): Extract<Ability['effects'][number], { type: 'PLAY_FROM_CARD_STACK' }> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'PLAY_FROM_CARD_STACK'
    );
    return effect && effect.type === 'PLAY_FROM_CARD_STACK' ? effect : null;
}

/**
 * Play from card stack sans coût à désigner (Web / Goblin Swarms Shadow) :
 * drag direct comme depuis la main — pas de bulle d’action.
 */
export function isCostlessPlayFromCardStack(ability: Ability): boolean {
    if ((ability.cost || []).length > 0) return false;
    const effect = abilityPlayFromCardStackEffect(ability);
    return Boolean(effect && Array.isArray(effect.target));
}

/** Joue un autre séide empilé (filtre), pas la source elle-même. */
export function abilityPlaysOtherFromStack(ability: Ability): boolean {
    const siteStack = abilityPlayFromStackEffect(ability);
    if (siteStack && Array.isArray(siteStack.target)) return true;
    return Boolean(abilityPlayFromCardStackEffect(ability));
}

export function abilityPlayFromDeckOrDiscardEffect(
    ability: Ability
): Extract<
    Ability['effects'][number],
    { type: 'PLAY_FROM_DECK_OR_DISCARD' }
> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'PLAY_FROM_DECK_OR_DISCARD'
    );
    return effect && effect.type === 'PLAY_FROM_DECK_OR_DISCARD'
        ? effect
        : null;
}

export function abilitySearchDeckToDiscardEffect(
    ability: Ability
): Extract<
    Ability['effects'][number],
    { type: 'SEARCH_DECK_TO_DISCARD' }
> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'SEARCH_DECK_TO_DISCARD'
    );
    return effect && effect.type === 'SEARCH_DECK_TO_DISCARD' ? effect : null;
}

export function abilityTakeFromDiscardEffect(
    ability: Ability
): Extract<
    Ability['effects'][number],
    { type: 'TAKE_FROM_DISCARD' }
> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'TAKE_FROM_DISCARD'
    );
    return effect && effect.type === 'TAKE_FROM_DISCARD' ? effect : null;
}

export function abilityPlaceFromDiscardOnDeckEffect(
    ability: Ability
): Extract<
    Ability['effects'][number],
    { type: 'PLACE_FROM_DISCARD_ON_DECK' }
> | null {
    const effect = (ability.effects || []).find(
        (item) => item.type === 'PLACE_FROM_DISCARD_ON_DECK'
    );
    return effect && effect.type === 'PLACE_FROM_DISCARD_ON_DECK'
        ? effect
        : null;
}

/** Choix pioche/défausse (Captured…) — pas une désignation plateau. */
export function abilityNeedsDeckOrDiscardPick(ability: Ability): boolean {
    return Boolean(
        abilityPlayFromDeckOrDiscardEffect(ability) ||
            abilitySearchDeckToDiscardEffect(ability) ||
            abilityTakeFromDiscardEffect(ability) ||
            abilityPlaceFromDiscardOnDeckEffect(ability)
    );
}

/** Sites contrôlés où l’on peut empiler le séide source. */
export function getStackSiteCandidates(
    G: GameState,
    source: CardState
): SiteCardState[] {
    const ownerId = abilityOwnerPlayerId(G, source);
    if (!ownerId) return [];
    return getSitesControlledBy(G, ownerId).map(({ site }) => site);
}

/** Choix obligatoire seulement s’il y a plusieurs sites contrôlés. */
export function abilityNeedsStackSiteChoice(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    if (!abilityNeedsStackSite(ability)) return false;
    return getStackSiteCandidates(G, source).length > 1;
}

export function abilityReplaceSiteScope(
    ability: Ability
): 'CURRENT' | 'REGION' | 'OPPONENT' | undefined {
    return abilityReplaceSiteEffect(ability)?.scope;
}

function findPathIndexForSiteId(G: GameState, siteId: string): number {
    for (let i = 0; i < 9; i++) {
        const site = G.path[i];
        if (site && (site.instanceId === siteId || site.id === siteId)) {
            return i;
        }
    }
    return -1;
}

function normalizeChosenIds(chosen?: string | string[]): string[] {
    if (!chosen) return [];
    return Array.isArray(chosen) ? chosen.filter(Boolean) : [chosen];
}

function expiryToScope(expiresAtPhase: AbilityEffectExpiry): ModifierScope {
    if (expiresAtPhase === 'SKIRMISH') return 'SKIRMISH';
    if (expiresAtPhase === 'TURN_END') return 'TURN';
    return 'PHASE';
}

export function applyAbilityEffect(
    G: GameState,
    source: CardState,
    ability: Ability,
    chosenTargetId?: string | string[],
    discardedHandIds?: string[],
    costTargetId?: string | string[],
    /** Joueur qui active (deck d’aventure pour PLAY_NEXT_SITE). */
    actingPlayerId?: string
): boolean {
    const effects = ability.effects || [];
    if (effects.length === 0) return false;
    const chosenIds = normalizeChosenIds(chosenTargetId);
    const costIds = normalizeChosenIds(costTargetId);

    for (
        let effectIndex = 0;
        effectIndex < effects.length;
        effectIndex += 1
    ) {
        const effect = effects[effectIndex]!;
        if (effect.type === 'PREVENT_WOUND') {
            if (isWoundPreventionForbidden(G)) return false;
            if (
                G.pendingEvent?.type !== 'ABOUT_TO_WOUND' ||
                G.pendingEvent.remaining <= 0
            ) {
                return false;
            }
            G.pendingEvent.remaining -= 1;
            continue;
        }

        if (effect.type === 'PREVENT_DISCARD') {
            if (G.pendingEvent?.type !== 'ABOUT_TO_DISCARD') {
                return false;
            }
            G.pendingEvent = undefined;
            continue;
        }

        if (effect.type === 'PREVENT_BURDEN') {
            if (
                G.pendingEvent?.type !== 'ABOUT_TO_ADD_BURDEN' ||
                G.pendingEvent.count <= 0
            ) {
                return false;
            }
            G.pendingEvent.count -= 1;
            if (G.pendingEvent.count <= 0) {
                G.pendingEvent = undefined;
            }
            continue;
        }

        if (effect.type === 'CANCEL_ABILITY_EFFECT') {
            if (G.pendingEvent?.type !== 'ABOUT_TO_USE_ABILITY') {
                return false;
            }
            G.pendingEvent = undefined;
            continue;
        }

        // Passif While uniquement (lu via getEffectiveSiteKeywords).
        if (effect.type === 'GRANT_SITE_KEYWORD') {
            continue;
        }

        if (effect.type === 'ADD_TWILIGHT') {
            let amount = effect.count || 0;
            if (effect.countIfSpot) {
                const min = effect.countIfSpot.min ?? 1;
                const spotted = resolveCostTarget(
                    G,
                    source,
                    effect.countIfSpot.target
                ).length;
                if (spotted >= min) {
                    amount = effect.countIfSpot.count;
                }
            }
            if (amount > 0) {
                G.twilightPool = (G.twilightPool || 0) + amount;
            }
            continue;
        }

        if (effect.type === 'DRAW') {
            const fpId = G.fpPlayerId || '0';
            // Site Ombre (Slopes…) : le joueur qui active pioche.
            // Sinon : propriétaire de la carte (Ombre → Ombre, FP → FP).
            const ownerId =
                actingPlayerId &&
                (source.kind === 'SITE' || source.type === 'SITE')
                    ? actingPlayerId
                    : source.kind === 'SHADOW'
                      ? fpId === '0'
                          ? '1'
                          : '0'
                      : fpId;
            const player = G.players[ownerId];
            if (!player) return false;
            // Limite de 4 = pendant la phase de compagnie (CR), pas seulement
            // si ability.phases contient FELLOWSHIP (Trollshaw = YOU_PLAY).
            const pendingPhase = (
                G.pendingWhenPlayed?.phase || ''
            ).toLowerCase();
            const isFellowship =
                (ability.phases || []).some(
                    (phase) => phase.toUpperCase() === 'FELLOWSHIP'
                ) || pendingPhase === 'fellowship';
            drawCardsForPlayer(G, player, effect.count || 0, isFellowship);
            continue;
        }

        if (effect.type === 'REPLACE_SITE') {
            if (effect.from !== 'SITES_DECK') return false;
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const keyword = effect.siteKeyword as CardKeyword | undefined;

            if (effect.scope === 'CURRENT') {
                const siteId = chosenIds[0];
                if (!siteId) return false;
                if (isSiteReplaceForbidden(G, ownerId, getCurrentSiteIndex(G))) {
                    return false;
                }
                if (
                    getReplaceSiteCandidates(G, ownerId, keyword).length === 0
                ) {
                    return false;
                }
                if (
                    !replaceCurrentSiteFromDeck(G, ownerId, siteId, keyword)
                ) {
                    return false;
                }
                enforceWhileSelfDiscards(G);
                continue;
            }

            if (effect.scope === 'REGION' || effect.scope === 'OPPONENT') {
                const pathSiteId = chosenIds[0];
                const deckSiteId = chosenIds[1];
                if (!pathSiteId || !deckSiteId) return false;
                const pathIndex = findPathIndexForSiteId(G, pathSiteId);
                if (pathIndex < 0) return false;
                if (isSiteReplaceForbidden(G, ownerId, pathIndex)) {
                    return false;
                }
                const oldSite = G.path[pathIndex];
                if (!oldSite) return false;
                if (effect.scope === 'OPPONENT') {
                    const siteOwner = oldSite.ownerId || '';
                    if (!siteOwner || siteOwner === ownerId) return false;
                }
                if (
                    getReplaceSiteCandidates(
                        G,
                        ownerId,
                        keyword,
                        oldSite.id
                    ).length === 0
                ) {
                    return false;
                }
                if (
                    !replacePathSiteFromDeck(
                        G,
                        ownerId,
                        pathIndex,
                        deckSiteId,
                        keyword
                    )
                ) {
                    return false;
                }
                if (pathIndex === getCurrentSiteIndex(G)) {
                    enforceWhileSelfDiscards(G);
                }
                continue;
            }

            return false;
        }

        if (effect.type === 'EXCHANGE_SITE') {
            if (effect.from !== 'SITES_DECK') return false;
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const pathSiteId = chosenIds[0];
            const deckSiteId = chosenIds[1];
            if (!pathSiteId || !deckSiteId) return false;
            const pathIndex = findPathIndexForSiteId(G, pathSiteId);
            if (pathIndex < 0) return false;
            const oldSite = G.path[pathIndex];
            if (!oldSite || (oldSite.ownerId || '') !== ownerId) return false;
            if (
                getReplaceSiteCandidates(G, ownerId, undefined, oldSite.id)
                    .length === 0
            ) {
                return false;
            }
            if (
                !replacePathSiteFromDeck(
                    G,
                    ownerId,
                    pathIndex,
                    deckSiteId
                )
            ) {
                return false;
            }
            if (pathIndex === getCurrentSiteIndex(G)) {
                enforceWhileSelfDiscards(G);
            }
            continue;
        }

        if (effect.type === 'TAKE_CONTROL_SITE') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (!takeControlOfSite(G, ownerId)) return false;
            continue;
        }

        if (effect.type === 'FORCE_CHOOSE_MOVE_AGAIN') {
            if ((G.movesThisTurn || 0) < getMoveLimit(G)) {
                G.forceChooseMoveAgain = true;
            }
            continue;
        }

        if (effect.type === 'PREVENT_MOVE_AGAIN') {
            G.preventMoveAgain = true;
            continue;
        }

        if (effect.type === 'MODIFY_MOVE_LIMIT' && effect.expiresAtPhase) {
            if (!G.tempMoveLimitMods) G.tempMoveLimitMods = [];
            G.tempMoveLimitMods.push({
                id: `${ability.id}:move-limit:${G.tempMoveLimitMods.length}`,
                value: effect.value || 0,
                ...(typeof effect.min === 'number' ? { min: effect.min } : {}),
                expiresAtPhase: effect.expiresAtPhase,
            });
            continue;
        }

        if (
            effect.type === 'HEAL' &&
            effect.all &&
            Array.isArray(effect.target)
        ) {
            if (areHealsForbidden(G)) return false;
            const fpIdForHeal = G.fpPlayerId || '0';
            const burdensForHeal = G.players[fpIdForHeal]?.burdens || 0;
            const minRes =
                typeof effect.minResistance === 'number'
                    ? effect.minResistance
                    : null;
            const matches = resolveCostTarget(G, source, effect.target).filter(
                (card) => {
                    if (card.isDead || (card.wounds || 0) <= 0) return false;
                    if (minRes == null) return true;
                    return matchesResistanceFilter(
                        card,
                        burdensForHeal,
                        { minResistance: minRes },
                        G
                    );
                }
            );
            // Aucun blessé : succès inerte (Valley si Hobbits sains).
            const byFreePeoples =
                source.kind === 'FREE_PEOPLE' ||
                (source.kind !== 'SHADOW' &&
                    abilityOwnerPlayerId(G, source) ===
                        (G.fpPlayerId || '0'));
            for (const card of matches) {
                applyHeal(G, card, effect.count || 1, { byFreePeoples });
            }
            continue;
        }

        if (
            effect.type === 'WOUND' &&
            effect.all &&
            Array.isArray(effect.target)
        ) {
            // À leurs Trousses / sites : blesser tous les matchs, pas de
            // désignation. Aucun match = succès inerte.
            const matches = resolveCostTarget(G, source, effect.target).filter(
                (card) =>
                    Boolean(card) &&
                    !card.isDead &&
                    canCardTakeWound(G, card) &&
                    (!effect.excludeKeywords ||
                        !effect.excludeKeywords.some((kw) =>
                            (card.keywords || []).includes(kw)
                        ))
            );
            const woundCount = effect.count || 1;
            for (const card of matches) {
                requestWounds(G, card, woundCount);
            }
            continue;
        }

        if (
            effect.type === 'HEAL' &&
            effect.onePerCulture &&
            Array.isArray(effect.target)
        ) {
            if (areHealsForbidden(G)) return false;
            const matches = resolveCostTarget(G, source, effect.target).filter(
                (card) => !card.isDead && (card.wounds || 0) > 0
            );
            const cultureCount = new Set(
                matches
                    .map((card) => card.culture)
                    .filter((c): c is NonNullable<typeof c> => Boolean(c))
            ).size;
            if (cultureCount <= 0) continue;
            // Désignation obligatoire : exactement 1 compagnon par culture blessée.
            if (chosenIds.length !== cultureCount) return false;
            if (new Set(chosenIds).size !== chosenIds.length) return false;
            const byFreePeoples =
                source.kind === 'FREE_PEOPLE' ||
                (source.kind !== 'SHADOW' &&
                    abilityOwnerPlayerId(G, source) ===
                        (G.fpPlayerId || '0'));
            const seen = new Set<string>();
            for (const id of chosenIds) {
                const card =
                    matches.find(
                        (c) => c.instanceId === id || c.id === id
                    ) || null;
                if (!card?.culture || seen.has(card.culture)) return false;
                seen.add(card.culture);
                applyHeal(G, card, effect.count || 1, { byFreePeoples });
            }
            continue;
        }

        if (effect.type === 'LIBERATE_SITE') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (!liberateSite(G, ownerId)) return false;
            continue;
        }

        if (effect.type === 'STACK_ON_CONTROLLED_SITE') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;

            let cardToStack: CardState = source;
            let siteId: string | undefined = chosenIds[0];

            if (Array.isArray(effect.target)) {
                const minionId = chosenIds[0];
                if (!minionId) return false;
                const picked = findTargetCard(G, minionId) as CardState | null;
                if (!picked || picked.type !== 'MINION') return false;
                if (!cardMatchesTarget(picked, effect.target)) return false;
                cardToStack = picked;
                siteId = chosenIds[1];
            }

            if (
                !stackMinionOnControlledSite(
                    G,
                    cardToStack,
                    ownerId,
                    siteId
                )
            ) {
                return false;
            }
            continue;
        }

        if (effect.type === 'STACK_ON_SELF') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;

            let cardToStack: CardState | null = null;
            if (effect.target === 'WINNER') {
                const matches = resolveWinnerTargets(G, source, ability);
                const cardId = chosenIds[0];
                cardToStack = cardId
                    ? matches.find(
                          (c) => c.instanceId === cardId || c.id === cardId
                      ) || null
                    : matches.length === 1
                      ? matches[0]
                      : null;
                if (!cardToStack || cardToStack.type !== 'MINION') {
                    return false;
                }
            } else if (effect.from === 'HAND') {
                const cardId = chosenIds[0];
                if (!cardId) return false;
                cardToStack =
                    (G.players[ownerId]?.hand || []).find(
                        (c) =>
                            c &&
                            (c.instanceId === cardId || c.id === cardId)
                    ) || null;
                if (
                    !cardToStack ||
                    !cardMatchesTarget(cardToStack, effect.target)
                ) {
                    return false;
                }
            } else {
                const cardId = chosenIds[0];
                if (!cardId) return false;
                cardToStack = findTargetCard(G, cardId) as CardState | null;
                if (
                    !cardToStack ||
                    !cardMatchesTarget(cardToStack, effect.target)
                ) {
                    return false;
                }
                if (
                    cardToStack.type !== 'MINION' &&
                    cardToStack.type !== 'POSSESSION'
                ) {
                    return false;
                }
            }

            if (
                !stackCardOnHost(
                    G,
                    source,
                    cardToStack,
                    effect.from,
                    ownerId,
                    effect.maxStacked
                )
            ) {
                return false;
            }
            continue;
        }

        if (effect.type === 'TAKE_FROM_STACK') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const cardId = chosenIds[0];
            if (!cardId) return false;
            if (!takeStackedCardToHand(G, source, cardId, ownerId)) {
                return false;
            }
            continue;
        }

        if (effect.type === 'PLAY_FROM_CARD_STACK') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const cardId = chosenIds[0];
            if (!cardId) return false;
            const cardToPlay =
                getCardsStackedOnHost(source, effect.target).find(
                    (c) => c.instanceId === cardId || c.id === cardId
                ) || null;
            if (!cardToPlay) return false;
            if (
                playStackedMinionFromCard(G, source, cardToPlay, ownerId) ===
                null
            ) {
                return false;
            }
            continue;
        }

        if (effect.type === 'PLAY_FROM_HAND') {
            // Site : le joueur qui active joue depuis SA main (pas le FP par défaut).
            const ownerId =
                (source.kind === 'SITE' || source.type === 'SITE') &&
                actingPlayerId
                    ? actingPlayerId
                    : abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const cardId = chosenIds[0];
            if (!cardId) return false;
            const playPhase = playPhaseForAbility(G, ownerId, ability);
            const playOpts = {
                ignoreDeadPileUniqueness: Boolean(effect.ignoreDeadPile),
            };
            const attachHost =
                effect.attachTo === 'SELF' ? source : null;
            const candidates = getHandPlayCandidates(
                G,
                ownerId,
                effect.target,
                playPhase,
                effect.twilightReduce || 0,
                playOpts,
                attachHost
            );
            if (
                !candidates.some(
                    (c) => c.instanceId === cardId || c.id === cardId
                )
            ) {
                return false;
            }
            const played = playCardFromHand(
                G,
                ownerId,
                cardId,
                effect.target,
                playPhase,
                effect.twilightReduce || 0,
                playOpts,
                attachHost
            );
            if (!played) return false;
            afterCardPlayed(G, played, {
                playerId: ownerId,
                phase: playPhase,
            });
            continue;
        }

        if (effect.type === 'PLAY_FROM_DECK_OR_DISCARD') {
            const ownerId =
                (source.kind === 'SITE' || source.type === 'SITE') &&
                actingPlayerId
                    ? actingPlayerId
                    : abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const cardId = chosenIds[0];
            if (!cardId) return false;
            const playPhase = playPhaseForAbility(G, ownerId, ability);
            let attachHost: CardState | null =
                effect.attachTo === 'SELF' ? source : null;
            if (!attachHost && chosenIds[1]) {
                attachHost =
                    (findTargetCard(G, chosenIds[1]) as CardState | null) ||
                    null;
            }
            const hostFilter = Array.isArray(effect.attachTo)
                ? effect.attachTo
                : null;
            if (
                attachHost &&
                hostFilter &&
                !cardMatchesTarget(attachHost, hostFilter)
            ) {
                return false;
            }
            const from = effect.from || 'DECK_OR_DISCARD';
            const candidates = getDeckOrDiscardPlayCandidates(
                G,
                ownerId,
                effect.target,
                playPhase,
                effect.attachTo === 'SELF' ? source : attachHost,
                from,
                hostFilter,
                effect.twilightReduce || 0
            );
            const candidate = candidates.find(
                (c) => c.instanceId === cardId || c.id === cardId
            );
            if (!candidate) {
                return false;
            }

            // Événement : même cycle que playCard (coût crépuscule → effet →
            // défausse). playCardFromDeckOrDiscard ne gère que les permanents.
            if (candidate.type === 'EVENT') {
                const found = findInDeckOrDiscard(G, ownerId, cardId);
                if (!found) return false;
                if (from === 'DECK' && found.source !== 'DECK') return false;
                if (from === 'DISCARD' && found.source !== 'DISCARD') {
                    return false;
                }
                const player = G.players[ownerId];
                if (!player) return false;

                let removed: CardState | undefined;
                if (found.source === 'DECK') {
                    [removed] = player.deck!.splice(found.index, 1);
                } else if (found.source === 'DISCARD') {
                    [removed] = player.discard!.splice(found.index, 1);
                } else {
                    return false;
                }
                if (!removed) return false;

                const restore = () => {
                    if (found.source === 'DECK') {
                        player.deck!.splice(found.index, 0, removed!);
                    } else {
                        player.discard!.splice(found.index, 0, removed!);
                    }
                };

                const fpId = G.fpPlayerId || '0';
                const isFP = ownerId === fpId;
                const twilight = Number(removed.twilightCost) || 0;
                if (isFP) {
                    G.twilightPool = (G.twilightPool || 0) + twilight;
                } else {
                    if ((G.twilightPool || 0) < twilight) {
                        restore();
                        return false;
                    }
                    G.twilightPool = (G.twilightPool || 0) - twilight;
                }

                const eventTargets = chosenIds.slice(1);
                const targetArg =
                    eventTargets.length === 0
                        ? undefined
                        : eventTargets.length === 1
                          ? eventTargets[0]
                          : eventTargets;
                if (!applyEventAbility(G, removed, playPhase, targetArg)) {
                    restore();
                    if (isFP) G.twilightPool -= twilight;
                    else G.twilightPool = (G.twilightPool || 0) + twilight;
                    return false;
                }

                placeCardIntoDiscardPile(G, ownerId, removed);
                shufflePlayerDeck(G, ownerId);
                afterCardPlayed(G, removed, {
                    playerId: ownerId,
                    phase: playPhase,
                    skipWhenPlayed: true,
                });
                continue;
            }

            const played = playCardFromDeckOrDiscard(
                G,
                ownerId,
                cardId,
                effect.target,
                playPhase,
                attachHost,
                from,
                effect.twilightReduce || 0,
                hostFilter
            );
            if (!played) return false;
            afterCardPlayed(G, played, {
                playerId: ownerId,
                phase: playPhase,
            });
            continue;
        }

        if (effect.type === 'TAKE_FROM_DISCARD') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const player = G.players[ownerId];
            if (!player?.discard) return false;
            const cardId = chosenIds[0];
            if (!cardId) return false;
            const idx = player.discard.findIndex(
                (c) =>
                    c &&
                    (c.instanceId === cardId || c.id === cardId) &&
                    cardMatchesTarget(c, effect.target)
            );
            if (idx < 0) return false;
            const [taken] = player.discard.splice(idx, 1);
            if (!taken) return false;
            addCardToPlayerHand(G, ownerId, taken);
            continue;
        }

        if (effect.type === 'PLACE_FROM_DISCARD_ON_DECK') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const player = G.players[ownerId];
            if (!player?.discard) return false;
            const cardId = effect.lastPlayed
                ? G.lastPlayedCardId
                : chosenIds[0];
            if (!cardId) return false;
            const idx = player.discard.findIndex(
                (c) =>
                    c &&
                    (c.instanceId === cardId || c.id === cardId) &&
                    cardMatchesTarget(c, effect.target)
            );
            if (idx < 0) return false;
            const [taken] = player.discard.splice(idx, 1);
            if (!taken) return false;
            if (!player.deck) player.deck = [];
            if (effect.position === 'TOP') {
                player.deck.unshift(taken);
            } else {
                player.deck.push(taken);
                if (effect.position === 'SHUFFLE') {
                    shufflePlayerDeck(G, ownerId);
                }
            }
            continue;
        }

        if (effect.type === 'PUT_FROM_HAND_UNDER_DECK') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const player = G.players[ownerId];
            if (!player?.hand) return false;
            const cardId = chosenIds[0];
            if (!cardId) return false;
            const idx = player.hand.findIndex(
                (c) =>
                    c &&
                    (c.instanceId === cardId || c.id === cardId) &&
                    cardMatchesTarget(c, effect.target)
            );
            if (idx < 0) return false;
            const [taken] = player.hand.splice(idx, 1);
            if (!taken) return false;
            if (!player.deck) player.deck = [];
            player.deck.push(taken);
            setStatus(G, 'REVEALED_UNDER_DECK', {
                names:
                    taken.i18n?.fr?.title || taken.title || taken.id,
                count: 1,
            });
            continue;
        }

        if (effect.type === 'KILL') {
            let targets = resolveCostTarget(G, source, effect.target);
            if (chosenIds[0]) {
                targets = targets.filter(
                    (c) =>
                        c.instanceId === chosenIds[0] || c.id === chosenIds[0]
                );
            }
            if (targets.length === 0) return false;
            for (const card of targets) {
                // Anim de mort (pendingDeadCardIds) — pas de retrait immédiat.
                if (!applyKillAndCheckDeath(G, card)) return false;
            }
            continue;
        }

        if (effect.type === 'TRANSFER_NAMED_CARD') {
            if (
                !applyTransferNamedCard(
                    G,
                    source,
                    effect.cardTitle,
                    effect.from,
                    effect.attachTo,
                    Boolean(effect.limitOnePerCharacter)
                )
            ) {
                return false;
            }
            continue;
        }

        if (effect.type === 'TRANSFER_SELF') {
            if (
                !applyTransferSelf(
                    G,
                    source,
                    effect.from,
                    effect.attachTo,
                    effect.skirmishingWith,
                    effect.attachTarget,
                    Boolean(effect.limitOnePerCharacter),
                    chosenIds[0]
                )
            ) {
                return false;
            }
            continue;
        }

        if (effect.type === 'REVEAL_OPPONENT_TOP') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const opponentId =
                ownerId === (G.fpPlayerId || '0')
                    ? Object.keys(G.players).find((id) => id !== ownerId)
                    : G.fpPlayerId || '0';
            if (!opponentId) return false;
            const opp = G.players[opponentId];
            if (!opp?.deck?.length) return false;
            const n = Math.min(effect.count || 0, opp.deck.length);
            if (n <= 0) return false;
            const revealed = opp.deck.slice(0, n);
            const sourceId = source.instanceId || source.id;
            if (!sourceId) return false;
            G.pendingReveal = {
                zone: 'DECK_TOP',
                viewerId: ownerId,
                subjectPlayerId: opponentId,
                playerId: ownerId,
                opponentId,
                sourceInstanceId: sourceId,
                abilityId: ability.id,
                cardIds: revealed.map((c) => c.instanceId || c.id),
                ...(chosenIds[0] ? { conditionId: chosenIds[0] } : {}),
                ...(effect.perShadowCard
                    ? { perShadowCard: effect.perShadowCard }
                    : {}),
                ...(effect.perFreePeoplesCard
                    ? { perFreePeoplesCard: effect.perFreePeoplesCard }
                    : {}),
            };
            setStatus(G, 'REVEAL_CONFIRM');
            continue;
        }

        if (effect.type === 'REVEAL_OWN_TOP') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const deck = G.players[ownerId]?.deck;
            if (!deck?.length) return false;
            const n = Math.min(effect.count || 0, deck.length);
            if (n <= 0) return false;
            const revealed = deck.slice(0, n);
            const sourceId = source.instanceId || source.id;
            if (!sourceId) return false;
            G.pendingReveal = {
                zone: 'DECK_TOP',
                viewerId: ownerId,
                subjectPlayerId: ownerId,
                playerId: ownerId,
                opponentId: ownerId,
                sourceInstanceId: sourceId,
                abilityId: ability.id,
                cardIds: revealed.map((c) => c.instanceId || c.id),
                keepOnTop: Boolean(effect.keepOnTop),
                ...(effect.ifCulture && effect.thenKeyword
                    ? {
                          thenIfCulture: {
                              culture: effect.ifCulture,
                              keyword: effect.thenKeyword.keyword,
                              expiresAtPhase:
                                  effect.thenKeyword.expiresAtPhase,
                          },
                      }
                    : {}),
            };
            setStatus(G, 'REVEAL_OWN_CONFIRM');
            continue;
        }

        if (effect.type === 'REVEAL_OWN_UNTIL') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const player = G.players[ownerId];
            if (!player) return false;
            if (!player.deck) player.deck = [];
            const revealed: CardState[] = [];
            for (const card of player.deck) {
                if (!card) continue;
                revealed.push(card);
                if (card.kind === effect.untilKind) break;
            }
            const sourceId = source.instanceId || source.id;
            if (!sourceId) return false;
            if (revealed.length === 0) {
                continue;
            }
            G.pendingReveal = {
                zone: 'DECK_TOP',
                viewerId: ownerId,
                subjectPlayerId: ownerId,
                playerId: ownerId,
                opponentId: ownerId,
                sourceInstanceId: sourceId,
                abilityId: ability.id,
                cardIds: revealed.map((c) => c.instanceId || c.id),
                keepOnTop: true,
                thenAddTempStat: {
                    target: effect.target,
                    valuePerCard: effect.strengthPerCard,
                    expiresAtPhase: effect.expiresAtPhase,
                    sourceTitle:
                        source.i18n?.fr?.title || source.title,
                    sourceCardId: sourceId,
                    abilityId: ability.id,
                },
                placeBottomAnyOrder: Boolean(effect.placeBottomAnyOrder),
            };
            setStatus(G, 'REVEAL_OWN_CONFIRM');
            continue;
        }

        if (effect.type === 'REVEAL_HAND') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const opponentId =
                ownerId === (G.fpPlayerId || '0')
                    ? Object.keys(G.players).find((id) => id !== ownerId)
                    : G.fpPlayerId || '0';
            if (!opponentId) return false;
            const subjectPlayerId =
                effect.whose === 'OPPONENT' ? opponentId : ownerId;
            const viewerId =
                effect.whose === 'OPPONENT' ? ownerId : opponentId;
            const subject = G.players[subjectPlayerId];
            if (!subject) return false;
            const sourceId = source.instanceId || source.id;
            if (!sourceId) return false;
            const hand = [...(subject.hand || [])];
            let picked = hand;
            if (effect.countEqualToBurdens) {
                const burdens =
                    G.players[G.fpPlayerId || '0']?.burdens || 0;
                const count = Math.max(0, Math.min(burdens, hand.length));
                if (effect.random) {
                    // Fisher–Yates partiel
                    for (let i = hand.length - 1; i > 0; i -= 1) {
                        const j = Math.floor(Math.random() * (i + 1));
                        const tmp = hand[i]!;
                        hand[i] = hand[j]!;
                        hand[j] = tmp;
                    }
                    picked = hand.slice(0, count);
                } else {
                    picked = hand.slice(0, count);
                }
            } else if (effect.random && hand.length > 1) {
                for (let i = hand.length - 1; i > 0; i -= 1) {
                    const j = Math.floor(Math.random() * (i + 1));
                    const tmp = hand[i]!;
                    hand[i] = hand[j]!;
                    hand[j] = tmp;
                }
                picked = hand;
            }
            const cardIds = picked
                .map((c) => c.instanceId || c.id)
                .filter(Boolean) as string[];
            if (cardIds.length === 0) {
                setStatus(G, 'NO_CARDS_REVEALED');
                continue;
            }
            G.pendingReveal = {
                zone: 'HAND',
                viewerId,
                subjectPlayerId,
                playerId: viewerId,
                opponentId: subjectPlayerId,
                sourceInstanceId: sourceId,
                abilityId: ability.id,
                cardIds,
                ...(effect.aftermath
                    ? { aftermath: effect.aftermath }
                    : {}),
            };
            const mayDiscard = Boolean(effect.aftermath?.mayDiscardOne);
            if (mayDiscard) {
                setStatus(G, 'REVEAL_MAY_DISCARD');
            } else {
                setStatus(G, 'REVEAL_OPPONENT_HAND');
            }
            continue;
        }

        if (effect.type === 'SEARCH_DECK_TO_DISCARD') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const cardId = chosenIds[0];
            if (!cardId) return false;
            if (
                !searchDeckCardToDiscard(
                    G,
                    ownerId,
                    cardId,
                    effect.target
                )
            ) {
                return false;
            }
            continue;
        }

        if (effect.type === 'PLAY_FROM_STACK') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;

            let cardToPlay: CardState = source;
            if (Array.isArray(effect.target)) {
                const minionId = chosenIds[0];
                if (!minionId) return false;
                const picked = findTargetCard(G, minionId) as CardState | null;
                if (!picked || picked.type !== 'MINION') return false;
                if (!cardMatchesTarget(picked, effect.target)) return false;
                cardToPlay = picked;
            }

            const paid = playStackedMinion(
                G,
                cardToPlay,
                ownerId,
                effect.twilightReduce || 0,
                getWhileTwilightCostModifier(G, cardToPlay)
            );
            if (paid === null) return false;
            for (const grant of effect.grantsTempKeywords || []) {
                if (!cardToPlay.tempKeywords) cardToPlay.tempKeywords = [];
                cardToPlay.tempKeywords.push({
                    keyword: grant.keyword,
                    expiresAtPhase: grant.expiresAtPhase,
                });
            }
            for (const grant of effect.grantsTempStats || []) {
                if (!G.tempModifiers) G.tempModifiers = [];
                const targetCardId = cardToPlay.instanceId || cardToPlay.id;
                G.tempModifiers.push({
                    id: `${ability.id}:stack-play:${G.tempModifiers.length}`,
                    sourceCardTitle: source.i18n?.fr?.title || source.title,
                    sourceCardId: source.instanceId || source.id,
                    targetCardId,
                    stat: grant.stat,
                    value: grant.value,
                    scope: expiryToScope(grant.expiresAtPhase),
                    expiresAtPhase: grant.expiresAtPhase,
                });
            }
            continue;
        }

        if (effect.type === 'PUT_HAND_UNDER_DECK') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const player = G.players[ownerId];
            if (!player) return false;
            if (!player.deck) player.deck = [];
            if (!player.hand) player.hand = [];
            const kind = effect.kind;
            const moved: CardState[] = [];
            player.hand = player.hand.filter((card) => {
                if (!card || card.kind !== kind) return true;
                moved.push(card);
                return false;
            });
            if (moved.length > 0) {
                player.deck.push(...moved);
                const names = moved
                    .map(
                        (c) =>
                            c.i18n?.fr?.title ||
                            c.title ||
                            c.id
                    )
                    .join(', ');
                setStatus(G, 'REVEALED_UNDER_DECK', {
                    names,
                    count: moved.length,
                });
            } else {
                setStatus(G, 'REVEALED_NO_SHADOW');
            }
            continue;
        }

        if (effect.type === 'DISCARD_FROM_HAND') {
            const ownerId = discardFromHandOwnerId(G, source, effect);
            if (!ownerId) return false;
            const need = effect.count || 0;
            if (effect.atRandom) {
                const hand = G.players[ownerId]?.hand || [];
                if (hand.length < need) return false;
                const pool = [...hand];
                const ids: string[] = [];
                for (let i = 0; i < need; i += 1) {
                    const idx = Math.floor(Math.random() * pool.length);
                    const card = pool.splice(idx, 1)[0];
                    if (!card) return false;
                    ids.push(card.instanceId || card.id);
                }
                if (!discardCardsFromHand(G, ownerId, ids)) return false;
                continue;
            }
            if (discardedHandIds === undefined) return false;
            const ids = discardedHandIds;
            if (effect.upTo) {
                if (ids.length > need) return false;
            } else if (ids.length !== need) {
                return false;
            }
            if (effect.filters && effect.filters.length > 0) {
                const hand = G.players[ownerId]?.hand || [];
                const allMatch = ids.every((id) => {
                    const card = hand.find(
                        (c) => c && (c.instanceId === id || c.id === id)
                    );
                    return Boolean(
                        card && cardMatchesTarget(card, effect.filters!)
                    );
                });
                if (!allMatch) return false;
            }
            if (ids.length > 0 && !discardCardsFromHand(G, ownerId, ids)) {
                return false;
            }
            continue;
        }

        if (effect.type === 'REMOVE_TWILIGHT') {
            const count = effect.countFromSpot
                ? countFromSpotCost(G, source, ability)
                : effect.count || 0;
            G.twilightPool = Math.max(0, (G.twilightPool || 0) - count);
            continue;
        }

        if (effect.type === 'REMOVE_BURDENS') {
            if (areBurdenRemovalsForbidden(G)) return false;
            const fpId = G.fpPlayerId || '0';
            const fpPlayer = G.players[fpId];
            if (!fpPlayer) return false;
            const count = effect.countFromSpot
                ? countFromSpotCost(G, source, ability)
                : effect.count || 0;
            fpPlayer.burdens = Math.max(0, (fpPlayer.burdens || 0) - count);
            continue;
        }

        if (effect.type === 'REMOVE_THREATS') {
            if (areThreatRemovalsForbiddenForFpCard(G, source)) return false;
            addThreats(G, -(effect.count || 0));
            continue;
        }

        if (effect.type === 'DISCARD_TOP_OF_DECK') {
            const fpId = G.fpPlayerId || '0';
            const shadowId = fpId === '0' ? '1' : '0';
            const ownerId = abilityOwnerPlayerId(G, source);
            let playerId: string | undefined;
            if (effect.whose === 'FREE_PEOPLES') playerId = fpId;
            else if (effect.whose === 'SHADOW') playerId = shadowId;
            else if (effect.whose === 'OWNER') playerId = ownerId || undefined;
            else if (effect.whose === 'OPPONENT') {
                playerId = ownerId === fpId ? shadowId : fpId;
            }
            if (!playerId) return false;
            const player = G.players[playerId];
            if (!player) return false;
            if (!player.deck) player.deck = [];
            let need = effect.count || 0;
            if (effect.perSpot) {
                need *= resolveCostTarget(
                    G,
                    source,
                    effect.perSpot.target
                ).filter((c) => !c.isDead).length;
            }
            if (need <= 0) continue;
            let shadowDiscarded = 0;
            for (let i = 0; i < need; i += 1) {
                const card = player.deck.shift();
                if (!card) break;
                if (card.kind === 'SHADOW') shadowDiscarded += 1;
                placeCardIntoDiscardPile(G, playerId, card);
            }
            if (
                effect.addBurdenPerShadowDiscarded &&
                shadowDiscarded > 0
            ) {
                const fp = G.players[fpId];
                if (fp) {
                    fp.burdens = (fp.burdens || 0) + shadowDiscarded;
                }
            }
            continue;
        }

        if (effect.type === 'ADD_THREATS') {
            if (effect.fpMayPrevent?.woundRingBearer) {
                if (
                    !requestAddThreats(
                        G,
                        effect.count || 0,
                        effect.fpMayPrevent
                    )
                ) {
                    return false;
                }
            } else {
                addThreats(G, effect.count || 0);
            }
            continue;
        }

        if (effect.type === 'ADD_BURDENS') {
            const fpId = G.fpPlayerId || '0';
            const fp = G.players[fpId];
            if (!fp) return false;
            const n = effect.count || 0;
            if (n > 0) {
                // Fardeaux causés par une carte Ombre → fenêtre Tolman.
                if (source.kind === 'SHADOW') {
                    requestAddBurdens(G, n, { byShadowCard: true });
                } else {
                    fp.burdens = (fp.burdens || 0) + n;
                }
            }
            continue;
        }

        if (effect.type === 'CHOOSE_ONE') {
            const sourceId = source.instanceId || source.id;
            if (!sourceId || G.pendingForcedChoice) return false;
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const fpId = G.fpPlayerId || '0';
            const shadowId = fpId === '0' ? '1' : '0';
            let chooserId = ownerId;
            if (effect.chooser === 'FREE_PEOPLE') {
                chooserId = fpId;
            } else if (effect.chooser === 'OPPONENT') {
                chooserId = ownerId === fpId ? shadowId : fpId;
            }

            const legalOptions = effect.options.filter((option) => {
                if (!chooseOneOptionMeetsVitalityGate(G, source, option)) {
                    return false;
                }
                if (
                    option.requiresAtSiteKeyword &&
                    !isAtSiteWithKeyword(G, option.requiresAtSiteKeyword)
                ) {
                    return false;
                }
                for (const optEffect of option.effects) {
                    if (
                        optEffect.type === 'DISCARD_FROM_HAND' &&
                        !optEffect.upTo &&
                        !optEffect.atRandom &&
                        countDiscardableHandCards(G, source, optEffect) <
                            (optEffect.count || 0)
                    ) {
                        return false;
                    }
                    if (optEffect.type === 'CANCEL_SKIRMISH') {
                        if (
                            !findSkirmishToCancel(
                                G,
                                source,
                                optEffect.involving,
                                {
                                    requiresFierce: optEffect.requiresFierce,
                                }
                            )
                        ) {
                            return false;
                        }
                    }
                    if (optEffect.type === 'HEAL') {
                        if (areHealsForbidden(G)) return false;
                        const targets = resolveCostTarget(
                            G,
                            source,
                            optEffect.target
                        ).filter(
                            (card) =>
                                !card.isDead && (card.wounds || 0) > 0
                        );
                        if (targets.length === 0) return false;
                    }
                    // Wrathful Hillman… : retirer N crépuscule seulement si
                    // le pool le permet (sinon l’autre option reste seule).
                    if (optEffect.type === 'REMOVE_TWILIGHT') {
                        const need = optEffect.countFromSpot
                            ? countFromSpotCost(G, source, ability)
                            : optEffect.count || 0;
                        if ((G.twilightPool || 0) < need) return false;
                    }
                    if (optEffect.type === 'REMOVE_BURDENS') {
                        if (areBurdenRemovalsForbidden(G)) return false;
                        const need = optEffect.countFromSpot
                            ? countFromSpotCost(G, source, ability)
                            : optEffect.count || 0;
                        const fpId = G.fpPlayerId || '0';
                        if ((G.players[fpId]?.burdens || 0) < need) {
                            return false;
                        }
                    }
                    if (
                        optEffect.type === 'ADD_TEMP_STAT' &&
                        Array.isArray(optEffect.target) &&
                        !optEffect.all
                    ) {
                        const targets = resolveCostTarget(
                            G,
                            source,
                            optEffect.target
                        ).filter((card) => card && !card.isDead);
                        if (targets.length === 0) return false;
                    }
                }
                return true;
            });
            if (legalOptions.length === 0) return false;

            // Une seule option légale → auto, sauf si c’est une défausse en jeu
            // (Homme Courroucé : crépuscule insuffisant → le joueur confirme
            // quand même la défausse, pas d’auto-résolution silencieuse).
            if (legalOptions.length === 1) {
                const only = legalOptions[0]!;
                // Défausse en jeu / choix de cartes de main : le joueur
                // confirme (et désigne) via le toaster.
                const needsPlayerPick = only.effects.some(
                    (e) =>
                        e.type === 'DISCARD' ||
                        (e.type === 'DISCARD_FROM_HAND' &&
                            !e.atRandom &&
                            discardedHandIds === undefined)
                );
                // Seul « Passer » reste (No Worse for Wear hors résidence…).
                if (only.effects.length === 0) continue;
                if (!needsPlayerPick) {
                    const nested: Ability = {
                        ...ability,
                        effects: only.effects,
                    };
                    if (
                        !applyAbilityEffect(
                            G,
                            source,
                            nested,
                            chosenTargetId,
                            discardedHandIds,
                            costTargetId,
                            actingPlayerId
                        )
                    ) {
                        return false;
                    }
                    continue;
                }
            }

            const storedTarget = chosenIds[0];
            G.pendingForcedChoice = {
                playerId: chooserId,
                sourceInstanceId: sourceId,
                abilityId: ability.id,
                title: effect.title || 'CHOIX FORCÉ',
                message:
                    effect.message ||
                    G.statusMessage ||
                    '',
                options: legalOptions.map((o) => ({
                    label: o.label,
                    effects: o.effects,
                })),
                ...(storedTarget
                    ? { effectChosenTargetId: storedTarget }
                    : {}),
            };
            if (effect.message) {
                setRawStatus(G, effect.message);
            } else {
                setStatus(
                    G,
                    chooserId === fpId
                        ? 'FP_MUST_CHOOSE_OPTION'
                        : 'SHADOW_MUST_CHOOSE_OPTION',
                    effect.title ? { title: effect.title } : {}
                );
            }
            continue;
        }

        if (effect.type === 'PLAY_NEXT_SITE') {
            if (effect.from !== 'SITES_DECK') return false;
            const ownerId = playNextSiteDeckPlayerId(
                G,
                source,
                actingPlayerId
            );
            if (!ownerId) return false;
            const siteId = chosenIds[0];
            if (!siteId) return false;
            if (!canPlayNextSiteFromDeck(G, ownerId)) return false;
            if (!playNextSiteFromDeck(G, ownerId, siteId)) return false;
            continue;
        }

        if (effect.type === 'RETURN_TO_HAND') {
            let target: CardState | null = null;
            // Rush of Steeds… : renvoyer la source de la capacité en cours.
            if (effect.target === 'PENDING_ABILITY_SOURCE') {
                const pending = G.pendingEvent;
                if (pending?.type !== 'ABOUT_TO_USE_ABILITY') return false;
                target = findTargetCard(
                    G,
                    pending.sourceInstanceId
                ) as CardState | null;
            } else if (effect.target === 'SELF') {
                target = source;
            } else if (effect.target === 'COST_TARGET') {
                const costPick = costIds[0] || chosenIds[0];
                if (!costPick) return false;
                target = findTargetCard(G, costPick) as CardState | null;
            } else {
                const pick = chosenIds[0];
                target = resolveAbilityTarget(
                    G,
                    source,
                    effect.target,
                    pick
                );
            }
            if (!target) return false;
            if (!returnCardToOwnerHand(G, target)) return false;
            continue;
        }

        if (effect.type === 'FORBID_ASSIGN') {
            const pick = chosenIds[0];
            const target = resolveAbilityTarget(
                G,
                source,
                effect.target,
                pick
            );
            if (!target) return false;
            target.forbidAssignUntil = effect.expiresAtPhase;
            continue;
        }

        if (effect.type === 'FORBID_WOUNDS' && effect.expiresAtPhase) {
            const pick = chosenIds[0];
            const target = resolveAbilityTarget(
                G,
                source,
                effect.target,
                pick
            );
            if (!target) return false;
            target.forbidWoundsUntil = effect.expiresAtPhase;
            continue;
        }

        if (effect.type === 'FORCE_ASSIGN') {
            let minion: CardState | null = null;
            if (effect.minion === 'SELF') {
                minion = source;
            } else if (effect.minion === 'COST_TARGET') {
                const costId = costIds[0];
                if (!costId) return false;
                minion = findTargetCard(G, costId) as CardState | null;
            } else if (Array.isArray(effect.minion)) {
                minion = resolveAbilityTarget(
                    G,
                    source,
                    effect.minion,
                    chosenIds[0]
                );
            }
            if (!minion || minion.type !== 'MINION') return false;
            if (
                minion.cannotBeAssignedToSkirmish &&
                !minion.suppressCharacterPlayRestrictionsUntil
            ) {
                return false;
            }

            let companion: CardState | null = null;
            if (effect.companion === 'BEARER') {
                companion = findBearer(G, source);
            } else {
                const companionPick = chosenIds[0];
                if (companionPick) {
                    companion = resolveAbilityTarget(
                        G,
                        source,
                        effect.companion,
                        companionPick
                    );
                } else if (Array.isArray(effect.companion)) {
                    // Porteur unique (Southron Commander…) : pas de clic.
                    const matches = resolveCostTarget(
                        G,
                        source,
                        effect.companion
                    ).filter(
                        (c) =>
                            c &&
                            !c.isDead &&
                            c.type === 'COMPANION'
                    );
                    if (matches.length === 1) companion = matches[0]!;
                }
            }
            if (!companion || companion.type !== 'COMPANION') return false;
            if (
                effect.excludeRingBearer &&
                isRingBearerCard(companion)
            ) {
                return false;
            }
            if (!requestForceAssign(G, minion, companion, effect.fpMayPrevent)) {
                return false;
            }
            continue;
        }

        if (effect.type === 'RETURN_ATTACHMENTS_TO_HAND') {
            let host: CardState | null = null;
            if (effect.host === 'COST_TARGET') {
                const costId = costIds[0] || chosenIds[0];
                if (!costId) return false;
                host = findTargetCard(G, costId) as CardState | null;
            } else if (effect.host === 'BEARER') {
                host = findBearer(G, source);
            } else if (effect.host === 'SELF') {
                host = source;
            } else {
                host = resolveAbilityTarget(
                    G,
                    source,
                    effect.host,
                    chosenIds[0]
                );
            }
            if (!host) return false;
            const atts = [...(host.attachments || [])].filter(Boolean);
            for (const att of atts) {
                if (!att) continue;
                if (
                    effect.filter &&
                    !cardMatchesTarget(att, effect.filter)
                ) {
                    continue;
                }
                if (!returnCardToOwnerHand(G, att)) return false;
            }
            continue;
        }

        if (effect.type === 'WOUND' && effect.involving) {
            let fighters: CardState[] = [];
            if (effect.involving === 'COST_TARGET') {
                const costPick = costIds[0] || chosenIds[0];
                if (!costPick) return false;
                const costCard = findTargetCard(
                    G,
                    costPick
                ) as CardState | null;
                if (!costCard) return false;
                fighters = [costCard];
            } else {
                fighters = resolveCostTarget(G, source, effect.involving);
            }
            const opponents: CardState[] = [];
            for (const fighter of fighters) {
                for (const opp of resolveSkirmishingOpponents(G, fighter)) {
                    if (
                        effect.match &&
                        !cardMatchesTarget(opp, effect.match)
                    ) {
                        continue;
                    }
                    if (
                        !opponents.some(
                            (o) =>
                                (o.instanceId || o.id) ===
                                (opp.instanceId || opp.id)
                        )
                    ) {
                        opponents.push(opp);
                    }
                }
            }
            // COST_TARGET : l’id affaibli n’est jamais la cible de blessure.
            // - costIds renseigné → effet = autre id (s’il y en a).
            // - sinon chosenIds[0] EST le coût (playCard(index, costId)) →
            //   pas une cible d’effet ; adversaire unique auto.
            const effectPick =
                effect.involving === 'COST_TARGET'
                    ? costIds.length > 0
                        ? chosenIds.find((id) => !costIds.includes(id))
                        : undefined
                    : chosenIds[0];
            const target = effectPick
                ? opponents.find(
                      (c) => c.instanceId === effectPick || c.id === effectPick
                  ) || null
                : opponents.length === 1
                  ? opponents[0]
                  : null;
            if (!target) return false;
            if (!canCardTakeWound(G, target)) return false;
            let count = effect.count || 1;
            if (
                effect.countIfCulture &&
                target.culture === effect.countIfCulture.culture
            ) {
                count = effect.countIfCulture.count;
            }
            requestWounds(G, target, count);
            continue;
        }

        if (effect.type === 'REINFORCE_CULTURE_TOKEN') {
            // Site (Morannon) : le joueur qui active, pas le propriétaire du site.
            const ownerId =
                actingPlayerId || abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const count = effect.count || 1;
            const candidates = getReinforceCandidates(
                G,
                ownerId,
                effect.culture
            );
            // Aucun candidat : reinforce inerte (CR) — succès sans placer.
            if (candidates.length === 0) continue;
            // Une seule cible : pas de désignation obligatoire (toaster site).
            if (chosenIds.length === 0 && candidates.length === 1) {
                const placed = applyReinforce(
                    G,
                    ownerId,
                    effect.culture,
                    count
                );
                if (placed < count) return false;
                continue;
            }
            if (chosenIds.length === 0) {
                return false;
            }
            const placed = applyReinforce(
                G,
                ownerId,
                effect.culture,
                count,
                chosenIds
            );
            if (placed < count) return false;
            continue;
        }

        if (effect.type === 'CANCEL_SKIRMISH') {
            let involvingSource = source;
            let involving = effect.involving;
            if (involving === 'COST_TARGET') {
                const costPick = costIds[0] || chosenIds[0];
                if (!costPick) return false;
                const costCard = findTargetCard(G, costPick) as CardState | null;
                if (!costCard) return false;
                involvingSource = costCard;
                involving = 'SELF';
            }
            const skirmish = findSkirmishToCancel(
                G,
                involvingSource,
                involving,
                {
                    requiresFierce: effect.requiresFierce,
                    requiresMinionStrengthLessThanCompanionResistance:
                        effect.requiresMinionStrengthLessThanCompanionResistance,
                }
            );
            if (!skirmish) return false;
            if (
                !requestCancelSkirmish(
                    G,
                    skirmish.id,
                    effect.shadowMayPrevent
                )
            ) {
                return false;
            }
            continue;
        }

        if (effect.type === 'WEAR_RING') {
            if (G.wearingTheOneRing) return false;
            G.wearingTheOneRing = {
                expiresAtPhase: effect.expiresAtPhase,
                replaceWoundWithBurdens: effect.replaceWoundWithBurdens,
                ...(effect.onlyInSkirmish
                    ? { onlyInSkirmish: true }
                    : {}),
                ...(effect.strengthBonus
                    ? { strengthBonus: effect.strengthBonus }
                    : {}),
            };
            // Réponses « puts on The One Ring » (Uruk Spy…) après l’événement courant.
            G.pendingPutsOnTheOneRing = true;
            continue;
        }

        if (effect.type === 'DISCARD_ALL') {
            if (effect.skirmishingWith) {
                const involving = resolveCostTarget(
                    G,
                    source,
                    effect.skirmishingWith
                ).filter((card) => {
                    const id = card.instanceId || card.id;
                    if (!id) return false;
                    return (G.skirmishes || []).some((sk) => {
                        if (sk.resolved) return false;
                        if (sk.companionId === id) return true;
                        const mids =
                            sk.minionIds ||
                            (sk.minionId ? [sk.minionId] : []);
                        return mids.includes(id);
                    });
                });
                const toDiscard: CardState[] = [];
                for (const host of involving) {
                    const hostId = host.instanceId || host.id;
                    if (!hostId) continue;
                    const sk = (G.skirmishes || []).find((s) => {
                        if (s.resolved) return false;
                        if (s.companionId === hostId) return true;
                        const mids =
                            s.minionIds ||
                            (s.minionId ? [s.minionId] : []);
                        return mids.includes(hostId);
                    });
                    if (!sk) continue;
                    const mids =
                        sk.minionIds ||
                        (sk.minionId ? [sk.minionId] : []);
                    for (const mid of mids) {
                        const minion = (G.battlefield || []).find(
                            (c) =>
                                c &&
                                !c.isDead &&
                                (c.instanceId === mid || c.id === mid)
                        );
                        if (!minion) continue;
                        if (
                            effect.target === 'SKIRMISHING' ||
                            (Array.isArray(effect.target) &&
                                cardMatchesTarget(minion, effect.target))
                        ) {
                            toDiscard.push(minion);
                        }
                    }
                }
                for (const card of toDiscard) {
                    requestDiscardFromPlay(G, card, {
                        byShadowCard: source.kind === 'SHADOW',
                    });
                }
                if (effect.thenDeadPileMatching) {
                    for (const card of involving) {
                        if (
                            cardMatchesTarget(
                                card,
                                effect.thenDeadPileMatching
                            )
                        ) {
                            placeCardInDeadPile(G, card);
                        }
                    }
                }
                continue;
            }
            const matches =
                effect.target === 'SKIRMISHING'
                    ? resolveCostTarget(G, source, 'SKIRMISHING')
                    : resolveCostTarget(G, source, effect.target);
            for (const card of [...matches]) {
                requestDiscardFromPlay(G, card, {
                    byShadowCard: source.kind === 'SHADOW',
                });
            }
            continue;
        }

        if (
            effect.type === 'EXERT' &&
            effect.all &&
            (effect.target === 'SKIRMISHING' || Array.isArray(effect.target))
        ) {
            const matches = resolveCostTarget(G, source, effect.target);
            const times = effect.count || 1;
            for (const card of matches) {
                for (let i = 0; i < times; i++) {
                    applyExert(G, card);
                }
            }
            continue;
        }

        if (
            effect.type === 'SUPPRESS_KEYWORD' &&
            effect.all &&
            (effect.target === 'SKIRMISHING' || Array.isArray(effect.target))
        ) {
            const matches = resolveCostTarget(G, source, effect.target).filter(
                (card) => card && !card.isDead
            );
            if (matches.length === 0) return false;
            for (const card of matches) {
                if (!applyOneEffect(G, source, ability, effect, card, costIds[0])) {
                    return false;
                }
            }
            continue;
        }

        // « all unbound companions of one culture… » — masse, pas de désignation.
        if (
            effect.type === 'ADD_TEMP_STAT' &&
            effect.all &&
            Array.isArray(effect.target)
        ) {
            const sourceId = source.instanceId || source.id;
            const matches = resolveCostTarget(G, source, effect.target).filter(
                (card) => {
                    if (card.isDead) return false;
                    if (
                        effect.excludeSource &&
                        (card.instanceId || card.id) === sourceId
                    ) {
                        return false;
                    }
                    return true;
                }
            );
            for (const card of matches) {
                if (!applyOneEffect(G, source, ability, effect, card, costIds[0])) {
                    return false;
                }
            }
            continue;
        }

        if (effect.type === 'MAKE_RING_BEARER') {
            if (!makeRingBearer(G, source, effect.resistance)) {
                return false;
            }
            continue;
        }

        if (effect.type === 'BECOME_MINION') {
            if (!becomeMinionFromCondition(G, source, effect)) {
                return false;
            }
            continue;
        }

        if (effect.type === 'CLEAR_CULTURE_TOKENS') {
            const target =
                effect.target === 'SELF'
                    ? source
                    : resolveAbilityTarget(G, source, effect.target);
            if (!target) return false;
            target.cultureTokens = {};
            continue;
        }

        if (effect.type === 'SUPPRESS_CHARACTER_PLAY_RESTRICTIONS') {
            const target =
                effect.target === 'SELF'
                    ? source
                    : effect.target === 'BEARER'
                      ? findBearer(G, source)
                      : resolveAbilityTarget(G, source, effect.target);
            if (!target) return false;
            target.suppressCharacterPlayRestrictionsUntil =
                effect.expiresAtPhase;
            continue;
        }

        if ('target' in effect && effect.target === 'WINNER') {
            const matches = resolveWinnerTargets(G, source, ability);
            const pick = chosenIds[0];
            const target = pick
                ? matches.find(
                      (card) =>
                          card.instanceId === pick || card.id === pick
                  ) || null
                : matches.length === 1
                  ? matches[0]
                  : null;
            if (!target) return false;
            if (!applyOneEffect(G, source, ability, effect, target, costIds[0])) {
                return false;
            }
            continue;
        }

        if (
            effect.type === 'EXERT' &&
            effect.multiCount &&
            effect.multiCount > 1
        ) {
            // N compagnons distincts, 1 affaiblissement chacun (Isildur RB…).
            const pool = resolveCostTarget(G, source, effect.target).filter(
                (card) =>
                    Boolean(card) &&
                    !card.isDead &&
                    getEffectiveVitality(card, G) > (effect.count || 1)
            );
            const need = effect.multiCount;
            if (pool.length < need) return false;
            if (chosenIds.length !== need) return false;
            if (new Set(chosenIds).size !== chosenIds.length) return false;
            for (const id of chosenIds) {
                const target =
                    pool.find(
                        (card) =>
                            card.instanceId === id || card.id === id
                    ) || null;
                if (!target) return false;
                if (!applyOneEffect(G, source, ability, effect, target, costIds[0])) {
                    return false;
                }
            }
            continue;
        }

        if (
            effect.type === 'HEAL' &&
            (effect.multiFromSpot || (effect.multiCount && effect.multiCount > 1))
        ) {
            const pool = resolveCostTarget(G, source, effect.target).filter(
                isHealableForMulti
            );
            const cap = effect.multiFromSpot
                ? countFromSpotCost(G, source, ability)
                : effect.multiCount || 1;
            const need = Math.min(cap, pool.length);
            if (need <= 0 || chosenIds.length !== need) return false;
            if (new Set(chosenIds).size !== chosenIds.length) return false;
            for (const id of chosenIds) {
                const target =
                    pool.find(
                        (card) =>
                            card.instanceId === id || card.id === id
                    ) || null;
                if (!target) return false;
                if (!applyOneEffect(G, source, ability, effect, target, costIds[0])) {
                    return false;
                }
            }
            continue;
        }

        if (
            effect.type === 'DISCARD' &&
            !effect.chooser &&
            Array.isArray(effect.target) &&
            (effect.count || 1) > 1
        ) {
            // CR : autant que possible jusqu’au compte imprimé.
            const pool = resolveCostTarget(G, source, effect.target).filter(
                (card) => Boolean(card) && !card.isDead
            );
            const need = Math.min(effect.count || 1, pool.length);
            if (need === 0) {
                continue;
            }
            if (chosenIds.length !== need) return false;
            if (new Set(chosenIds).size !== chosenIds.length) return false;
            for (const id of chosenIds) {
                const target =
                    pool.find(
                        (card) =>
                            card.instanceId === id || card.id === id
                    ) || null;
                if (!target) return false;
                if (!applyOneEffect(G, source, ability, effect, target, costIds[0])) {
                    return false;
                }
            }
            continue;
        }

        // Concealment… : pas de cible d’effet — avant le skip « sans target ».
        if (effect.type === 'FORBID_SKIRMISH_ACTIONS') {
            if (effect.onlyIfTargetSkirmishing) {
                const pick = chosenIds[0];
                const target = pick
                    ? (findTargetCard(G, pick) as CardState | null)
                    : null;
                if (
                    !target ||
                    !cardIsSkirmishingWith(
                        G,
                        target,
                        effect.onlyIfTargetSkirmishing
                    )
                ) {
                    continue;
                }
            }
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (!G.tempSkirmishActionBans) G.tempSkirmishActionBans = [];
            G.tempSkirmishActionBans.push({
                who: effect.who,
                ownerId,
                events: Boolean(effect.events),
                specialAbilities: Boolean(effect.specialAbilities),
                skirmishId: G.activeSkirmishId,
                expiresAtPhase: 'SKIRMISH',
            });
            continue;
        }

        if (!('target' in effect)) continue;
        if (effect.target === 'COST_TARGET') {
            const costPick = costIds[0] || chosenIds[0];
            if (!costPick) return false;
            const costTarget = findTargetCard(G, costPick) as CardState | null;
            if (!costTarget) return false;
            if (
                !applyOneEffect(
                    G,
                    source,
                    ability,
                    effect,
                    costTarget,
                    costIds[0]
                )
            ) {
                return false;
            }
            continue;
        }
        if (effect.target === 'PENDING_ABILITY_SOURCE') {
            const pending = G.pendingEvent;
            if (pending?.type !== 'ABOUT_TO_USE_ABILITY') return false;
            const abilitySource = findTargetCard(
                G,
                pending.sourceInstanceId
            ) as CardState | null;
            if (!abilitySource) return false;
            if (
                !applyOneEffect(
                    G,
                    source,
                    ability,
                    effect,
                    abilitySource,
                    costIds[0]
                )
            ) {
                return false;
            }
            continue;
        }
        // Dol Guldur / Long Battle Bow… : le FP désigne ensuite (`pendingFpDiscard`).
        if (
            ((effect.type === 'DISCARD' &&
                effect.chooser === 'FREE_PEOPLE') ||
                (effect.type === 'EXERT' &&
                    effect.chooser === 'FREE_PEOPLE')) &&
            chosenIds.length === 0
        ) {
            const sourceId = source.instanceId || source.id;
            if (!sourceId || G.pendingFpDiscard) return false;
            // EXERT FP : refuser s’il n’y a personne à affaiblir (évite un
            // pending bloqué). DISCARD : inchangé (Dol Guldur…).
            if (effect.type === 'EXERT') {
                const fpTargets = resolveCostTarget(
                    G,
                    source,
                    effect.target
                ).filter(
                    (c) =>
                        c &&
                        !c.isDead &&
                        getEffectiveVitality(c, G) > 1
                );
                if (fpTargets.length === 0) return false;
            }
            const fpId = G.fpPlayerId || '0';
            const kind = effect.type === 'EXERT' ? 'EXERT' : 'DISCARD';
            G.pendingFpDiscard = {
                playerId: fpId,
                sourceInstanceId: sourceId,
                abilityId: ability.id,
                kind,
            };
            setStatus(
                G,
                kind === 'EXERT'
                    ? 'FP_EXERT_A_MAN'
                    : 'FP_DISCARD_POSSESSION_OR_CONDITION'
            );
            continue;
        }
        if (
            effect.type === 'DISCARD' &&
            effect.borneBy === 'LAST_TARGET'
        ) {
            const pick = chosenIds[0];
            const host = pick
                ? (findTargetCard(G, pick) as CardState | null)
                : null;
            if (!host) return false;
            if (
                effect.onlyIfLastTarget &&
                !cardMatchesTarget(host, effect.onlyIfLastTarget)
            ) {
                continue;
            }
            const conditions = (host.attachments || []).filter(
                (att) =>
                    att &&
                    !att.isDead &&
                    cardMatchesTarget(att, effect.target as string[][])
            );
            if (conditions.length === 0) continue;
            if (!effect.optional) return false;
            const ownerId =
                actingPlayerId || abilityOwnerPlayerId(G, source);
            const hostId = host.instanceId || host.id;
            if (!ownerId || !hostId || G.pendingWhenPlayed) return false;
            G.pendingWhenPlayed = {
                playerId: ownerId,
                sourceInstanceId: hostId,
                abilityId: `${ability.id}:discard-borne`,
                syntheticAbility: {
                    id: `${ability.id}:discard-borne`,
                    phases: ability.phases || [],
                    cost: [],
                    effects: [
                        {
                            type: 'DISCARD',
                            count: 1,
                            target: effect.target,
                            borneBy: 'SOURCE',
                        },
                    ],
                    source: 'SELF',
                    text: ability.text || '',
                },
                clauseCardId: source.id,
            };
            setStatus(G, 'OPTIONAL_EFFECT_AVAILABLE');
            pauseActionYieldForResponses(G, ownerId);
            continue;
        }

        // Famille sites « Shadow: play… » (Buckland…) : la carte jouée est
        // en jeu (effets précédents), il reste cette désignation au joueur
        // qui active. Reportée dans `pendingSitePhaseDesignation`.
        // Le chosenTargetId reçu visait l’effet « jouer » (pas cette cible) :
        // on ne reporte que si aucun choix ne désigne déjà un candidat ici.
        if (
            effect.type === 'DISCARD' &&
            !effect.chooser &&
            (source.kind === 'SITE' || source.type === 'SITE') &&
            Array.isArray(effect.target) &&
            actingPlayerId &&
            effectIndex === effects.length - 1 &&
            !G.pendingSitePhaseDesignation
        ) {
            const candidates = resolveCostTarget(G, source, effect.target);
            const chosenIsCandidate = chosenIds.some((id) =>
                candidates.some(
                    (c) => c.instanceId === id || c.id === id
                )
            );
            if (!chosenIsCandidate) {
                const sourceId = source.instanceId || source.id;
                if (!sourceId) return false;
                if (candidates.length === 0) return false;
                G.pendingSitePhaseDesignation = {
                    playerId: actingPlayerId,
                    siteInstanceId: sourceId,
                    abilityId: ability.id,
                    effectIndex,
                };
                setStatus(G, 'SHADOW_DISCARD_CONDITION');
                continue;
            }
        }
        const pick = chosenIds[0];
        const target = resolveAbilityTarget(
            G,
            source,
            effect.target,
            pick
        );
        if (!target) return false;
        if (!applyOneEffect(G, source, ability, effect, target, costIds[0])) {
            return false;
        }
    }
    if (G.pendingHealQueue?.length) {
        tryOpenHealResponse(G);
    }
    if (G.pendingExertQueue?.length) {
        tryOpenExertResponse(G);
    }
    return true;
}

function isHealableForMulti(card: CardState): boolean {
    return Boolean(card) && !card.isDead && (card.wounds || 0) > 0;
}

function applyOneEffect(
    G: GameState,
    source: CardState,
    ability: Ability,
    effect: Ability['effects'][number],
    target: CardState,
    costTargetId?: string
): boolean {
    if (effect.type === 'ADD_TEMP_KEYWORD') {
        if (effect.ifResistance) {
            const fpId = G.fpPlayerId || '0';
            const burdens = G.players[fpId]?.burdens || 0;
            if (
                !matchesResistanceFilter(
                    target,
                    burdens,
                    { minResistance: effect.ifResistance.min },
                    G
                )
            ) {
                // Condition non remplie : pas de mot-clé, le reste de l’effet OK.
                return true;
            }
        }
        if (!target.tempKeywords) target.tempKeywords = [];
        target.tempKeywords.push({
            keyword: effect.keyword,
            expiresAtPhase: effect.expiresAtPhase,
        });
        // Frodon Protégé… : muster gagné après le comptage initial.
        if (String(effect.keyword || '').toUpperCase().startsWith('MUSTER')) {
            const ownerId =
                findInPlayCardOwnerId(G, target) || G.fpPlayerId || '0';
            syncMusterStateAfterGain(G, ownerId);
        }
        return true;
    }

    if (effect.type === 'SUPPRESS_KEYWORD') {
        if (!target.tempKeywords) target.tempKeywords = [];
        target.tempKeywords.push({
            keyword: effect.keyword,
            expiresAtPhase: effect.expiresAtPhase,
            suppress: true,
        });
        return true;
    }

    if (effect.type === 'SET_OVERWHELM_FACTOR') {
        if (!effect.factor || effect.factor < 2) return false;
        // Passif WHILE : pas d’expiry — lu via getWhileOverwhelmFactor.
        if (!effect.expiresAtPhase) return true;
        target.tempOverwhelmFactor = {
            factor: effect.factor,
            expiresAtPhase: effect.expiresAtPhase,
        };
        return true;
    }

    if (effect.type === 'ARM_WIN_FOLLOW_UP') {
        // Hors combat actif : « wins this skirmish » ne peut pas arriver.
        const skirmishId = G.activeSkirmishId;
        if (!skirmishId || effect.effects.length === 0) return true;
        target.tempWinFollowUp = {
            skirmishId,
            effects: effect.effects,
            optional: Boolean(effect.optional),
            expiresAtPhase: 'SKIRMISH',
            sourceCardId: source.id,
            abilityId: ability.id,
            ...(effect.text ? { text: effect.text } : {}),
        };
        return true;
    }

    if (effect.type === 'ADD_TEMP_SITE_NUMBER') {
        if (
            target.type !== 'MINION' ||
            typeof target.minionSiteNumber !== 'number' ||
            !effect.value ||
            !effect.expiresAtPhase
        ) {
            return false;
        }
        if (!target.tempSiteNumberMods) target.tempSiteNumberMods = [];
        target.tempSiteNumberMods.push({
            id: `${ability.id}:site-number:${target.tempSiteNumberMods.length}`,
            value: effect.value,
            expiresAtPhase: effect.expiresAtPhase,
        });
        return true;
    }

    if (effect.type === 'ADD_TEMP_STAT') {
        if (!G.tempModifiers) G.tempModifiers = [];
        const targetCardId = target.instanceId || target.id;
        let value = effect.value;
        if (effect.valueFromSourceStat === 'STRENGTH') {
            value = getCalculatedStrength(G, source);
        }
        if (effect.valueFromTargetStat === 'RESISTANCE') {
            const fpId = G.fpPlayerId || '0';
            const burdens = G.players[fpId]?.burdens || 0;
            value = getEffectiveResistance(target, burdens, G);
            if (value <= 0) return false;
        }
        if (effect.perCultureTokensOnSelf) {
            const n = tokenCountOnCard(
                source,
                effect.perCultureTokensOnSelf.culture
            );
            value = effect.value * n;
            const cap = effect.perCultureTokensOnSelf.limit;
            if (cap != null) value = Math.min(value, cap);
            if (value <= 0) return false;
        }
        // Unité avant × perSpot (Dominator : +1 / +2 for each uruk).
        if (effect.valueIfSpot) {
            let spotted = resolveCostTarget(
                G,
                source,
                effect.valueIfSpot.target
            ).filter((c) => !c.isDead);
            if (typeof effect.valueIfSpot.resistanceAtMost === 'number') {
                const maxRes = effect.valueIfSpot.resistanceAtMost;
                const fpId = G.fpPlayerId || '0';
                const burdens = G.players[fpId]?.burdens || 0;
                spotted = spotted.filter((c) =>
                    matchesResistanceFilter(
                        c,
                        burdens,
                        { maxResistance: maxRes },
                        G
                    )
                );
            }
            if (spotted.length >= (effect.valueIfSpot.count || 1)) {
                value = effect.valueIfSpot.value;
            }
        }
        if (effect.bearing?.length) {
            const bears = (target.attachments || []).some(
                (att) => att && cardMatchesTarget(att, effect.bearing!)
            );
            if (!bears) return false;
        }
        if (effect.perBornePossessions) {
            const n = (target.attachments || []).filter(
                (att) => att && att.type === 'POSSESSION'
            ).length;
            value = effect.value * n;
            if (value === 0) return true;
        }
        if (effect.perSpot) {
            let spotted = resolveCostTarget(
                G,
                source,
                effect.perSpot.target
            ).filter((c) => !c.isDead);
            if (
                typeof effect.perSpot.minResistance === 'number' &&
                effect.perSpot.minResistance > 0
            ) {
                const minRes = effect.perSpot.minResistance;
                const fpId = G.fpPlayerId || '0';
                const burdens = G.players[fpId]?.burdens || 0;
                spotted = spotted.filter((c) =>
                    matchesResistanceFilter(
                        c,
                        burdens,
                        { minResistance: minRes },
                        G
                    )
                );
            }
            if (effect.perSpot.assignedToSkirmish) {
                spotted = spotted.filter((card) =>
                    isAssignedToSkirmish(G, card)
                );
            }
            if (effect.perSpot.notAssignedToSkirmish) {
                spotted = spotted.filter(
                    (card) => !isAssignedToSkirmish(G, card)
                );
            }
            if (effect.perSpot.excludeSource) {
                const sourceId = source.instanceId || source.id;
                spotted = spotted.filter(
                    (card) =>
                        (card.instanceId || card.id) !== sourceId &&
                        card.id !== sourceId
                );
            }
            const n = spotted.length;
            value = value * n;
            if (
                typeof effect.perSpot.limit === 'number' &&
                effect.perSpot.limit > 0
            ) {
                // Plafond seulement pour les bonus positifs.
                if (value > 0) value = Math.min(value, effect.perSpot.limit);
            }
            // −1 × 0 = 0 : l’effet reste légal (Arwen sans autre assigné).
            if (value === 0) return true;
        }
        if (effect.perSpotSiteKeyword) {
            const n = countSitesWithKeyword(
                G,
                effect.perSpotSiteKeyword.keyword
            );
            value = effect.value * n;
            if (
                typeof effect.perSpotSiteKeyword.limit === 'number' &&
                effect.perSpotSiteKeyword.limit > 0
            ) {
                value = Math.min(value, effect.perSpotSiteKeyword.limit);
            }
            if (value <= 0) return false;
        }
        if (effect.perSpotSiteKeywords) {
            const n = countSitesWithAnyKeyword(
                G,
                effect.perSpotSiteKeywords.keywords
            );
            value = effect.value * n;
            if (
                typeof effect.perSpotSiteKeywords.limit === 'number' &&
                effect.perSpotSiteKeywords.limit > 0
            ) {
                value = Math.min(value, effect.perSpotSiteKeywords.limit);
            }
            if (value <= 0) return false;
        }
        if (effect.perThreats) {
            const fpId = G.fpPlayerId || '0';
            value =
                effect.value * Math.max(0, G.players[fpId]?.threats || 0);
            if (value <= 0) return false;
        }
        // Inspiration : –3 (ou –4 au champ de bataille) × compagnons en main.
        // Overrun : +4 si battleground ou plains.
        if (effect.valueIfAtSiteKeyword) {
            const siteKws =
                effect.valueIfAtSiteKeyword.keywords?.length
                    ? effect.valueIfAtSiteKeyword.keywords
                    : effect.valueIfAtSiteKeyword.keyword
                      ? [effect.valueIfAtSiteKeyword.keyword]
                      : [];
            if (siteKws.some((kw) => isAtSiteWithKeyword(G, kw))) {
                value = effect.valueIfAtSiteKeyword.value;
            }
        }
        if (
            effect.valueIfFellowshipMovedMoreThanOnce != null &&
            (G.movesThisTurn || 0) > 1
        ) {
            value = effect.valueIfFellowshipMovedMoreThanOnce;
        }
        if (effect.valueIfTargetKeyword) {
            if (
                getKeywordValue(
                    target,
                    effect.valueIfTargetKeyword.keyword,
                    G
                ) >= 0
            ) {
                value = effect.valueIfTargetKeyword.value;
            }
        }
        if (effect.skirmishingWith) {
            if (!cardIsSkirmishingWith(G, target, effect.skirmishingWith)) {
                return false;
            }
        }
        if (effect.perTrueConditions) {
            const n = countTrueConditions(
                G,
                source,
                target,
                effect.perTrueConditions
            );
            value = effect.value * n;
        }
        if (effect.perCardsInHand) {
            const ownerId = abilityOwnerPlayerId(G, source);
            const playerId =
                effect.perCardsInHand.whose === 'FREE_PEOPLES'
                    ? G.fpPlayerId || '0'
                    : ownerId;
            if (!playerId) return false;
            const hand = G.players[playerId]?.hand || [];
            const match = effect.perCardsInHand.match;
            let n = match?.length
                ? hand.filter(
                      (card) => card && cardMatchesTarget(card, match)
                  ).length
                : hand.length;
            if (
                typeof effect.perCardsInHand.limit === 'number' &&
                effect.perCardsInHand.limit > 0
            ) {
                n = Math.min(n, effect.perCardsInHand.limit);
            }
            // Inspiration : value négative × N — ne pas traiter comme « inerte ».
            if (n <= 0) return false;
            value = value * n;
        }
        if (effect.countFromSpot) {
            value = effect.value * countFromSpotCost(G, source, ability);
            if (value <= 0) return false;
        }
        if (effect.perDistinctCulture) {
            value = effect.value * countDistinctCulturesInPlay(G);
            if (value <= 0) return false;
        }
        if (
            effect.valueIfInitiative != null &&
            playerHasInitiative(
                G,
                abilityOwnerPlayerId(G, source) || ''
            )
        ) {
            value = effect.valueIfInitiative;
        }
        if (effect.valueIfResistance) {
            const fpId = G.fpPlayerId || '0';
            const burdens = G.players[fpId]?.burdens || 0;
            if (
                getEffectiveResistance(target, burdens, G) >=
                effect.valueIfResistance.min
            ) {
                value = effect.valueIfResistance.value;
            }
        }
        if (effect.valueIfSkirmishing) {
            const opponents = resolveSkirmishingOpponents(G, target);
            const pool = resolveCostTarget(
                G,
                source,
                effect.valueIfSkirmishing.match
            );
            const hits = opponents.some((opp) =>
                pool.some(
                    (card) =>
                        (card.instanceId || card.id) ===
                        (opp.instanceId || opp.id)
                )
            );
            if (hits) {
                value = effect.valueIfSkirmishing.value;
            }
        }
        if (effect.valueIfFewerCardsInHand) {
            const ownerId = abilityOwnerPlayerId(G, source);
            const handSize = ownerId
                ? G.players[ownerId]?.hand?.length || 0
                : 0;
            if (handSize < effect.valueIfFewerCardsInHand.fewerThan) {
                value = effect.valueIfFewerCardsInHand.value;
            }
        }
        // valueIfSpot : appliqué avant perSpot (unité × spot).
        if (effect.perWoundOnSkirmishing) {
            const wounds = resolveSkirmishingOpponents(G, target).reduce(
                (sum, opp) => sum + Math.max(0, opp.wounds || 0),
                0
            );
            value = effect.value * wounds;
            if (value <= 0) return false;
        }
        if (effect.perWoundsOnCostTarget) {
            const costCard = costTargetId
                ? (findTargetCard(G, costTargetId) as CardState | null)
                : null;
            if (!costCard) return false;
            value = effect.value * Math.max(0, costCard.wounds || 0);
            // 0 blessure : l’événement reste légal, bonus nul.
            if (value === 0) return true;
        }
        if (typeof effect.targetMinResistance === 'number') {
            const fpId = G.fpPlayerId || '0';
            const burdens = G.players[fpId]?.burdens || 0;
            if (
                getEffectiveResistance(target, burdens, G) <
                effect.targetMinResistance
            ) {
                return false;
            }
        }
        if (effect.bearingBonus) {
            const bears = (target.attachments || []).some((att) =>
                cardMatchesTarget(att, effect.bearingBonus!.attachment)
            );
            if (bears) value = effect.bearingBonus.value;
        }
        if (effect.limit != null) {
            const used = G.tempModifiers
                .filter((mod) => mod.id.startsWith(`${ability.id}:`))
                .reduce((sum, mod) => sum + mod.value, 0);
            if (used + value > effect.limit) return false;
        }
        G.tempModifiers.push({
            id: `${ability.id}:${G.tempModifiers.length}`,
            sourceCardTitle: source.i18n?.fr?.title || source.title,
            sourceCardId: source.instanceId || source.id,
            targetCardId,
            stat: effect.stat,
            value,
            scope: expiryToScope(effect.expiresAtPhase),
            expiresAtPhase: effect.expiresAtPhase,
        });
        return true;
    }

    if (effect.type === 'WOUND') {
        if (
            effect.match &&
            !cardMatchesTarget(target, effect.match)
        ) {
            return false;
        }
        const woundCount = effect.countFromSpot
            ? countFromSpotCost(G, source, ability)
            : effect.count || 1;
        if (woundCount <= 0) return false;
        if (effect.burdenIfRingBearer && isRingBearerCard(target)) {
            const fpId = G.fpPlayerId || '0';
            const fp = G.players[fpId];
            if (!fp) return false;
            fp.burdens = (fp.burdens || 0) + woundCount;
            return true;
        }
        if (!canCardTakeWound(G, target)) return false;
        requestWounds(G, target, woundCount);
        return true;
    }

    if (effect.type === 'REPLACE_IN_SKIRMISH') {
        const sourceId = source.instanceId || source.id;
        const targetId = target.instanceId || target.id;
        if (!sourceId || !targetId || sourceId === targetId) return false;
        // La source ne doit pas déjà être en combat.
        const sourceBusy = (G.skirmishes || []).some((sk) => {
            if (sk.resolved) return false;
            if (sk.companionId === sourceId) return true;
            const mids =
                sk.minionIds || (sk.minionId ? [sk.minionId] : []);
            return mids.includes(sourceId);
        });
        if (sourceBusy) return false;
        const skirmish = (G.skirmishes || []).find(
            (sk) => !sk.resolved && sk.companionId === targetId
        );
        if (!skirmish) return false;
        if (effect.lessResistanceThanSource) {
            const fpId = G.fpPlayerId || '0';
            const burdens = G.players[fpId]?.burdens || 0;
            const sourceRes = getEffectiveResistance(source, burdens, G);
            const targetRes = getEffectiveResistance(target, burdens, G);
            if (targetRes >= sourceRes) return false;
        }
        skirmish.companionId = sourceId;
        const sourceName =
            source.title || source.i18n?.fr?.title || 'le compagnon';
        const targetName =
            target.title || target.i18n?.fr?.title || 'le compagnon';
        setStatus(G, 'REPLACED_IN_SKIRMISH', {
            source: sourceName,
            target: targetName,
        });
        return true;
    }

    if (effect.type === 'EXERT') {
        const times = effect.count || 1;
        for (let i = 0; i < times; i++) {
            if (!applyExert(G, target)) return false;
        }
        return true;
    }

    if (effect.type === 'EXHAUST') {
        return requestExhaust(G, target, effect.fpMayPrevent);
    }

    if (effect.type === 'HEAL') {
        if (areHealsForbidden(G)) return false;
        if (target.isDead) return false;
        const amount = effect.multiFromSpot
            ? 1
            : effect.countFromSpot
              ? countFromSpotCost(G, source, ability)
              : effect.count || 1;
        const byFreePeoples =
            source.kind === 'FREE_PEOPLE' ||
            (source.kind !== 'SHADOW' &&
                abilityOwnerPlayerId(G, source) === (G.fpPlayerId || '0'));
        applyHeal(G, target, amount, { byFreePeoples });
        return true;
    }

    if (effect.type === 'DISCARD') {
        if (effect.borneBy === 'SOURCE') {
            const onSource = (source.attachments || []).some(
                (att) =>
                    att &&
                    ((att.instanceId &&
                        att.instanceId === target.instanceId) ||
                        att.id === target.id)
            );
            if (!onSource) return false;
        }
        const fpMayPrevent = effect.fpMayPrevent;
        if (source.kind === 'SHADOW' || fpMayPrevent) {
            return requestDiscardFromPlay(G, target, {
                byShadowCard: source.kind === 'SHADOW',
                ...(fpMayPrevent ? { fpMayPrevent } : {}),
            });
        }
        return discardCardFromPlay(G, target);
    }

    if (effect.type === 'PLACE_CULTURE_TOKEN') {
        if (areCultureTokenChangesForbidden(G)) return false;
        let count = effect.count || 1;
        if (effect.perSpot) {
            count *= resolveCostTarget(G, source, effect.perSpot.target).length;
        }
        // 0 spoté = rien à placer (succès inerte).
        if (count <= 0) return true;
        const placed = placeCultureTokens(target, effect.culture, count) > 0;
        if (placed) enforceWhileSelfDiscards(G);
        return placed;
    }

    if (effect.type === 'REMOVE_CULTURE_TOKEN') {
        if (areCultureTokenChangesForbidden(G)) return false;
        return (
            removeCultureTokensFromCard(
                target,
                effect.culture,
                effect.count || 1
            ) === (effect.count || 1)
        );
    }

    if (effect.type === 'ALLOW_SKIRMISH') {
        target.allowedToSkirmish = true;
        return true;
    }

    return false;
}

function cardTitleMatches(card: CardState, wantedTitle: string): boolean {
    const wanted = wantedTitle.trim().toLowerCase();
    if (!wanted) return false;
    const titles = [
        card.title,
        card.i18n?.en?.title,
        card.i18n?.fr?.title,
        (card as { name?: string }).name,
    ];
    return titles.some(
        (t) => typeof t === 'string' && t.trim().toLowerCase() === wanted
    );
}

/**
 * Morgul Blade : défausse déjà payée en coût → sortir Blade Tip du soutien
 * ou de la défausse et l’attacher au compagnon escarmouché par le porteur.
 */
function applyTransferNamedCard(
    G: GameState,
    source: CardState,
    cardTitle: string,
    from: Array<'SUPPORT' | 'DISCARD'>,
    attachTo: 'BEARER_SKIRMISHING_COMPANION',
    limitOnePerCharacter: boolean
): boolean {
    if (attachTo !== 'BEARER_SKIRMISHING_COMPANION') return false;

    const ownerId = abilityOwnerPlayerId(G, source);
    if (!ownerId) return false;
    const player = G.players[ownerId];
    if (!player) return false;

    const bearer = findBearer(G, source) || source;
    const opponents = resolveSkirmishingOpponents(G, bearer).filter(
        (c) => c && !c.isDead && c.type === 'COMPANION'
    );
    if (opponents.length === 0) {
        setStatus(G, 'TRANSFER_NO_SKIRMISHING_BEARER');
        return false;
    }
    const host = opponents[0]!;

    if (limitOnePerCharacter) {
        const already = (host.attachments || []).some((att) =>
            att ? cardTitleMatches(att, cardTitle) : false
        );
        if (already) {
            setStatus(G, 'TRANSFER_LIMIT_ONE', { card: cardTitle });
            return false;
        }
    }

    let moved: CardState | null = null;
    for (const zone of from) {
        if (zone === 'SUPPORT' && player.supportArea?.length) {
            const idx = player.supportArea.findIndex(
                (c) => c && cardTitleMatches(c, cardTitle)
            );
            if (idx >= 0) {
                moved = player.supportArea.splice(idx, 1)[0] || null;
                break;
            }
        }
        if (zone === 'DISCARD' && player.discard?.length) {
            const idx = player.discard.findIndex(
                (c) => c && cardTitleMatches(c, cardTitle)
            );
            if (idx >= 0) {
                moved = player.discard.splice(idx, 1)[0] || null;
                break;
            }
        }
    }
    if (!moved) {
        setStatus(G, 'TRANSFER_NOT_FOUND', { card: cardTitle });
        return false;
    }

    if (!host.attachments) host.attachments = [];
    host.attachments.push(moved);
    const hostName =
        host.i18n?.fr?.title || host.title || 'le compagnon';
    setStatus(G, 'TRANSFERRED_TO_HOST', {
        card: cardTitle,
        host: hostName,
    });
    return true;
}

function resolveSkirmishLoserHosts(G: GameState): CardState[] {
    const pending = G.pendingLosesSkirmish;
    if (pending?.loserIds?.length) {
        return pending.loserIds
            .map((id) => findTargetCard(G, id) as CardState | null)
            .filter((c): c is CardState => Boolean(c && !c.isDead));
    }
    const event = G.pendingEvent;
    if (event?.type === 'WINS_SKIRMISH' && event.skirmishId) {
        const skirmish = (G.skirmishes || []).find(
            (s) => s.id === event.skirmishId
        );
        if (!skirmish) return [];
        const winnerIds = new Set(event.winnerIds);
        const fpId = G.fpPlayerId || '0';
        const companion = (G.players[fpId]?.fellowshipArea || []).find(
            (c) =>
                (c.instanceId || c.id) === skirmish.companionId && !c.isDead
        );
        const minionIds =
            skirmish.minionIds ||
            (skirmish.minionId ? [skirmish.minionId] : []);
        const minions = (G.battlefield || []).filter(
            (c) =>
                !c.isDead &&
                minionIds.includes(c.instanceId || c.id || '')
        );
        const all = [
            ...(companion ? [companion] : []),
            ...minions,
        ];
        return all.filter((c) => {
            const id = c.instanceId || c.id;
            return id ? !winnerIds.has(id) : false;
        });
    }
    return [];
}

/** Personnages du combat actif qui escarmouchent une carte matchant le filtre. */
export function charactersSkirmishingWith(
    G: GameState,
    filter: string[][]
): CardState[] {
    if (!G.activeSkirmishId) return [];
    const skirmish = (G.skirmishes || []).find(
        (s) => s.id === G.activeSkirmishId
    );
    if (!skirmish || skirmish.resolved) return [];
    const fpId = G.fpPlayerId || '0';
    const companion = (G.players[fpId]?.fellowshipArea || []).find(
        (c) =>
            (c.instanceId || c.id) === skirmish.companionId && !c.isDead
    );
    const minionIds =
        skirmish.minionIds ||
        (skirmish.minionId ? [skirmish.minionId] : []);
    const minions = (G.battlefield || []).filter(
        (c) =>
            !c.isDead && minionIds.includes(c.instanceId || c.id || '')
    );
    const fighters = [
        ...(companion ? [companion] : []),
        ...minions,
    ];
    return fighters.filter((char) => {
        const opps = fighters.filter(
            (other) =>
                (other.instanceId || other.id) !==
                (char.instanceId || char.id)
        );
        return opps.some((opp) => cardMatchesTarget(opp, filter));
    });
}

/**
 * Éclat de Lame / Sauron’s Gaze : sortir cette carte du soutien (ou défausse)
 * et l’attacher au perdant / à un personnage désigné.
 */
function applyTransferSelf(
    G: GameState,
    source: CardState,
    from: Array<'SUPPORT' | 'DISCARD'>,
    attachTo: 'SKIRMISH_LOSER' | 'SKIRMISHING_WITH' | 'TARGET',
    skirmishingWith: string[][] | undefined,
    attachTarget: string[][] | undefined,
    limitOnePerCharacter: boolean,
    chosenTargetId?: string
): boolean {
    const ownerId = abilityOwnerPlayerId(G, source);
    if (!ownerId) return false;
    const player = G.players[ownerId];
    if (!player) return false;

    const sourceId = source.instanceId || source.id;
    const sourceTitle =
        source.i18n?.fr?.title ||
        source.i18n?.en?.title ||
        source.title ||
        'cette carte';

    let hosts: CardState[] = [];
    if (attachTo === 'SKIRMISH_LOSER') {
        hosts = resolveSkirmishLoserHosts(G);
        if (hosts.length === 0) {
            setStatus(G, 'TRANSFER_NO_LOSER');
            return false;
        }
    } else if (attachTo === 'SKIRMISHING_WITH') {
        if (!skirmishingWith || skirmishingWith.length === 0) return false;
        hosts = charactersSkirmishingWith(G, skirmishingWith);
        if (hosts.length === 0) {
            setStatus(G, 'TRANSFER_NO_CLASS_SKIRMISH');
            return false;
        }
    } else if (attachTo === 'TARGET') {
        if (!attachTarget || attachTarget.length === 0) return false;
        hosts = resolveCostTarget(G, source, attachTarget).filter(
            (c) => c && !c.isDead
        );
        if (hosts.length === 0) {
            setStatus(G, 'TRANSFER_NO_TARGET');
            return false;
        }
    } else {
        return false;
    }

    let host: CardState | null = null;
    if (chosenTargetId) {
        host =
            hosts.find(
                (c) =>
                    c.instanceId === chosenTargetId || c.id === chosenTargetId
            ) || null;
    } else if (hosts.length === 1) {
        host = hosts[0]!;
    }
    if (!host) {
        setStatus(G, 'DESIGNATE_TRANSFER_TARGET');
        return false;
    }

    if (limitOnePerCharacter) {
        const already = (host.attachments || []).some(
            (att) =>
                att &&
                (att.instanceId === sourceId ||
                    att.id === source.id ||
                    cardTitleMatches(att, sourceTitle) ||
                    (source.i18n?.en?.title &&
                        cardTitleMatches(att, source.i18n.en.title)))
        );
        if (already) {
            setStatus(G, 'TRANSFER_LIMIT_ONE', { card: sourceTitle });
            return false;
        }
    }

    let moved: CardState | null = null;
    for (const zone of from) {
        if (zone === 'SUPPORT' && player.supportArea?.length) {
            const idx = player.supportArea.findIndex(
                (c) =>
                    c &&
                    ((c.instanceId || c.id) === sourceId || c === source)
            );
            if (idx >= 0) {
                moved = player.supportArea.splice(idx, 1)[0] || null;
                break;
            }
        }
        if (zone === 'DISCARD' && player.discard?.length) {
            const idx = player.discard.findIndex(
                (c) =>
                    c &&
                    ((c.instanceId || c.id) === sourceId || c === source)
            );
            if (idx >= 0) {
                moved = player.discard.splice(idx, 1)[0] || null;
                break;
            }
        }
    }
    if (!moved) {
        setStatus(G, 'TRANSFER_NOT_FOUND', { card: sourceTitle });
        return false;
    }

    if (!host.attachments) host.attachments = [];
    host.attachments.push(moved);
    const hostName =
        host.i18n?.fr?.title || host.title || 'le personnage';
    setStatus(G, 'TRANSFERRED_TO_HOST', {
        card: sourceTitle,
        host: hostName,
    });
    return true;
}

function countFromSpotCost(
    G: GameState,
    source: CardState,
    ability: Ability
): number {
    // Spot peut cohabiter avec exert dans la même option de coût.
    let spotTarget: string[][] | undefined;
    for (const opt of ability.cost || []) {
        const spot = opt.spot?.[0];
        if (spot?.target) {
            spotTarget = spot.target as string[][];
            break;
        }
    }
    if (!spotTarget) return 0;
    return resolveCostTarget(G, source, spotTarget).length;
}

export { countFromSpotCost };

type DiscardFromHandEffect = Extract<
    Ability['effects'][number],
    { type: 'DISCARD_FROM_HAND' }
>;

/** Main d’où part un effet DISCARD_FROM_HAND (whose, sinon propriétaire). */
export function discardFromHandOwnerId(
    G: GameState,
    source: CardState,
    effect: DiscardFromHandEffect
): string | undefined {
    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';
    const whose = effect.whose || 'OWNER';
    if (whose === 'FREE_PEOPLES') return fpId;
    if (whose === 'SHADOW') return shadowId;
    return abilityOwnerPlayerId(G, source);
}

/** Cartes de main qui satisfont les filtres d’un DISCARD_FROM_HAND. */
export function countDiscardableHandCards(
    G: GameState,
    source: CardState,
    effect: DiscardFromHandEffect
): number {
    const ownerId = discardFromHandOwnerId(G, source, effect);
    if (!ownerId) return 0;
    const hand = G.players[ownerId]?.hand || [];
    const filters = effect.filters;
    return hand.filter(
        (card) =>
            Boolean(card) &&
            (!filters || filters.length === 0 || cardMatchesTarget(card, filters))
    ).length;
}

function returnCardToOwnerHand(G: GameState, card: CardState): boolean {
    const ownerId = abilityOwnerPlayerId(G, card);
    if (!ownerId) return false;
    const player = G.players[ownerId];
    if (!player) return false;
    // Événement déjà résolu (No Worse for Wear…) : défausse → main.
    const cardId = card.instanceId || card.id;
    const discardIdx = (player.discard || []).findIndex(
        (c) => c && (c === card || (c.instanceId || c.id) === cardId)
    );
    if (discardIdx >= 0 && card.type === 'EVENT') {
        const [fromDiscard] = player.discard!.splice(discardIdx, 1);
        if (!fromDiscard) return false;
        addCardToPlayerHand(G, ownerId, fromDiscard);
        return true;
    }
    // Retirer via défausse puis déplacer vers la main (réutilise la logique de retrait).
    if (!discardCardFromPlay(G, card)) return false;
    const pile = player.discard || [];
    const idx = pile.findIndex(
        (c) =>
            c &&
            ((c.instanceId || c.id) === (card.instanceId || card.id) ||
                c === card)
    );
    if (idx < 0) return false;
    const [removed] = pile.splice(idx, 1);
    if (!removed) return false;
    removed.wounds = 0;
    removed.isDead = false;
    addCardToPlayerHand(G, ownerId, removed);
    return true;
}

function findCardIncludingDeadPile(
    G: GameState,
    cardId: string
): CardState | null {
    const inPlay = findTargetCard(G, cardId) as CardState | null;
    if (inPlay) return inPlay;
    for (const player of Object.values(G.players)) {
        if (!player) continue;
        for (const card of player.deadPile || []) {
            if (!card) continue;
            if (card.instanceId === cardId || card.id === cardId) {
                return card;
            }
        }
    }
    return null;
}

function stripRingBearerKeyword(card: CardState): void {
    if (!card.keywords?.includes('RING-BEARER')) return;
    // Nouvelle référence (Immer / tableaux gelés du JSON).
    card.keywords = card.keywords.filter(
        (keyword) => keyword !== 'RING-BEARER'
    );
}

function makeRingBearer(
    G: GameState,
    newBearer: CardState,
    resistance: number
): boolean {
    if (!newBearer || newBearer.isDead) return false;
    if (isRingBearerCard(newBearer)) return false;

    const deadId =
        G.pendingEvent?.type === 'CHARACTER_DIES'
            ? G.pendingEvent.deadCardId
            : undefined;
    const dead = deadId ? findCardIncludingDeadPile(G, deadId) : null;

    // Sam / relève : seulement si le mort était le Porteur (mot-clé ou Anneau).
    if (dead && !isRingBearerCard(dead)) {
        return false;
    }

    forEachInPlayCard(G, (card) => {
        stripRingBearerKeyword(card);
    });
    // Porteur déjà enterré : retirer le mot-clé aussi.
    for (const player of Object.values(G.players)) {
        if (!player) continue;
        for (const card of player.deadPile || []) {
            if (card) stripRingBearerKeyword(card);
        }
    }

    // Transférer RING-BEARER sur le nouveau Porteur (copie mutable).
    newBearer.keywords = [
        ...(newBearer.keywords || []).filter((k) => k !== 'RING-BEARER'),
        'RING-BEARER',
    ];
    newBearer.resistance = resistance;

    // Le nouveau Porteur ne porte pas l’Anneau (wearing).
    delete G.wearingTheOneRing;

    const ringSources: CardState[] = [];
    const pushHost = (host: CardState | null | undefined) => {
        if (!host || host === newBearer || ringSources.includes(host)) return;
        if (host.attachments?.some((att) => att?.type === 'RING')) {
            ringSources.push(host);
        }
    };
    pushHost(dead);
    forEachInPlayCard(G, (card) => {
        pushHost(card);
    });
    for (const player of Object.values(G.players)) {
        if (!player) continue;
        for (const card of player.deadPile || []) {
            pushHost(card);
        }
    }

    const transferredRings: CardState[] = [];
    for (const host of ringSources) {
        const kept: CardState[] = [];
        for (const att of host.attachments || []) {
            if (att?.type === 'RING') {
                transferredRings.push(att);
            } else if (att) {
                kept.push(att);
            }
        }
        host.attachments = kept;
    }
    // Nouvelle référence d’attachements pour l’UI / Immer.
    newBearer.attachments = [
        ...(newBearer.attachments || []),
        ...transferredRings,
    ];

    // Relève Sam (et assimilés) : les points-fardeau du Porteur tombé repartent.
    const fpId = G.fpPlayerId || '0';
    const fpPlayer = G.players[fpId];
    if (fpPlayer) {
        fpPlayer.burdens = 0;
    }

    const name =
        newBearer.i18n?.fr?.title || newBearer.title || 'Ce personnage';
    const hasRing = newBearer.attachments.some((att) => att?.type === 'RING');
    setStatus(
        G,
        hasRing ? 'MAKE_RING_BEARER_WITH_RING' : 'MAKE_RING_BEARER',
        { name, resistance }
    );
    return true;
}

function becomeMinionFromCondition(
    G: GameState,
    source: CardState,
    effect: Extract<Ability['effects'][number], { type: 'BECOME_MINION' }>
): boolean {
    if (source.animatedMinion) return false;
    if (source.type !== 'CONDITION') return false;
    const ownerId = abilityOwnerPlayerId(G, source);
    if (!ownerId) return false;
    const player = G.players[ownerId];
    if (!player?.supportArea) return false;
    const sourceId = source.instanceId || source.id;
    const idx = player.supportArea.findIndex(
        (card) => card && (card.instanceId || card.id) === sourceId
    );
    if (idx < 0) return false;

    // Attachements déjà portés → défausse (notes wiki A Shadow Rises).
    for (const att of [...(source.attachments || [])]) {
        if (att) placeCardIntoDiscardPile(G, ownerId, att);
    }
    source.attachments = [];

    player.supportArea.splice(idx, 1);

    source.animatedMinion = {
        expiresAtPhase: effect.expiresAtPhase,
        savedType: 'CONDITION',
        savedStrength: source.strength,
        savedVitality: source.vitality,
        savedKeywords: [...(source.keywords || [])],
        savedRace: source.race,
        stillCondition: effect.stillCondition !== false,
        cannotBearCards: Boolean(effect.cannotBearCards),
        cannotTakeWounds: Boolean(effect.cannotTakeWounds),
    };
    source.type = 'MINION';
    source.strength = effect.strength;
    source.vitality = effect.vitality;
    source.wounds = 0;
    if (effect.culture) source.culture = effect.culture;
    if (effect.race) source.race = effect.race;
    const keywords = new Set(source.keywords || []);
    for (const kw of effect.keywords || []) keywords.add(kw);
    source.keywords = [...keywords];

    if (!G.battlefield) G.battlefield = [];
    G.battlefield.push(source);

    const name =
        source.i18n?.fr?.title || source.title || source.i18n?.en?.title || 'La situation';
    setStatus(G, 'BECOMES_MINION', {
        name,
        strength: effect.strength,
        vitality: effect.vitality,
    });
    return true;
}

/** Fin d’animation : séide → situation en soutien (début de regroupement). */
function revertAnimatedMinions(G: GameState, phase: AbilityEffectExpiry): void {
    const toRevert: CardState[] = [];
    for (const card of G.battlefield || []) {
        if (!card?.animatedMinion) continue;
        if (card.animatedMinion.expiresAtPhase !== phase) continue;
        toRevert.push(card);
    }
    if (toRevert.length === 0) return;

    G.battlefield = (G.battlefield || []).filter(
        (card) => !toRevert.includes(card)
    );

    for (const card of toRevert) {
        const anim = card.animatedMinion!;
        const ownerId = abilityOwnerPlayerId(G, card) ||
            (card.kind === 'SHADOW'
                ? Object.keys(G.players).find((id) => id !== (G.fpPlayerId || '0'))
                : G.fpPlayerId || '0');

        if (card.isDead || getEffectiveVitality(card, G) <= 0) {
            if (ownerId) placeCardIntoDiscardPile(G, ownerId, card);
            delete card.animatedMinion;
            continue;
        }

        card.type = anim.savedType;
        if (anim.savedStrength != null) card.strength = anim.savedStrength;
        else delete card.strength;
        if (anim.savedVitality != null) card.vitality = anim.savedVitality;
        else delete card.vitality;
        card.keywords = [...(anim.savedKeywords || [])];
        if (anim.savedRace != null) card.race = anim.savedRace;
        else delete card.race;
        card.wounds = 0;
        delete card.isDead;
        delete card.isOverwhelmed;
        delete card.animatedMinion;

        if (ownerId && G.players[ownerId]) {
            if (!G.players[ownerId]!.supportArea) {
                G.players[ownerId]!.supportArea = [];
            }
            G.players[ownerId]!.supportArea!.push(card);
        }
    }
}

export function clearExpiredTempKeywords(
    G: GameState,
    phase: AbilityEffectExpiry
): void {
    forEachInPlayCard(G, (card) => {
        // Pas de retour anticipé : les autres temporaires (submersion,
        // suite de victoire…) expirent même sans mot-clé temporaire.
        if (card.tempKeywords && card.tempKeywords.length > 0) {
            card.tempKeywords = card.tempKeywords.filter(
                (mod) => mod.expiresAtPhase !== phase
            );
            if (card.tempKeywords.length === 0) {
                delete card.tempKeywords;
            }
        }
        if (card.forbidAssignUntil === phase) {
            delete card.forbidAssignUntil;
        }
        if (card.forbidWoundsUntil === phase) {
            delete card.forbidWoundsUntil;
        }
        if (card.suppressCharacterPlayRestrictionsUntil === phase) {
            delete card.suppressCharacterPlayRestrictionsUntil;
        }
        if (card.tempOverwhelmFactor?.expiresAtPhase === phase) {
            delete card.tempOverwhelmFactor;
        }
        // Victoire pas encore traitée (fenêtre de blessure ouverte) : garder.
        if (
            card.tempWinFollowUp &&
            (card.tempWinFollowUp.expiresAtPhase || 'SKIRMISH') === phase &&
            card.tempWinFollowUp.skirmishId !==
                G.pendingWinsSkirmish?.skirmishId
        ) {
            delete card.tempWinFollowUp;
        }
        if (card.tempSiteNumberMods && card.tempSiteNumberMods.length > 0) {
            card.tempSiteNumberMods = card.tempSiteNumberMods.filter(
                (mod) => mod.expiresAtPhase !== phase
            );
            if (card.tempSiteNumberMods.length === 0) {
                delete card.tempSiteNumberMods;
            }
        }
    });

    if (G.tempModifiers && G.tempModifiers.length > 0) {
        G.tempModifiers = G.tempModifiers.filter(
            (mod) => mod.expiresAtPhase !== phase
        );
        if (G.tempModifiers.length === 0) {
            delete G.tempModifiers;
        }
    }

    if (G.tempSkirmishActionBans && G.tempSkirmishActionBans.length > 0) {
        G.tempSkirmishActionBans = G.tempSkirmishActionBans.filter(
            (ban) => ban.expiresAtPhase !== phase
        );
        if (G.tempSkirmishActionBans.length === 0) {
            delete G.tempSkirmishActionBans;
        }
    }

    if (G.tempMoveLimitMods && G.tempMoveLimitMods.length > 0) {
        G.tempMoveLimitMods = G.tempMoveLimitMods.filter(
            (mod) => mod.expiresAtPhase !== phase
        );
        if (G.tempMoveLimitMods.length === 0) {
            delete G.tempMoveLimitMods;
        }
    }

    if (phase === 'REGROUP') {
        delete G.wearingTheOneRing;
        revertAnimatedMinions(G, phase);
        // « At the start of the regroup phase, remove all tokens from here »
        // (A Shadow Rises et famille BECOME_MINION).
        forEachInPlayCard(G, (card) => {
            const clears = (card.abilities || []).some((ability) =>
                (ability.effects || []).some(
                    (effect) => effect.type === 'BECOME_MINION'
                )
            );
            if (clears) card.cultureTokens = {};
        });
    }
}
