import type {
    Ability,
    CardState,
    AbilityTargetRef,
    GameState,
    SiteCardState,
} from '../../types';
import type { SupportedLanguage } from '../../../i18n/languages';
import {
    getDesignationPrompts,
    localizeWhoLabel,
} from '../../../i18n/ui/designationPrompts';
import {
    getEffectiveResistance,
    getEffectiveVitality,
    matchesResistanceFilter,
} from '../../../utils/cardStats';
import { findTargetCard, isRingBearerCard } from '../../../utils/cardUtils';
import {
    resolveAbilityTarget,
    resolveCostTarget,
    resolveWinnerTargets,
    resolveSkirmishingOpponents,
    findBearer,
} from './resolveCostTarget';
import { findEventAbilityForPhase } from './playEventAbility';

import {
    chooseOneOptionMeetsVitalityGate,
    findSkirmishToCancel,
} from './cancelSkirmish';
import {
    countFromSpotCost,
    abilityReplaceSiteEffect,
    abilityExchangeSiteEffect,
    charactersSkirmishingWith,
} from './applyAbilityEffect';
import {
    getReplaceSiteCandidates,
    getReplaceablePathSitesInCurrentRegion,
    getOwnedPathSites,
    getOpponentPathSites,
    canExchangeOwnedPathSite,
    canPlayNextSiteFromDeck,
    canTakeControlOfASite,
    canLiberateASite,
    getSitesControlledBy,
    isCardStackedOnControlledSite,
    findStackedCardSite,
    getCurrentSiteIndex,
    getStackedMinionsOnControlledSites,
} from '../../logic/sites';
import { getEffectiveTwilightCost } from '../../../utils/roamingDetection';
import {
    getWhileRoamingPenaltyModifier,
    getWhileTwilightCostModifier,
    isWeaponAttachment,
    isWeaponStrengthSuppressed,
} from '../../logic/stats/mechanics/whileModifier';
import {
    canReplaceCurrentSite,
    canReplaceOpponentPathSiteForPlayer,
    canReplaceSiteInCurrentRegionForPlayer,
    isSiteReplaceForbidden,
} from '../../logic/siteReplaceRestrictions';
import {
    abilityOwnerPlayerId,
    filterCostTargetsForActor,
    playNextSiteDeckPlayerId,
} from './payAbilityCost';
import {
    canReinforce,
    findInPlayCardOwnerId,
    getActiveCardsWithCultureTokens,
    getReinforceCandidates,
    tokenCountOnCard,
} from '../../logic/cultureTokens';
import {
    areBurdenRemovalsForbidden,
    areCultureTokenChangesForbidden,
    areHealsForbidden,
    canCardTakeWound,
} from '../../logic/sites';
import { formatAbilityWhoLabel } from './collectAbilities';
import {
    getCardsStackedOnHost,
    getHandStackCandidates,
    getPlayStackCandidates,
} from '../../logic/cardStack';
import {
    getDeckOrDiscardPlayCandidates,
    getHandPlayCandidates,
    playPhaseForAbility,
} from '../../logic/playFromOutOfPlay';
import { canPlayCard } from '../canPlayCard';
import {
    attachesToSite,
    canAttachToCharacter,
} from '../canPlayCard';
import { cardMatchesTarget } from '../validations/matchers';
import { cardIsSkirmishingWith } from './trueConditions';
import { getKeywordValue } from '../keywords/keywordUtils';
import { getCalculatedStrength } from '../../logic/stats/statCalculator';

/**
 * Id unique pour le ciblage UI / la défausse.
 * En jeu on privilégie `instanceId` : plusieurs copies partagent le même
 * id imprimé (`7C116`) et ne doivent jamais être confondues.
 */
export function uniqueCardTargetId(
    card: CardState | null | undefined
): string | undefined {
    if (!card) return undefined;
    return card.instanceId || card.id || undefined;
}

/** Ids exposés au ciblage : uniquement l’id unique (pas l’id imprimé en plus). */
export function cardTargetIds(card: CardState): string[] {
    const id = uniqueCardTargetId(card);
    return id ? [id] : [];
}

/**
 * Choisit une carte parmi des candidats sans ambiguïté d’id imprimé.
 * `instanceId` d’abord ; repli sur `id` seulement s’il n’y a qu’une correspondance.
 */
export function findUniqueCardByTargetId(
    candidates: CardState[],
    chosenTargetId: string
): CardState | undefined {
    if (!chosenTargetId) return undefined;
    const byInstance = candidates.filter(
        (c) => c && c.instanceId === chosenTargetId
    );
    if (byInstance.length === 1) return byInstance[0];
    if (byInstance.length > 1) return undefined;

    const byPrinted = candidates.filter((c) => c && c.id === chosenTargetId);
    if (byPrinted.length === 1) return byPrinted[0];
    return undefined;
}

function uniqueCards(cards: CardState[]): CardState[] {
    const seen = new Set<string>();
    return cards.filter((card) => {
        const key = card.instanceId || card.id;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

export function isHealableCard(card: CardState): boolean {
    return Boolean(card) && !card.isDead && (card.wounds || 0) > 0;
}

function candidatesForEffect(
    G: GameState,
    source: CardState,
    ability: Ability,
    effect: Ability['effects'][number]
): CardState[] {
    if (effect.type === 'STACK_ON_SELF') {
        const ownerId = abilityOwnerPlayerId(G, source);
        if (!ownerId) return [];
        if (
            typeof effect.maxStacked === 'number' &&
            (source.stacked?.length || 0) >= effect.maxStacked
        ) {
            return [];
        }
        if (effect.target === 'WINNER') {
            return uniqueCards(resolveWinnerTargets(G, source, ability));
        }
        if (effect.from === 'HAND') {
            return uniqueCards(
                getHandStackCandidates(G, ownerId, effect.target)
            );
        }
        const playCandidates = getPlayStackCandidates(G, effect.target);
        const wantsPossession = effect.target.some((branch) =>
            branch.some((token) => String(token).toUpperCase() === 'POSSESSION')
        );
        // Twisted Tales : n’importe quelle possession en jeu (souvent FP).
        if (wantsPossession) {
            return uniqueCards(playCandidates);
        }
        return uniqueCards(
            playCandidates.filter(
                (card) => findInPlayCardOwnerId(G, card) === ownerId
            )
        );
    }
    if (effect.type === 'TAKE_FROM_STACK') {
        return uniqueCards(getCardsStackedOnHost(source));
    }
    if (effect.type === 'PLAY_FROM_CARD_STACK') {
        const ownerId = abilityOwnerPlayerId(G, source);
        if (!ownerId) return [];
        return uniqueCards(
            getCardsStackedOnHost(source, effect.target).filter((card) => {
                // Comme depuis la main : coût, unicité, toPlay…
                return canPlayCard(
                    card,
                    { G, ctx: { phase: 'shadow' }, playerID: ownerId },
                    undefined,
                    undefined,
                    { ignorePhase: true }
                ).valid;
            })
        );
    }
    if (!('target' in effect)) return [];
    if (effect.target === 'WINNER') {
        return uniqueCards(resolveWinnerTargets(G, source, ability));
    }
    // Kingsfoil : situations portées par la source (suite optionnelle).
    if (
        effect.type === 'DISCARD' &&
        effect.borneBy === 'SOURCE' &&
        Array.isArray(effect.target)
    ) {
        return uniqueCards(
            (source.attachments || []).filter(
                (att) =>
                    att &&
                    !att.isDead &&
                    cardMatchesTarget(att, effect.target as string[][])
            )
        );
    }
    // Cantëa : armes portées par les adversaires d’escarmouche.
    if (
        effect.type === 'DISCARD' &&
        effect.borneBy === 'SKIRMISHING' &&
        Array.isArray(effect.target)
    ) {
        const hosts = resolveSkirmishingOpponents(G, source).filter(
            (c) => c && !c.isDead
        );
        const weapons: CardState[] = [];
        for (const host of hosts) {
            for (const att of host.attachments || []) {
                if (!att || att.isDead) continue;
                if (cardMatchesTarget(att, effect.target)) {
                    weapons.push(att);
                }
            }
        }
        return uniqueCards(weapons);
    }
    let matches = uniqueCards(
        resolveCostTarget(G, source, effect.target as AbilityTargetRef)
    );
    if (
        effect.type === 'ADD_TEMP_STAT' &&
        typeof effect.targetMinResistance === 'number'
    ) {
        const fpId = G.fpPlayerId || '0';
        const burdens = G.players[fpId]?.burdens || 0;
        const minRes = effect.targetMinResistance;
        matches = matches.filter((card) =>
            matchesResistanceFilter(
                card,
                burdens,
                { minResistance: minRes },
                G
            )
        );
    }
    if (effect.type === 'ADD_TEMP_STAT' && effect.bearing?.length) {
        matches = matches.filter((card) =>
            (card.attachments || []).some(
                (att) => att && cardMatchesTarget(att, effect.bearing!)
            )
        );
    }
    // perWoundOnSkirmishing : le bonus peut être +0 (aucune blessure) —
    // la carte reste jouable ; on ne filtre pas les cibles ici.
    if (effect.type === 'STACK_ON_CONTROLLED_SITE') {
        const sourceId = source.instanceId || source.id;
        // « Stack a besieger to make this strength +N » : pas soi-même.
        const alsoBuffsSelf = (ability.effects || []).some(
            (item) =>
                item.type === 'ADD_TEMP_STAT' && item.target === 'SELF'
        );
        return matches.filter(
            (card) =>
                card.type === 'MINION' &&
                card.kind === 'SHADOW' &&
                !card.isDead &&
                !(
                    alsoBuffsSelf &&
                    (card.instanceId || card.id) === sourceId
                ) &&
                Boolean(
                    (G.battlefield || []).some(
                        (c) =>
                            c &&
                            (c.instanceId === card.instanceId ||
                                c.id === card.id)
                    )
                )
        );
    }
    if (effect.type === 'PLAY_FROM_STACK' && Array.isArray(effect.target)) {
        const ownerId = abilityOwnerPlayerId(G, source);
        if (!ownerId) return [];
        const reduce = effect.twilightReduce || 0;
        const siteIndex = getCurrentSiteIndex(G);
        return getStackedMinionsOnControlledSites(
            G,
            ownerId,
            effect.target
        ).filter((card) => {
            const cost = Math.max(
                0,
                getEffectiveTwilightCost(
                    card,
                    siteIndex,
                    getWhileTwilightCostModifier(G, card),
                    getWhileRoamingPenaltyModifier(G, card)
                ) - reduce
            );
            return (G.twilightPool || 0) >= cost;
        });
    }
    if (
        (effect.type === 'ADD_TEMP_STAT' ||
            effect.type === 'ADD_TEMP_KEYWORD' ||
            effect.type === 'HEAL') &&
        effect.excludeSource
    ) {
        const excludeIds = new Set<string>();
        const sourceId = source.instanceId || source.id;
        if (sourceId) excludeIds.add(sourceId);
        // Attachement : « another companion » exclut le porteur, pas seulement
        // la carte attachée (Sting…).
        const bearer = findBearer(G, source);
        if (bearer) {
            const bearerId = bearer.instanceId || bearer.id;
            if (bearerId) excludeIds.add(bearerId);
        }
        matches = matches.filter(
            (card) => !excludeIds.has(card.instanceId || card.id)
        );
    }
    if (effect.type === 'WOUND' && effect.excludeRingBearer) {
        matches = matches.filter((card) => !isRingBearerCard(card));
    }
    if (effect.type === 'DISCARD' && effect.excludeRingBearer) {
        matches = matches.filter((card) => !isRingBearerCard(card));
    }
    if (effect.type === 'WOUND' && effect.match) {
        matches = matches.filter((card) =>
            cardMatchesTarget(card, effect.match!)
        );
    }
    if (effect.type === 'WOUND') {
        // Cible invalide (ex. Uplands / archerie) → absente des candidats ;
        // abilityHasLegalEffectTarget / halo refusent l’action entière.
        return matches.filter((card) => canCardTakeWound(G, card));
    }
    if (effect.type === 'EXHAUST' && effect.excludeRingBearer) {
        matches = matches.filter((card) => !isRingBearerCard(card));
    }
    if (effect.type === 'EXERT') {
        const need = effect.count || 1;
        return matches.filter(
            (card) => !card.isDead && getEffectiveVitality(card, G) > need
        );
    }
    if (effect.type === 'EXHAUST') {
        return matches.filter(
            (card) => !card.isDead && getEffectiveVitality(card, G) > 1
        );
    }
    if (effect.type === 'HEAL') {
        return matches.filter(isHealableCard);
    }
    if (effect.type === 'ADD_TEMP_STAT' && effect.skirmishingWith) {
        const filter = effect.skirmishingWith;
        matches = matches.filter((card) =>
            cardIsSkirmishingWith(G, card, filter)
        );
    }
    if (effect.type === 'REPLACE_IN_SKIRMISH') {
        const sourceId = source.instanceId || source.id;
        const fpId = G.fpPlayerId || '0';
        const burdens = G.players[fpId]?.burdens || 0;
        const sourceRes = getEffectiveResistance(source, burdens, G);
        return matches.filter((card) => {
            if (card.isDead) return false;
            const id = card.instanceId || card.id;
            if (!id || id === sourceId) return false;
            // Doit être le compagnon d’un combat non résolu.
            const inFight = (G.skirmishes || []).some(
                (sk) => !sk.resolved && sk.companionId === id
            );
            if (!inFight) return false;
            if (effect.lessResistanceThanSource) {
                if (getEffectiveResistance(card, burdens, G) >= sourceRes) {
                    return false;
                }
            }
            return true;
        });
    }
    return matches.filter((card) => !card.isDead);
}

/**
 * Cibles d’un coût à désigner (exert / défausse DNF, pas SELF / BEARER).
 * Unique nommé : le joueur désigne toujours (même une seule cible), pour pouvoir annuler.
 * 0 → impossible ; ≥1 → halo + flèche (main) ou clic (carte en jeu).
 */
type CostExertReq = NonNullable<
    NonNullable<Ability['cost']>[number]['exert']
>[number];

/**
 * Toutes les exigences d’exert à désigner (mode DESIGNATION).
 * Ex. Fallen Lord : Porteur + Nain → 2 clics (pas un spot auto).
 */
function getAllCostDesignationExertReqs(ability: Ability): CostExertReq[] {
    const reqs: CostExertReq[] = [];
    for (const opt of ability.cost || []) {
        for (const req of opt.exert || []) {
            if (req.target === 'SELF' || req.target === 'BEARER') continue;
            if (!Array.isArray(req.target)) continue;
            if (req.mode === 'DESIGNATION') reqs.push(req);
        }
    }
    return reqs;
}

/**
 * Première exigence d’exert qui demande une désignation joueur
 * (mode DESIGNATION, ou première nommé si aucune).
 */
function getPrimaryCostExertReq(ability: Ability): CostExertReq | undefined {
    const designated = getAllCostDesignationExertReqs(ability);
    if (designated.length > 0) return designated[0];
    for (const opt of ability.cost || []) {
        const req = opt.exert?.[0];
        if (!req || req.target === 'SELF' || req.target === 'BEARER') continue;
        if (!Array.isArray(req.target)) continue;
        return req;
    }
    return undefined;
}

/** Nombre de cibles de coût à désigner (N distincts, ou N exerts DESIGNATION). */
export function getCostDesignationCount(ability: Ability): number {
    const reqs = getAllCostDesignationExertReqs(ability);
    if (reqs.length > 0) {
        let total = 0;
        for (const req of reqs) {
            if (req.distinctTargets && (req.count || 1) > 1) {
                total += req.count || 1;
            } else {
                total += 1;
            }
        }
        return total;
    }
    const req = getPrimaryCostExertReq(ability);
    if (req?.distinctTargets && (req.count || 1) > 1) {
        return req.count || 1;
    }
    return 1;
}

function filterExertDesignationCandidates(
    G: GameState,
    source: CardState,
    req: CostExertReq,
    actingPlayerId: string | undefined,
    inCancelableSkirmish: ((card: CardState) => boolean) | null
): CardState[] {
    if (!Array.isArray(req.target)) return [];
    const count = req.count || 1;
    const needVitality = req.distinctTargets && count > 1 ? 1 : count;
    const sourceId = source.instanceId || source.id;
    return filterCostTargetsForActor(
        G,
        source,
        resolveCostTarget(G, source, req.target),
        actingPlayerId
    ).filter((card) => {
        if (req.excludeSource) {
            if ((card.instanceId || card.id) === sourceId) return false;
        }
        if (getEffectiveVitality(card, G) <= needVitality) return false;
        if (req.excludeKeywords?.length) {
            if (
                req.excludeKeywords.some(
                    (kw) => getKeywordValue(card, kw, G) >= 0
                )
            ) {
                return false;
            }
        }
        if (typeof req.minResistance === 'number' && req.minResistance > 0) {
            const fpId = G.fpPlayerId || '0';
            const burdens = G.players[fpId]?.burdens || 0;
            if (
                !matchesResistanceFilter(
                    card,
                    burdens,
                    { minResistance: req.minResistance },
                    G
                )
            ) {
                return false;
            }
        }
        if (inCancelableSkirmish && !inCancelableSkirmish(card)) {
            return false;
        }
        return true;
    });
}

/**
 * Filibert etc. : coût d’exert = la même carte que « involving that X »
 * du CANCEL_SKIRMISH → halo seulement sur les personnages déjà en escarmouche
 * (et salve acharnée si `requiresFierce`).
 */
function mustBeInCancelableSkirmish(
    G: GameState,
    ability: Ability
): ((card: CardState) => boolean) | null {
    const cancel = (ability.effects || []).find(
        (e) => e.type === 'CANCEL_SKIRMISH' && e.involving === 'COST_TARGET'
    );
    if (!cancel || cancel.type !== 'CANCEL_SKIRMISH') return null;
    return (card) =>
        Boolean(
            findSkirmishToCancel(G, card, 'SELF', {
                requiresFierce: cancel.requiresFierce,
            })
        );
}

/**
 * Cibles encore légales après des clics déjà faits (Fallen Lord : après le
 * Porteur → seulement les Nains ; après un Nain → seulement le Porteur).
 * « Exert 2 chasseurs » : même filtre, les autres chasseurs restent.
 */
export function getRemainingCostDesignationCandidates(
    G: GameState,
    source: CardState,
    ability: Ability,
    pickedIds: string[],
    actingPlayerId?: string
): CardState[] {
    const inCancelableSkirmish = mustBeInCancelableSkirmish(G, ability);
    const designationReqs = getAllCostDesignationExertReqs(ability);
    if (designationReqs.length === 0) {
        return getCostDesignationCandidates(
            G,
            source,
            ability,
            actingPlayerId
        ).filter((card) => {
            const id = card.instanceId || card.id;
            return Boolean(id && !pickedIds.includes(id));
        });
    }

    const unused = [...pickedIds];
    const unmet: CostExertReq[] = [];
    for (const req of designationReqs) {
        if (req.distinctTargets && (req.count || 1) > 1) {
            const need = req.count || 1;
            const candidates = filterExertDesignationCandidates(
                G,
                source,
                req,
                actingPlayerId,
                inCancelableSkirmish
            );
            let matched = 0;
            for (let i = unused.length - 1; i >= 0 && matched < need; i -= 1) {
                const id = unused[i]!;
                if (candidates.some((c) => (c.instanceId || c.id) === id || c.id === id)) {
                    unused.splice(i, 1);
                    matched += 1;
                }
            }
            // Une seule exigence multi-distincte : il reste need - matched.
            for (let i = matched; i < need; i += 1) {
                unmet.push(req);
            }
            continue;
        }
        const candidates = filterExertDesignationCandidates(
            G,
            source,
            req,
            actingPlayerId,
            inCancelableSkirmish
        );
        const matchIdx = unused.findIndex((id) =>
            candidates.some(
                (c) => (c.instanceId || c.id) === id || c.id === id
            )
        );
        if (matchIdx >= 0) {
            unused.splice(matchIdx, 1);
        } else {
            unmet.push(req);
        }
    }

    const picked = new Set(pickedIds);
    return uniqueCards(
        unmet.flatMap((req) =>
            filterExertDesignationCandidates(
                G,
                source,
                req,
                actingPlayerId,
                inCancelableSkirmish
            )
        )
    ).filter((card) => {
        const id = card.instanceId || card.id;
        return Boolean(id && !picked.has(id));
    });
}

export function getCostDesignationCandidates(
    G: GameState,
    source: CardState,
    ability: Ability,
    actingPlayerId?: string
): CardState[] {
    const inCancelableSkirmish = mustBeInCancelableSkirmish(G, ability);

    // Plusieurs exerts DESIGNATION (Fallen Lord : Porteur + Nain) → union.
    const designationReqs = getAllCostDesignationExertReqs(ability);
    if (designationReqs.length > 0) {
        return uniqueCards(
            designationReqs.flatMap((req) =>
                filterExertDesignationCandidates(
                    G,
                    source,
                    req,
                    actingPlayerId,
                    inCancelableSkirmish
                )
            )
        );
    }

    const req = getPrimaryCostExertReq(ability);
    if (req && req.target !== 'SELF' && req.target !== 'BEARER') {
        return uniqueCards(
            filterExertDesignationCandidates(
                G,
                source,
                req,
                actingPlayerId,
                inCancelableSkirmish
            )
        );
    }

    // Spot DESIGNATION :
    // - avec exert SELF/BEARER (Saruman) ;
    // - ou seul (site Northern Pelennor : désigner le lurker, effet COST_TARGET).
    const spotWithSelfExert = (ability.cost || []).find((opt) => {
        const exertSelf = opt.exert?.some(
            (e) => e.target === 'SELF' || e.target === 'BEARER'
        );
        if (!exertSelf) return false;
        return opt.spot?.some(
            (s) => Array.isArray(s.target) && s.mode === 'DESIGNATION'
        );
    });
    const spotOnlyDesignate = (ability.cost || []).find((opt) => {
        if (opt.exert?.length) return false;
        return opt.spot?.some(
            (s) => Array.isArray(s.target) && s.mode === 'DESIGNATION'
        );
    });
    const spotOption = spotWithSelfExert || spotOnlyDesignate;
    const spotReq = spotOption?.spot?.find(
        (s) => Array.isArray(s.target) && s.mode === 'DESIGNATION'
    );
    if (spotReq && Array.isArray(spotReq.target)) {
        const sourceId = source.instanceId || source.id;
        const bearer =
            spotReq.lessStrengthThanBearer || spotReq.minAttachments
                ? findBearer(G, source)
                : null;
        return uniqueCards(
            filterCostTargetsForActor(
                G,
                source,
                resolveCostTarget(G, source, spotReq.target),
                actingPlayerId
            ).filter((card) => {
                if (card.isDead) return false;
                // « another … » seulement — « an orc lurker minion » peut
                // désigner la source si elle matche (Stratège Orque).
                if (
                    spotReq.excludeSource &&
                    (card.instanceId || card.id) === sourceId
                ) {
                    return false;
                }
                if (
                    card.cannotBeAssignedToSkirmish &&
                    !card.suppressCharacterPlayRestrictionsUntil
                ) {
                    return false;
                }
                if (
                    typeof spotReq.minAttachments === 'number' &&
                    (card.attachments?.length || 0) < spotReq.minAttachments
                ) {
                    return false;
                }
                if (spotReq.lessStrengthThanBearer) {
                    if (!bearer) return false;
                    if (
                        getCalculatedStrength(G, card) >=
                        getCalculatedStrength(G, bearer)
                    ) {
                        return false;
                    }
                }
                return true;
            })
        );
    }

    const discardReq = (ability.cost || [])
        .flatMap((opt) => opt.discardFromPlay || [])
        .find((item) => Array.isArray(item.target));
    if (discardReq && Array.isArray(discardReq.target)) {
        const sourceId = source.instanceId || source.id;
        return uniqueCards(
            resolveCostTarget(G, source, discardReq.target).filter((card) => {
                if (card.isDead) return false;
                if (
                    discardReq.excludeSource &&
                    (card.instanceId === sourceId || card.id === sourceId)
                ) {
                    return false;
                }
                return true;
            })
        );
    }

    const removeTokens = (ability.cost || []).find(
        (opt) =>
            opt.removeCultureTokens &&
            opt.removeCultureTokens.from !== 'SELF'
    )?.removeCultureTokens;
    if (removeTokens) {
        const pool = getActiveCardsWithCultureTokens(
            G,
            removeTokens.culture,
            removeTokens.count
        );
        // Toujours désigner (même 1 carte) : étape halo avant la flèche d’effet.
        if (pool.length < 1) return [];
        return uniqueCards(pool);
    }

    return [];
}

/** Effets de premier niveau + ceux nichés dans un CHOOSE_ONE. */
function flattenAbilityEffectsForDesignation(
    ability: Ability
): Ability['effects'] {
    const out: Ability['effects'] = [];
    for (const item of ability.effects || []) {
        if (item.type === 'CHOOSE_ONE') {
            for (const option of item.options) {
                out.push(...option.effects);
            }
            continue;
        }
        out.push(item);
    }
    return out;
}

function chooseOneOptionRemoveBurdensLegal(
    G: GameState,
    source: CardState,
    ability: Ability,
    optionEffects: Ability['effects']
): boolean {
    const fpId = G.fpPlayerId || '0';
    const burdens = G.players[fpId]?.burdens || 0;
    for (const optEffect of optionEffects) {
        if (optEffect.type !== 'REMOVE_BURDENS') continue;
        if (areBurdenRemovalsForbidden(G)) return false;
        const need = optEffect.countFromSpot
            ? countFromSpotCost(G, source, ability)
            : optEffect.count || 0;
        if (burdens < need) return false;
    }
    return true;
}

export function getEffectDesignationCandidates(
    G: GameState,
    source: CardState,
    ability: Ability,
    /** Joueur qui active (Morannon : owner du site ≠ joueur qui reinforce). */
    actingPlayerId?: string
): CardState[] {
    // Effet porté par la cible du coût : pas de 2ᵉ désignation.
    const targeted = flattenAbilityEffectsForDesignation(ability).filter(
        (item) => 'target' in item && item.target != null
    );
    if (
        targeted.length > 0 &&
        targeted.every(
            (item) =>
                'target' in item && item.target === 'COST_TARGET'
        )
    ) {
        return [];
    }

    const winnerEffect = (ability.effects || []).find(
        (item) => 'target' in item && item.target === 'WINNER'
    );
    if (winnerEffect) {
        const matches = candidatesForEffect(G, source, ability, winnerEffect);
        if (matches.length <= 1) return [];
        return matches;
    }

    const transferSelf = (ability.effects || []).find(
        (item) => item.type === 'TRANSFER_SELF'
    );
    if (transferSelf && transferSelf.type === 'TRANSFER_SELF') {
        if (transferSelf.attachTo === 'SKIRMISHING_WITH') {
            const filter = transferSelf.skirmishingWith;
            if (!filter) return [];
            const matches = charactersSkirmishingWith(G, filter);
            if (matches.length < 1) return [];
            return uniqueCards(matches);
        }
        if (transferSelf.attachTo === 'TARGET') {
            const filter = transferSelf.attachTarget;
            if (!filter) return [];
            const matches = resolveCostTarget(G, source, filter).filter(
                (c) => c && !c.isDead
            );
            if (matches.length < 1) return [];
            return uniqueCards(matches);
        }
        // SKIRMISH_LOSER : un seul perdant typique → pas de désignation.
        return [];
    }

    const reinforce = (ability.effects || []).find(
        (item) => item.type === 'REINFORCE_CULTURE_TOKEN'
    );
    if (reinforce && reinforce.type === 'REINFORCE_CULTURE_TOKEN') {
        const ownerId =
            actingPlayerId || abilityOwnerPlayerId(G, source);
        if (!ownerId) return [];
        const matches = getReinforceCandidates(
            G,
            ownerId,
            reinforce.culture
        );
        // Toujours désigner (≥ 1) : UX annulation / confirmation même à une cible.
        if (matches.length < 1) return [];
        return uniqueCards(matches);
    }

    const stackOnSelf = (ability.effects || []).find(
        (item) => item.type === 'STACK_ON_SELF'
    );
    if (stackOnSelf && stackOnSelf.type === 'STACK_ON_SELF') {
        const matches = candidatesForEffect(G, source, ability, stackOnSelf);
        if (matches.length < 1) return [];
        return matches;
    }

    const takeFromStack = (ability.effects || []).find(
        (item) => item.type === 'TAKE_FROM_STACK'
    );
    if (takeFromStack && takeFromStack.type === 'TAKE_FROM_STACK') {
        const matches = candidatesForEffect(G, source, ability, takeFromStack);
        if (matches.length < 1) return [];
        return matches;
    }

    const playFromCardStack = (ability.effects || []).find(
        (item) => item.type === 'PLAY_FROM_CARD_STACK'
    );
    if (playFromCardStack && playFromCardStack.type === 'PLAY_FROM_CARD_STACK') {
        const matches = candidatesForEffect(
            G,
            source,
            ability,
            playFromCardStack
        );
        if (matches.length < 1) return [];
        return matches;
    }

    const playFromHand = (ability.effects || []).find(
        (item) => item.type === 'PLAY_FROM_HAND'
    );
    if (playFromHand && playFromHand.type === 'PLAY_FROM_HAND') {
        const ownerId =
            actingPlayerId || abilityOwnerPlayerId(G, source);
        if (!ownerId) return [];
        const playPhase = playPhaseForAbility(G, ownerId, ability);
        const attachHost =
            playFromHand.attachTo === 'SELF' ? source : null;
        const matches = getHandPlayCandidates(
            G,
            ownerId,
            playFromHand.target,
            playPhase,
            playFromHand.twilightReduce || 0,
            { ignoreDeadPileUniqueness: Boolean(playFromHand.ignoreDeadPile) },
            attachHost
        );
        if (matches.length < 1) return [];
        return uniqueCards(matches);
    }

    const putFromHandUnder = (ability.effects || []).find(
        (item) => item.type === 'PUT_FROM_HAND_UNDER_DECK'
    );
    if (putFromHandUnder && putFromHandUnder.type === 'PUT_FROM_HAND_UNDER_DECK') {
        const ownerId =
            actingPlayerId || abilityOwnerPlayerId(G, source);
        if (!ownerId) return [];
        const hand = G.players[ownerId]?.hand || [];
        const matches = hand.filter(
            (card) =>
                card && cardMatchesTarget(card, putFromHandUnder.target)
        );
        if (matches.length < 1) return [];
        return uniqueCards(matches);
    }

    // Pioche / défausse : pas de halo plateau (overlay dédié).
    if (
        (ability.effects || []).some(
            (item) =>
                item.type === 'PLAY_FROM_DECK_OR_DISCARD' ||
                item.type === 'TAKE_FROM_DISCARD' ||
                item.type === 'PLACE_FROM_DISCARD_ON_DECK'
        )
    ) {
        return [];
    }

    if (
        (ability.effects || []).some(
            (item) =>
                item.type === 'REVEAL_OWN_TOP' ||
                item.type === 'REVEAL_OWN_UNTIL'
        )
    ) {
        return [];
    }

    const revealTop = (ability.effects || []).find(
        (item) => item.type === 'REVEAL_OPPONENT_TOP'
    );
    if (revealTop && revealTop.type === 'REVEAL_OPPONENT_TOP') {
        const place = revealTop.perFreePeoplesCard;
        if (!place || place.type !== 'PLACE_CULTURE_TOKEN') return [];
        const ownerId = abilityOwnerPlayerId(G, source);
        if (!ownerId) return [];
        const conditions = (G.players[ownerId]?.supportArea || []).filter(
            (c) =>
                c &&
                c.type === 'CONDITION' &&
                tokenCountOnCard(c, place.culture) > 0
        );
        // Désigner seulement s’il y a plusieurs situations éligibles.
        return conditions.length > 1 ? conditions : [];
    }

    const forceAssign = (ability.effects || []).find(
        (item) => item.type === 'FORCE_ASSIGN'
    );
    if (forceAssign && forceAssign.type === 'FORCE_ASSIGN') {
        // Desertion : compagnon = porteur — pas de désignation d’effet.
        if (forceAssign.companion === 'BEARER') {
            return [];
        }
        // Southron Commander : Porteur unique → résolution directe.
        if (Array.isArray(forceAssign.companion)) {
            const flat = forceAssign.companion.flat();
            if (flat.length === 1 && flat[0] === 'RING-BEARER') {
                return [];
            }
        }
        return candidatesForEffect(G, source, ability, {
            type: 'WOUND',
            count: 1,
            target: forceAssign.companion,
            excludeRingBearer: forceAssign.excludeRingBearer,
        });
    }

    const returnAtts = (ability.effects || []).find(
        (item) => item.type === 'RETURN_ATTACHMENTS_TO_HAND'
    );
    if (returnAtts && returnAtts.type === 'RETURN_ATTACHMENTS_TO_HAND') {
        if (
            returnAtts.host === 'COST_TARGET' ||
            returnAtts.host === 'BEARER' ||
            returnAtts.host === 'SELF'
        ) {
            return [];
        }
        return candidatesForEffect(G, source, ability, {
            type: 'WOUND',
            count: 1,
            target: returnAtts.host,
        });
    }

    const forbidAssign = (ability.effects || []).find(
        (item) => item.type === 'FORBID_ASSIGN'
    );
    if (forbidAssign && forbidAssign.type === 'FORBID_ASSIGN') {
        return candidatesForEffect(G, source, ability, {
            type: 'WOUND',
            count: 1,
            target: forbidAssign.target,
        });
    }

    const returnHand = (ability.effects || []).find(
        (item) => item.type === 'RETURN_TO_HAND'
    );
    if (returnHand && returnHand.type === 'RETURN_TO_HAND') {
        // Rush of Steeds… : cible = source de la capacité en cours — pas de halo.
        if (returnHand.target === 'PENDING_ABILITY_SOURCE') {
            return [];
        }
        return candidatesForEffect(G, source, ability, {
            type: 'WOUND',
            count: 1,
            target: returnHand.target,
        });
    }

    const woundInvolving = (ability.effects || []).find(
        (item) => item.type === 'WOUND' && item.involving
    );
    if (
        woundInvolving &&
        woundInvolving.type === 'WOUND' &&
        woundInvolving.involving
    ) {
        // COST_TARGET : la cible d’effet dépend du coût — désignation après
        // (ou auto si 1 adversaire). Pas de halo d’effet avant le coût.
        if (woundInvolving.involving === 'COST_TARGET') {
            return [];
        }
        const fighters = resolveCostTarget(
            G,
            source,
            woundInvolving.involving
        );
        const opponents: CardState[] = [];
        for (const fighter of fighters) {
            for (const opp of resolveSkirmishingOpponents(G, fighter)) {
                if (
                    woundInvolving.match &&
                    !cardMatchesTarget(opp, woundInvolving.match)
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
        return opponents.filter((c) => canCardTakeWound(G, c));
    }

    // DISCARD_ALL / EXERT all / HEAL all / WOUND all : pas de désignation —
    // on applique tout d’un coup.
    // HEAL onePerCulture : désignation (1 compagnon blessé par culture).
    // DISCARD / EXERT chooser FREE_PEOPLE : pending dédié (pas de halo Ombre).
    const effect = flattenAbilityEffectsForDesignation(ability).find(
        (item) =>
            item.type !== 'DISCARD_ALL' &&
            item.type !== 'PLAY_FROM_DECK_OR_DISCARD' &&
            item.type !== 'PLAY_FROM_HAND' &&
            item.type !== 'TAKE_FROM_DISCARD' &&
            item.type !== 'PLACE_FROM_DISCARD_ON_DECK' &&
            item.type !== 'REVEAL_OPPONENT_TOP' &&
            item.type !== 'REVEAL_OWN_TOP' &&
            // KILL / WOUND|EXERT|EXHAUST SKIRMISHING : combat fixe la cible.
            item.type !== 'KILL' &&
            !(
                (item.type === 'WOUND' ||
                    item.type === 'EXERT' ||
                    item.type === 'EXHAUST') &&
                item.target === 'SKIRMISHING'
            ) &&
            !(item.type === 'EXERT' && item.all) &&
            !(item.type === 'HEAL' && item.all && !item.onePerCulture) &&
            !(item.type === 'WOUND' && item.all) &&
            !(item.type === 'ADD_TEMP_STAT' && item.all) &&
            !(item.type === 'DISCARD' && item.chooser === 'FREE_PEOPLE') &&
            !(item.type === 'DISCARD' && item.borneBy === 'LAST_TARGET') &&
            !(item.type === 'EXERT' && item.chooser === 'FREE_PEOPLE') &&
            'target' in item &&
            (Array.isArray(item.target) || item.target === 'SKIRMISHING')
    );
    if (!effect) return [];
    return candidatesForEffect(G, source, ability, effect);
}

/** Cibles pour `pendingFpDiscard` (Dol Guldur défausse / Arc affaiblir…). */
export function getFpDiscardCandidates(
    G: GameState,
    source: CardState,
    ability: Ability
): CardState[] {
    const effect = (ability.effects || []).find(
        (item) =>
            (item.type === 'DISCARD' || item.type === 'EXERT') &&
            item.chooser === 'FREE_PEOPLE'
    );
    if (
        !effect ||
        (effect.type !== 'DISCARD' && effect.type !== 'EXERT')
    ) {
        return [];
    }
    return candidatesForEffect(G, source, ability, effect);
}

export function getDesignationCandidates(
    G: GameState,
    source: CardState,
    ability: Ability
): CardState[] {
    const cost = getCostDesignationCandidates(G, source, ability);
    if (cost.length > 0) return cost;
    return getEffectDesignationCandidates(G, source, ability);
}

/**
 * Nom propre (casse mixte, ex. « Gandalf ») — pas une classe UPPERCASE.
 * Même critère que collectAbilities / matchers.
 */
function isProperNameToken(token: string): boolean {
    const trim = token.trim();
    const upper = trim.toUpperCase();
    return (
        trim !== upper &&
        !/^bearer$/i.test(trim) &&
        /[a-zà-ÿ]/i.test(trim)
    );
}

/** Filtre DNF uniquement des noms propres (« Gandalf », « Gollum or Sméagol »). */
function dnfIsProperNameOnly(target: string[][]): boolean {
    return (
        target.length > 0 &&
        target.every(
            (group) =>
                group.length > 0 &&
                group.every((token) => isProperNameToken(token))
        )
    );
}

/**
 * Coût : affaiblir un personnage nommé (pas « un Homme », pas multi distinct).
 * Une seule cible possible → pas d’étape de ciblage.
 */
function costExertIsProperNameOnly(ability: Ability): boolean {
    const req = getPrimaryCostExertReq(ability);
    if (!req || !Array.isArray(req.target)) return false;
    if (req.distinctTargets && (req.count || 1) > 1) return false;
    return dnfIsProperNameOnly(req.target);
}

/**
 * Effet : blessure / exhaust / affaiblir un personnage nommé.
 * (« soigner Aragorn », « force +2 à Gandalf » restent à désigner si besoin).
 */
function effectAttackIsProperNameOnly(ability: Ability): boolean {
    return (ability.effects || []).some((effect) => {
        if (
            effect.type !== 'WOUND' &&
            effect.type !== 'EXHAUST' &&
            effect.type !== 'EXERT'
        ) {
            return false;
        }
        if (effect.type === 'EXERT' && effect.all) return false;
        if (
            effect.type === 'EXERT' &&
            effect.multiCount &&
            effect.multiCount > 1
        ) {
            return false;
        }
        if (!('target' in effect) || !Array.isArray(effect.target)) {
            return false;
        }
        return dnfIsProperNameOnly(effect.target);
    });
}

export function abilityNeedsCostDesignation(
    G: GameState,
    source: CardState,
    ability: Ability,
    actingPlayerId?: string
): boolean {
    const need = getCostDesignationCount(ability);
    const candidates = getCostDesignationCandidates(
        G,
        source,
        ability,
        actingPlayerId
    );
    if (candidates.length < need) return false;
    // « Affaiblir Gandalf » : une seule cible → paiement direct.
    if (
        need === 1 &&
        candidates.length === 1 &&
        costExertIsProperNameOnly(ability)
    ) {
        return false;
    }
    return true;
}

export function abilityNeedsEffectDesignation(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    // SKIRMISHING (KILL / WOUND…) : le combat fixe la cible — pas de halo.
    // (Mûmak Commander, Guerrier du désert… : un compagnon face au séide.)
    const targetedEffects = (ability.effects || []).filter(
        (item) => 'target' in item && item.target != null
    );
    if (
        targetedEffects.length > 0 &&
        targetedEffects.every(
            (item) => (item as { target?: unknown }).target === 'SKIRMISHING'
        )
    ) {
        return false;
    }
    const candidates = getEffectDesignationCandidates(G, source, ability);
    if (candidates.length < 1) return false;
    // « Blesser Aragorn » : une seule cible → résolution directe.
    if (
        candidates.length === 1 &&
        effectAttackIsProperNameOnly(ability)
    ) {
        return false;
    }
    return true;
}

/**
 * Flèche jaune = attaque directe personnage → personnage
 * (blessure, exhaust, exert en effet). Rien d’autre.
 */
export function abilityEffectWantsTargetingArrow(ability: Ability): boolean {
    return (ability.effects || []).some(
        (effect) =>
            effect.type === 'EXHAUST' ||
            effect.type === 'WOUND' ||
            effect.type === 'EXERT'
    );
}

/** Nombre de cibles d’effet à désigner (1, ou min(X, blessés) si multi). */
export function getEffectDesignationCount(
    G: GameState,
    source: CardState,
    ability: Ability
): number {
    // Masse (WOUND/HEAL/EXERT all…) : pas de désignation d’effet.
    if (
        (ability.effects || []).some(
            (item) =>
                (item.type === 'WOUND' && item.all) ||
                (item.type === 'HEAL' && item.all && !item.onePerCulture) ||
                (item.type === 'EXERT' && item.all) ||
                (item.type === 'ADD_TEMP_STAT' && item.all) ||
                item.type === 'DISCARD_ALL'
        )
    ) {
        return 0;
    }
    // Effet porté par le coût (Courroux Sanguinaire…) : pas de 2ᵉ halo.
    // FORCE_ASSIGN : minion = COST_TARGET mais le compagnon reste à désigner
    // (Saruman 0P11 / 3C69) — ne pas compter ça comme « tout est dans le coût ».
    if (
        (ability.effects || []).some(
            (item) =>
                (item.type === 'WOUND' && item.involving === 'COST_TARGET') ||
                ('target' in item && item.target === 'COST_TARGET') ||
                ('host' in item && item.host === 'COST_TARGET')
        )
    ) {
        return 0;
    }
    const forceAssign = (ability.effects || []).find(
        (item) => item.type === 'FORCE_ASSIGN'
    );
    if (forceAssign && forceAssign.type === 'FORCE_ASSIGN') {
        if (forceAssign.companion === 'BEARER') return 0;
        if (Array.isArray(forceAssign.companion)) {
            const flat = forceAssign.companion.flat();
            if (flat.length === 1 && flat[0] === 'RING-BEARER') return 0;
        }
        return getEffectDesignationCandidates(G, source, ability).length > 0
            ? 1
            : 0;
    }
    const onePerCulture = (ability.effects || []).find(
        (item) => item.type === 'HEAL' && item.onePerCulture
    );
    if (onePerCulture && onePerCulture.type === 'HEAL') {
        const available = candidatesForEffect(
            G,
            source,
            ability,
            onePerCulture
        );
        const cultures = new Set(
            available
                .map((card) => card.culture)
                .filter((c): c is NonNullable<typeof c> => Boolean(c))
        );
        return cultures.size;
    }
    const heal = (ability.effects || []).find(
        (item) =>
            item.type === 'HEAL' &&
            (item.multiFromSpot ||
                (typeof item.multiCount === 'number' && item.multiCount > 1))
    );
    if (heal && heal.type === 'HEAL') {
        const cap = heal.multiFromSpot
            ? countFromSpotCost(G, source, ability)
            : heal.multiCount || 1;
        const available = candidatesForEffect(G, source, ability, heal).length;
        return Math.min(Math.max(0, cap), available);
    }
    const discardMulti = (ability.effects || []).find(
        (item) =>
            item.type === 'DISCARD' &&
            !item.chooser &&
            Array.isArray(item.target) &&
            ((item.count || 1) > 1 || Boolean(item.countIfSpot))
    );
    if (discardMulti && discardMulti.type === 'DISCARD') {
        // CR : autant que possible, ignorer le reste (New-awakened…).
        // Enquëa : 2 si spot N situations FP, sinon 1.
        let cap = discardMulti.count || 1;
        if (discardMulti.countIfSpot) {
            const spotted = resolveCostTarget(
                G,
                source,
                discardMulti.countIfSpot.target
            ).filter((c) => c && !c.isDead).length;
            if (spotted >= discardMulti.countIfSpot.min) {
                cap = discardMulti.countIfSpot.count;
            }
        }
        const available = candidatesForEffect(
            G,
            source,
            ability,
            discardMulti
        ).length;
        return Math.min(Math.max(0, cap), available);
    }
    return 1;
}

export function abilityHasLegalEffectTarget(
    G: GameState,
    source: CardState,
    ability: Ability,
    actingPlayerId?: string
): boolean {
    for (const effect of ability.effects || []) {
        if (effect.type === 'MAKE_RING_BEARER') {
            if (isRingBearerCard(source)) return false;
            continue;
        }
        if (effect.type === 'BECOME_MINION') {
            if (source.type !== 'CONDITION' || source.animatedMinion) {
                return false;
            }
            continue;
        }
        if (effect.type === 'CLEAR_CULTURE_TOKENS') {
            continue;
        }
        if (effect.type === 'TRANSFER_SELF') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const player = G.players[ownerId];
            if (!player) return false;
            const sourceId = source.instanceId || source.id;
            const inSupport = (player.supportArea || []).some(
                (c) => c && (c.instanceId || c.id) === sourceId
            );
            const inDiscard = (player.discard || []).some(
                (c) => c && (c.instanceId || c.id) === sourceId
            );
            const zoneOk =
                (effect.from.includes('SUPPORT') && inSupport) ||
                (effect.from.includes('DISCARD') && inDiscard);
            if (!zoneOk) return false;
            if (effect.attachTo === 'SKIRMISHING_WITH') {
                const filter = effect.skirmishingWith;
                if (!filter) return false;
                if (charactersSkirmishingWith(G, filter).length < 1) {
                    return false;
                }
            } else if (effect.attachTo === 'TARGET') {
                const filter = effect.attachTarget;
                if (!filter) return false;
                if (
                    resolveCostTarget(G, source, filter).filter(
                        (c) => c && !c.isDead
                    ).length < 1
                ) {
                    return false;
                }
            } else if (effect.attachTo === 'SKIRMISH_LOSER') {
                if (
                    !(G.pendingLosesSkirmish?.loserIds?.length) &&
                    G.pendingEvent?.type !== 'WINS_SKIRMISH'
                ) {
                    return false;
                }
            }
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
                if (involving.length === 0) return false;
            }
            continue;
        }
        if (effect.type === 'CHOOSE_ONE') {
            const anyLegal = effect.options.some((option) => {
                if (!chooseOneOptionMeetsVitalityGate(G, source, option)) {
                    return false;
                }
                for (const optEffect of option.effects) {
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
                        ).filter(isHealableCard);
                        if (targets.length === 0) return false;
                    }
                    if (
                        optEffect.type === 'ADD_TEMP_STAT' &&
                        Array.isArray(optEffect.target) &&
                        !optEffect.all &&
                        candidatesForEffect(G, source, ability, optEffect)
                            .length < 1
                    ) {
                        return false;
                    }
                }
                if (
                    !chooseOneOptionRemoveBurdensLegal(
                        G,
                        source,
                        ability,
                        option.effects
                    )
                ) {
                    return false;
                }
                return true;
            });
            if (!anyLegal) return false;
            continue;
        }
        if (effect.type === 'PUT_HAND_UNDER_DECK') {
            continue;
        }
        if (effect.type === 'REVEAL_HAND') {
            continue;
        }
        if (effect.type === 'DISCARD_FROM_HAND') {
            if (effect.atRandom) {
                const whose = effect.whose || 'OWNER';
                const fpId = G.fpPlayerId || '0';
                const shadowId = fpId === '0' ? '1' : '0';
                const ownerId =
                    whose === 'FREE_PEOPLES'
                        ? fpId
                        : whose === 'SHADOW'
                          ? shadowId
                          : abilityOwnerPlayerId(G, source);
                if (!ownerId) return false;
                const hand = G.players[ownerId]?.hand || [];
                if (hand.length < (effect.count || 1)) return false;
            }
            continue;
        }
        if (
            'target' in effect &&
            effect.target === 'COST_TARGET'
        ) {
            continue;
        }
        if (effect.type === 'REPLACE_SITE') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (effect.scope === 'REGION') {
                if (
                    !canReplaceSiteInCurrentRegionForPlayer(
                        G,
                        ownerId,
                        effect.siteKeyword
                    )
                ) {
                    return false;
                }
                continue;
            }
            if (effect.scope === 'OPPONENT') {
                if (
                    !canReplaceOpponentPathSiteForPlayer(
                        G,
                        ownerId,
                        effect.siteKeyword
                    )
                ) {
                    return false;
                }
                continue;
            }
            if (
                !canReplaceCurrentSite(G, ownerId, effect.siteKeyword)
            ) {
                return false;
            }
            continue;
        }
        if (effect.type === 'PLAY_NEXT_SITE') {
            const ownerId = playNextSiteDeckPlayerId(
                G,
                source,
                actingPlayerId
            );
            if (!ownerId) return false;
            if (!canPlayNextSiteFromDeck(G, ownerId)) {
                return false;
            }
            continue;
        }
        if (effect.type === 'FORCE_ASSIGN') {
            // Séide (coût spot DESIGNATION / SELF) + compagnon cible.
            if (effect.minion === 'COST_TARGET') {
                if (
                    getCostDesignationCandidates(
                        G,
                        source,
                        ability,
                        actingPlayerId
                    ).length < 1
                ) {
                    return false;
                }
            } else if (effect.minion === 'SELF') {
                if (
                    source.type !== 'MINION' ||
                    (source.cannotBeAssignedToSkirmish &&
                        !source.suppressCharacterPlayRestrictionsUntil)
                ) {
                    return false;
                }
            }
            if (effect.companion === 'BEARER') {
                if (!findBearer(G, source)) return false;
            } else if (
                Array.isArray(effect.companion) &&
                effect.companion.flat().length === 1 &&
                effect.companion.flat()[0] === 'RING-BEARER'
            ) {
                // Porteur unique : pas de liste de désignation.
                if (
                    resolveCostTarget(G, source, effect.companion).filter(
                        (c) => c && !c.isDead && c.type === 'COMPANION'
                    ).length < 1
                ) {
                    return false;
                }
            } else if (
                getEffectDesignationCandidates(
                    G,
                    source,
                    ability,
                    actingPlayerId
                ).length < 1
            ) {
                return false;
            }
            continue;
        }
        if (effect.type === 'RETURN_ATTACHMENTS_TO_HAND') {
            if (effect.host === 'COST_TARGET') {
                if (
                    getCostDesignationCandidates(
                        G,
                        source,
                        ability,
                        actingPlayerId
                    ).length < 1
                ) {
                    return false;
                }
            } else if (effect.host === 'BEARER') {
                if (!findBearer(G, source)) return false;
            } else if (effect.host === 'SELF') {
                // ok
            } else if (
                getEffectDesignationCandidates(
                    G,
                    source,
                    ability,
                    actingPlayerId
                ).length < 1
            ) {
                return false;
            }
            continue;
        }
        if (effect.type === 'FORBID_ASSIGN') {
            if (candidatesForEffect(G, source, ability, effect).length < 1) {
                return false;
            }
            continue;
        }
        if (effect.type === 'RETURN_TO_HAND') {
            if (effect.target === 'PENDING_ABILITY_SOURCE') {
                const pending = G.pendingEvent;
                if (pending?.type !== 'ABOUT_TO_USE_ABILITY') return false;
                if (
                    !findTargetCard(G, pending.sourceInstanceId)
                ) {
                    return false;
                }
                continue;
            }
            if (candidatesForEffect(G, source, ability, effect).length < 1) {
                return false;
            }
            continue;
        }
        if (effect.type === 'EXCHANGE_SITE') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (!canExchangeOwnedPathSite(G, ownerId)) return false;
            continue;
        }
        if (effect.type === 'TAKE_CONTROL_SITE') {
            if (!canTakeControlOfASite(G)) return false;
            continue;
        }
        if (effect.type === 'FORCE_CHOOSE_MOVE_AGAIN') {
            continue;
        }
        if (effect.type === 'LIBERATE_SITE') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (!canLiberateASite(G, ownerId)) return false;
            continue;
        }
        if (effect.type === 'STACK_ON_CONTROLLED_SITE') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (getSitesControlledBy(G, ownerId).length === 0) return false;
            if (Array.isArray(effect.target)) {
                if (candidatesForEffect(G, source, ability, effect).length < 1) {
                    return false;
                }
                continue;
            }
            if (findStackedCardSite(G, source.instanceId || source.id)) {
                return false;
            }
            continue;
        }
        if (
            effect.type === 'STACK_ON_SELF' ||
            effect.type === 'TAKE_FROM_STACK' ||
            effect.type === 'PLAY_FROM_CARD_STACK'
        ) {
            if (candidatesForEffect(G, source, ability, effect).length < 1) {
                return false;
            }
            continue;
        }
        if (effect.type === 'PLAY_FROM_HAND') {
            const ownerId =
                actingPlayerId || abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const playPhase = playPhaseForAbility(G, ownerId, ability);
            const attachHost =
                effect.attachTo === 'SELF' ? source : null;
            if (
                getHandPlayCandidates(
                    G,
                    ownerId,
                    effect.target,
                    playPhase,
                    effect.twilightReduce || 0,
                    {
                        ignoreDeadPileUniqueness: Boolean(
                            effect.ignoreDeadPile
                        ),
                    },
                    attachHost
                ).length < 1
            ) {
                return false;
            }
            continue;
        }
        if (effect.type === 'PUT_FROM_HAND_UNDER_DECK') {
            const ownerId =
                actingPlayerId || abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const hand = G.players[ownerId]?.hand || [];
            if (
                !hand.some(
                    (card) =>
                        card && cardMatchesTarget(card, effect.target)
                )
            ) {
                return false;
            }
            continue;
        }
        if (effect.type === 'PLAY_FROM_DECK_OR_DISCARD') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const attachHost =
                effect.attachTo === 'SELF' ? source : null;
            const hostFilter = Array.isArray(effect.attachTo)
                ? effect.attachTo
                : null;
            const playPhase = playPhaseForAbility(G, ownerId, ability);
            if (
                getDeckOrDiscardPlayCandidates(
                    G,
                    ownerId,
                    effect.target,
                    playPhase,
                    attachHost,
                    effect.from || 'DECK_OR_DISCARD',
                    hostFilter,
                    effect.twilightReduce || 0
                ).length < 1
            ) {
                return false;
            }
            continue;
        }
        if (effect.type === 'TAKE_FROM_DISCARD') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const discard = G.players[ownerId]?.discard || [];
            const hits = discard.filter(
                (card) => card && cardMatchesTarget(card, effect.target)
            );
            if (hits.length < 1) return false;
            continue;
        }
        if (effect.type === 'PLACE_FROM_DISCARD_ON_DECK') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const discard = G.players[ownerId]?.discard || [];
            const hits = discard.filter((card) => {
                if (!card || !cardMatchesTarget(card, effect.target)) {
                    return false;
                }
                if (!effect.lastPlayed) return true;
                const lastId = G.lastPlayedCardId;
                return (
                    Boolean(lastId) &&
                    (card.instanceId === lastId || card.id === lastId)
                );
            });
            if (hits.length < 1) return false;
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
            const deckLen = G.players[opponentId]?.deck?.length || 0;
            if (deckLen < 1) return false;
            continue;
        }
        if (effect.type === 'REVEAL_OWN_TOP') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            const deckLen = G.players[ownerId]?.deck?.length || 0;
            if (deckLen < 1) return false;
            continue;
        }
        if (effect.type === 'REVEAL_OWN_UNTIL') {
            if (candidatesForEffect(G, source, ability, effect).length < 1) {
                return false;
            }
            continue;
        }
        if (effect.type === 'PLAY_FROM_STACK') {
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (Array.isArray(effect.target)) {
                if (candidatesForEffect(G, source, ability, effect).length < 1) {
                    return false;
                }
                continue;
            }
            if (!isCardStackedOnControlledSite(G, source, ownerId)) {
                return false;
            }
            const reduce = effect.twilightReduce || 0;
            const cost = Math.max(
                0,
                getEffectiveTwilightCost(
                    source,
                    getCurrentSiteIndex(G),
                    getWhileTwilightCostModifier(G, source),
                    getWhileRoamingPenaltyModifier(G, source)
                ) - reduce
            );
            if ((G.twilightPool || 0) < cost) return false;
            continue;
        }
        if (effect.type === 'REMOVE_BURDENS' && areBurdenRemovalsForbidden(G)) {
            return false;
        }
        if (effect.type === 'HEAL' && areHealsForbidden(G)) {
            return false;
        }
        if (
            effect.type === 'REMOVE_TWILIGHT' ||
            effect.type === 'REMOVE_BURDENS' ||
            effect.type === 'ADD_BURDENS' ||
            effect.type === 'REMOVE_THREATS' ||
            effect.type === 'ADD_THREATS' ||
            effect.type === 'PREVENT_WOUND' ||
            effect.type === 'PREVENT_DISCARD' ||
            effect.type === 'PREVENT_BURDEN' ||
            effect.type === 'CANCEL_ABILITY_EFFECT'
        ) {
            continue;
        }
        if (effect.type === 'REINFORCE_CULTURE_TOKEN') {
            if (areCultureTokenChangesForbidden(G)) return false;
            const ownerId = abilityOwnerPlayerId(G, source);
            if (!ownerId) return false;
            if (
                !canReinforce(
                    G,
                    ownerId,
                    effect.culture,
                    effect.count || 1
                )
            ) {
                return false;
            }
            continue;
        }
        if (effect.type === 'WOUND' && effect.involving) {
            if (effect.involving === 'COST_TARGET') {
                // Au moins un candidat de coût avec un adversaire blessable.
                const costCards = getCostDesignationCandidates(
                    G,
                    source,
                    ability,
                    actingPlayerId
                );
                const anyOpp = costCards.some((fighter) =>
                    resolveSkirmishingOpponents(G, fighter).some(
                        (opp) =>
                            canCardTakeWound(G, opp) &&
                            (!effect.match ||
                                cardMatchesTarget(opp, effect.match))
                    )
                );
                if (!anyOpp) return false;
                continue;
            }
            // Involving classe (Coup Tourbillonnant…) : halo = adversaires.
            if (
                getEffectDesignationCandidates(
                    G,
                    source,
                    ability,
                    actingPlayerId
                ).length < 1
            ) {
                return false;
            }
            continue;
        }
        if (effect.type === 'CANCEL_SKIRMISH') {
            let involvingSource = source;
            let involving = effect.involving;
            if (involving === 'COST_TARGET') {
                // Combat acharné = 2ᵉ salve ; halo = mêmes cibles que l’annulation.
                if (effect.requiresFierce && !G.isFierceAssignment) {
                    return false;
                }
                if (
                    getCostDesignationCandidates(
                        G,
                        source,
                        ability,
                        actingPlayerId
                    ).length < 1
                ) {
                    return false;
                }
                continue;
            }
            if (
                !findSkirmishToCancel(G, involvingSource, involving, {
                    requiresFierce: effect.requiresFierce,
                    requiresMinionStrengthLessThanCompanionResistance:
                        effect.requiresMinionStrengthLessThanCompanionResistance,
                })
            ) {
                return false;
            }
            continue;
        }
        if (
            effect.type === 'HEAL' &&
            (effect.onePerCulture ||
                effect.multiFromSpot ||
                (typeof effect.multiCount === 'number' && effect.multiCount > 1))
        ) {
            if (candidatesForEffect(G, source, ability, effect).length < 1) {
                return false;
            }
            continue;
        }
        if (
            effect.type === 'DISCARD' &&
            !effect.chooser &&
            Array.isArray(effect.target) &&
            (effect.count || 1) > 1
        ) {
            // Effet partiel OK (0 ou 1 cible) — CR « as much as you can ».
            continue;
        }
        // Dol Guldur / Long Battle Bow… : le FP désignera ensuite.
        if (
            (effect.type === 'DISCARD' || effect.type === 'EXERT') &&
            effect.chooser === 'FREE_PEOPLE'
        ) {
            if (getFpDiscardCandidates(G, source, ability).length < 1) {
                return false;
            }
            continue;
        }
        if (effect.type === 'HEAL' && effect.all) {
            continue;
        }
        if (effect.type === 'WOUND' && effect.all) {
            continue;
        }
        if (effect.type === 'ADD_TEMP_STAT' && effect.all) {
            continue;
        }
        if (
            effect.type === 'DISCARD' &&
            (effect.optional || effect.borneBy === 'LAST_TARGET')
        ) {
            continue;
        }
        if (effect.type === 'FORBID_SKIRMISH_ACTIONS') {
            continue;
        }
        if (!('target' in effect)) continue;
        if (effect.target === 'SELF' || effect.target === 'BEARER') {
            if (effect.type === 'WOUND') {
                const card = resolveAbilityTarget(G, source, effect.target);
                if (!card || !canCardTakeWound(G, card)) return false;
            }
            if (effect.type === 'HEAL') {
                const card = resolveAbilityTarget(G, source, effect.target);
                if (!card || !isHealableCard(card)) return false;
            }
            if (effect.type === 'REMOVE_CULTURE_TOKEN') {
                if (areCultureTokenChangesForbidden(G)) return false;
                const card = resolveAbilityTarget(G, source, effect.target);
                if (
                    !card ||
                    tokenCountOnCard(card, effect.culture) <
                        (effect.count || 1)
                ) {
                    return false;
                }
            }
            if (effect.type === 'PLACE_CULTURE_TOKEN') {
                if (areCultureTokenChangesForbidden(G)) return false;
                const card = resolveAbilityTarget(G, source, effect.target);
                if (!card) return false;
            }
            if (effect.type === 'ADD_TEMP_STAT' && effect.limit != null) {
                const used = (G.tempModifiers || [])
                    .filter((mod) => mod.id.startsWith(`${ability.id}:`))
                    .reduce((sum, mod) => sum + mod.value, 0);
                if (used + effect.value > effect.limit) return false;
            }
            // Troop of Uruk-hai : une arme ne peut pas donner de +force.
            if (
                effect.type === 'ADD_TEMP_STAT' &&
                effect.stat === 'STRENGTH' &&
                isWeaponAttachment(source)
            ) {
                const beneficiary = resolveAbilityTarget(
                    G,
                    source,
                    effect.target
                );
                if (
                    beneficiary &&
                    isWeaponStrengthSuppressed(G, beneficiary)
                ) {
                    return false;
                }
            }
            if (
                effect.type === 'ADD_TEMP_STAT' &&
                effect.perCultureTokensOnSelf
            ) {
                if (
                    tokenCountOnCard(
                        source,
                        effect.perCultureTokensOnSelf.culture
                    ) < 1
                ) {
                    return false;
                }
            }
            continue;
        }
        if (effect.type === 'ADD_TEMP_STAT' && effect.limit != null) {
            const used = (G.tempModifiers || [])
                .filter((mod) => mod.id.startsWith(`${ability.id}:`))
                .reduce((sum, mod) => sum + mod.value, 0);
            if (used + effect.value > effect.limit) return false;
        }
        if (
            effect.type === 'ADD_TEMP_STAT' &&
            effect.perCultureTokensOnSelf &&
            tokenCountOnCard(
                source,
                effect.perCultureTokensOnSelf.culture
            ) < 1
        ) {
            return false;
        }
        if (effect.type === 'ADD_TEMP_STAT' && effect.perCardsInHand) {
            const ownerId = abilityOwnerPlayerId(G, source);
            const playerId =
                effect.perCardsInHand.whose === 'FREE_PEOPLES'
                    ? G.fpPlayerId || '0'
                    : ownerId;
            if (!playerId) return false;
            const hand = G.players[playerId]?.hand || [];
            const match = effect.perCardsInHand.match;
            const n = match?.length
                ? hand.filter(
                      (card) => card && cardMatchesTarget(card, match)
                  ).length
                : hand.length;
            if (n < 1) return false;
        }
        if (candidatesForEffect(G, source, ability, effect).length === 0) {
            return false;
        }
    }
    return true;
}

export function abilityNeedsDesignation(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    return (
        abilityNeedsCostDesignation(G, source, ability) ||
        abilityNeedsEffectDesignation(G, source, ability)
    );
}

export function formatDesignationPrompt(
    ability: Ability,
    which: 'cost' | 'effect' | 'auto' = 'auto',
    lang: SupportedLanguage = 'fr'
): string {
    const t = getDesignationPrompts(lang);
    const who = (tokens: string[]) =>
        localizeWhoLabel(formatAbilityWhoLabel(tokens, true), lang);

    const costTarget = getPrimaryCostExertReq(ability)?.target;
    const discardTarget = ability.cost[0]?.discardFromPlay?.[0]?.target;
    const spotDesignateTarget = ability.cost[0]?.spot?.find(
        (s) => Array.isArray(s.target) && s.mode === 'DESIGNATION'
    )?.target;
    const effectTarget =
        (ability.effects.find(
            (item) =>
                'target' in item &&
                (Array.isArray(item.target) ||
                    item.target === 'SKIRMISHING' ||
                    item.target === 'WINNER')
        ) as { target?: unknown } | undefined)?.target ??
        (ability.effects.find((item) => item.type === 'FORCE_ASSIGN') as
            | { companion?: unknown }
            | undefined)?.companion ??
        (ability.effects[0] as { target?: unknown } | undefined)?.target;

    const removeTokensCost = ability.cost?.[0]?.removeCultureTokens;
    const hasCostDesignation =
        Array.isArray(costTarget) ||
        Array.isArray(discardTarget) ||
        Array.isArray(spotDesignateTarget) ||
        Boolean(removeTokensCost && removeTokensCost.from !== 'SELF');

    const useEffect =
        which === 'effect' || (which === 'auto' && !hasCostDesignation);

    if (
        (which === 'cost' || (which === 'auto' && hasCostDesignation)) &&
        Array.isArray(spotDesignateTarget) &&
        !Array.isArray(costTarget)
    ) {
        const tokens = spotDesignateTarget.flat();
        return t.chooseWho(who(tokens));
    }

    if (
        (which === 'cost' || (which === 'auto' && hasCostDesignation)) &&
        removeTokensCost &&
        removeTokensCost.from !== 'SELF'
    ) {
        return t.removeTokenCard;
    }

    const costNeed = getCostDesignationCount(ability);
    if (
        (which === 'cost' || (which === 'auto' && hasCostDesignation)) &&
        costNeed > 1 &&
        Array.isArray(costTarget)
    ) {
        return t.exertCharacters(costNeed);
    }

    if (useEffect && effectTarget === 'SKIRMISHING') {
        return t.skirmishingCharacter;
    }
    if (
        useEffect &&
        (ability.effects || []).some(
            (item) => item.type === 'REINFORCE_CULTURE_TOKEN'
        )
    ) {
        return t.reinforceCard;
    }
    if (
        useEffect &&
        (ability.effects || []).some(
            (item) =>
                item.type === 'STACK_ON_SELF' && item.from === 'HAND'
        )
    ) {
        return t.stackFromHand;
    }
    if (
        useEffect &&
        (ability.effects || []).some((item) => item.type === 'PLAY_FROM_HAND')
    ) {
        return t.playFromHand;
    }
    const target = useEffect
        ? Array.isArray(effectTarget)
            ? effectTarget
            : null
        : Array.isArray(costTarget)
          ? costTarget
          : Array.isArray(discardTarget)
            ? discardTarget
            : Array.isArray(effectTarget)
              ? effectTarget
              : null;
    if (!target) return t.chooseTarget;
    // DNF « Gollum or Sméagol »
    if (
        target.length > 1 &&
        target.every((branch) => Array.isArray(branch))
    ) {
        const parts = target.map((branch) => who(branch.flat()));
        return t.chooseWhoOr(parts);
    }
    const tokens = target.flat();
    if (tokens.includes('PIPEWEED')) {
        return t.pipeweed;
    }
    const signetToken = tokens.find((token) =>
        token.toUpperCase().startsWith('SIGNET_')
    );
    if (signetToken) {
        const signet = signetToken.replace(/^SIGNET_/i, '');
        const label =
            signet.charAt(0) + signet.slice(1).toLowerCase();
        return t.signetCompanion(label);
    }
    const healMulti = (ability.effects || []).some(
        (item) =>
            item.type === 'HEAL' &&
            (item.multiFromSpot ||
                item.onePerCulture ||
                (typeof item.multiCount === 'number' && item.multiCount > 1))
    );
    if (healMulti && useEffect) {
        const onePer = (ability.effects || []).some(
            (item) => item.type === 'HEAL' && item.onePerCulture
        );
        return onePer ? t.woundedPerCulture : t.healCompanions;
    }
    const discardMulti = (ability.effects || []).find(
        (item) =>
            item.type === 'DISCARD' &&
            !item.chooser &&
            (item.count || 1) > 1
    );
    if (discardMulti && discardMulti.type === 'DISCARD' && useEffect) {
        const n = discardMulti.count || 1;
        if (tokens.includes('CONDITION')) {
            return t.discardConditions(n);
        }
        return t.discardTargets(n);
    }
    return t.chooseWho(who(tokens));
}

export function isDesignationTargetId(
    designationTargetIds: string[] | undefined,
    targetId?: string | null
): boolean {
    if (!targetId || !designationTargetIds?.length) return false;
    return designationTargetIds.includes(targetId);
}

/** Sites du path ciblables pour REPLACE REGION ou EXCHANGE (1ʳᵉ cible d’un event). */
export function getPathThenDeckSiteTargetIds(
    G: GameState,
    source: CardState,
    ability: Ability
): string[] {
    const ownerId = abilityOwnerPlayerId(G, source);
    if (!ownerId) return [];

    const exchange = abilityExchangeSiteEffect(ability);
    if (exchange) {
        return getOwnedPathSites(G, ownerId)
            .filter(
                ({ site }) =>
                    getReplaceSiteCandidates(G, ownerId, undefined, site.id)
                        .length > 0
            )
            .flatMap(({ site }) =>
                [site.instanceId, site.id].filter(Boolean) as string[]
            );
    }

    const effect = abilityReplaceSiteEffect(ability);
    if (
        !effect ||
        (effect.scope !== 'REGION' && effect.scope !== 'OPPONENT')
    ) {
        return [];
    }

    const pathSites =
        effect.scope === 'OPPONENT'
            ? getOpponentPathSites(G, ownerId)
            : getReplaceablePathSitesInCurrentRegion(G);

    return pathSites
        .filter(
            ({ site, pathIndex }) =>
                !isSiteReplaceForbidden(G, ownerId, pathIndex) &&
                getReplaceSiteCandidates(
                    G,
                    ownerId,
                    effect.siteKeyword,
                    site.id
                ).length > 0
        )
        .flatMap(({ site }) =>
            [site.instanceId, site.id].filter(Boolean) as string[]
        );
}

/** @deprecated alias — préférer getPathThenDeckSiteTargetIds */
export function getRegionReplacePathSiteTargetIds(
    G: GameState,
    source: CardState,
    ability: Ability
): string[] {
    return getPathThenDeckSiteTargetIds(G, source, ability);
}

/**
 * Coût et effet désignent la même « classe » de cibles (ex. affaiblir un Hobbit
 * pour le renforcer) → une seule flèche depuis la main.
 * Sinon (ranger → séide) → chaîne TargetingContext après le drop.
 */
export function costAndEffectShareHandDesignation(ability: Ability): boolean {
    // Fallen Lord : le Nain (parmi Porteur + Nain) = aussi la cible d’effet.
    const effect = (ability.effects || []).find(
        (item) =>
            'target' in item &&
            (Array.isArray(item.target) || item.target === 'SKIRMISHING')
    );
    if (!effect || !('target' in effect)) return false;
    if (effect.target === 'SKIRMISHING') return false;
    if (!Array.isArray(effect.target)) return false;
    const effectKey = JSON.stringify(effect.target);
    for (const req of getAllCostDesignationExertReqs(ability)) {
        if (Array.isArray(req.target) && JSON.stringify(req.target) === effectKey) {
            return true;
        }
    }
    const discardTarget = ability.cost?.[0]?.discardFromPlay?.[0]?.target;
    if (Array.isArray(discardTarget)) {
        return JSON.stringify(discardTarget) === effectKey;
    }
    return false;
}

/**
 * Parmi les ids de coût déjà désignés, celui qui matche la cible d’effet
 * (Fallen Lord : Porteur + Nain → l’id Nain).
 */
export function pickSharedEffectTargetId(
    G: GameState,
    source: CardState,
    ability: Ability,
    costIds: string[]
): string | undefined {
    const effect = (ability.effects || []).find(
        (item) => 'target' in item && Array.isArray(item.target)
    );
    if (!effect || !('target' in effect) || !Array.isArray(effect.target)) {
        return costIds[0];
    }
    for (const id of costIds) {
        const card = findTargetCard(G, id) as CardState | null;
        if (!card) continue;
        if (cardMatchesTarget(card, effect.target)) {
            return card.instanceId || card.id;
        }
    }
    return costIds[0];
}

/**
 * Cibles pour drag d’event depuis la main **avec flèche jaune**.
 * Uniquement attaque (blessure / exhaust / exert en effet).
 *
 * Pas de flèche (retour []) : coût à désigner, buff / soin / reinforce /
 * défausse, pose / replace / exchange de site — halo après drop.
 * Voir `.cursor/rules/targeting-arrows.mdc`.
 */
export function getHandEventDesignationTargetIds(
    G: GameState,
    card: CardState,
    phase?: string
): string[] {
    const phaseToMatch = G.responseWindow?.isOpen ? 'RESPONSE' : phase || '';
    const ability = findEventAbilityForPhase(card, phaseToMatch, G);
    if (!ability) return [];

    // Coût à désigner (remove jeton, exert…) : jamais de flèche pendant le drag.
    // Drop → halo coût → clic ; puis flèche seulement si effet dirigé.
    // Couvre aussi coût-only (Sauron’s Might : remove → add threat).
    if (abilityNeedsCostDesignation(G, card, ability)) {
        return [];
    }

    // Multi-cibles d’effet (défausse ×2, soins multi…) : halo après drop.
    if (
        abilityNeedsEffectDesignation(G, card, ability) &&
        getEffectDesignationCount(G, card, ability) > 1
    ) {
        return [];
    }

    // Effet non-attaque (buff, soin, reinforce, défausse…) : pas de flèche
    // pendant le drag — le drop ouvre halo + clic (cf. targeting-arrows).
    if (
        abilityNeedsEffectDesignation(G, card, ability) &&
        !abilityEffectWantsTargetingArrow(ability)
    ) {
        return [];
    }

    // Attaque directe (blessure / exhaust / exert) : flèche main → cible.
    if (
        abilityNeedsDesignation(G, card, ability) &&
        abilityEffectWantsTargetingArrow(ability)
    ) {
        return getDesignationCandidates(G, card, ability).flatMap(
            cardTargetIds
        );
    }

    // Sites (replace / exchange) : désignation = halo après drop, pas de flèche.
    return [];
}

/** Coût toPlay.exert nommé (ex. affaiblir un séide Isengard pour Neiges). */
export function getToPlayExertRequirement(
    card: CardState
): { count: number; target: string[][] } | null {
    const toPlay = card.toPlay;
    if (!Array.isArray(toPlay)) return null;
    for (const option of toPlay) {
        const req = option.exert?.[0];
        if (!req || req.target === 'SELF' || req.target === 'BEARER') continue;
        if (!Array.isArray(req.target)) continue;
        return { count: req.count || 1, target: req.target };
    }
    return null;
}

export function getToPlayExertTargetIds(
    G: GameState,
    card: CardState
): string[] {
    const req = getToPlayExertRequirement(card);
    if (!req || !Array.isArray(req.target)) return [];
    const count = req.count;
    return uniqueCards(
        resolveCostTarget(G, card, req.target).filter(
            (c) => getEffectiveVitality(c, G) > count
        )
    ).flatMap(cardTargetIds);
}

/** Sites du path où cette condition peut être posée. */
export function getSiteAttachmentHostIds(
    G: GameState,
    card: CardState,
    playerId: string
): string[] {
    if (!attachesToSite(card)) return [];
    const ids: string[] = [];
    for (const site of G.path || []) {
        if (!site) continue;
        if (!canAttachToCharacter(card, site, playerId)) continue;
        const key = (site as SiteCardState & { instanceId?: string })
            .instanceId;
        if (key) ids.push(key);
        if (site.id) ids.push(site.id);
    }
    return [...new Set(ids)];
}
