import type {
    Ability,
    AbilityEffect,
    CardCulture,
    CardState,
    GameState,
    SkirmishState,
} from '../../../types';
import {
    resolveCostTarget,
    findBearer,
    forEachInPlayCard,
} from '../../../engine/abilities/resolveCostTarget';
import { cardMatchesTarget } from '../../../engine/validations/matchers';
import { findTargetCard, isRingBearerCard } from '../../../../utils/cardUtils';
import {
    isAtSiteWithKeyword,
    isCurrentSiteSanctuary,
    countSitesWithKeyword,
    countSitesControlledBy,
    isCardStackedOnControlledSite,
    getCurrentSiteIndex,
    getCurrentSite,
    getFellowshipCurrentRegion,
} from '../../sites';
import {
    countCultureTokensForPlayer,
    countSpottedCultureTokens,
    findInPlayCardOwnerId,
    FREE_PEOPLES_CULTURES,
    tokenCountOnCard,
} from '../../cultureTokens';
import { playerHasInitiative } from '../../initiative';
import {
    getEffectiveResistance,
    getEffectiveStrength,
    getEffectiveVitality,
    matchesResistanceFilter,
} from '../../../../utils/cardStats';
import { isMinionRoaming } from '../../../../utils/roamingDetection';

/**
 * Évite la récursion : calculer la force d’un compagnon pour
 * `spotMinStrength` re-parcourt les While (dont celui du Hillman).
 */
let spotMinStrengthGuard = false;

/**
 * Évite la récursion : calculer la résistance effective depuis un
 * `whileConditionHolds` (ringBearerMinResistance…) re-parcourt les While.
 * Le filtre escarmouche `resistanceAtMost` passe bien `G` (Escouade + Desecrator).
 */
let resistanceWhileGuard = false;

function matchCard(card: CardState, targetId: string): boolean {
    return card.instanceId === targetId || card.id === targetId;
}

function countPerSpot(
    G: GameState,
    source: CardState,
    perSpot: NonNullable<
        Extract<AbilityEffect, { type: 'MODIFY_STAT' }>['perSpot']
    >
): number {
    let cards: CardState[];
    if (perSpot.stackedOnSites) {
        cards = [];
        for (const site of G.path || []) {
            if (!site) continue;
            for (const stacked of site.stacked || []) {
                if (
                    stacked &&
                    !stacked.isDead &&
                    cardMatchesTarget(stacked, perSpot.target)
                ) {
                    cards.push(stacked);
                }
            }
        }
    } else if (perSpot.stackedOnHost) {
        cards = [];
        forEachInPlayCard(G, (host) => {
            if (!cardMatchesTarget(host, perSpot.stackedOnHost!)) return;
            for (const stacked of host.stacked || []) {
                if (
                    stacked &&
                    !stacked.isDead &&
                    cardMatchesTarget(stacked, perSpot.target)
                ) {
                    cards.push(stacked);
                }
            }
        });
    } else if (perSpot.inFellowship) {
        const fpId = G.fpPlayerId || '0';
        cards = (G.players[fpId]?.fellowshipArea || []).filter(
            (card) =>
                card &&
                !card.isDead &&
                cardMatchesTarget(card, perSpot.target)
        );
    } else {
        cards = resolveCostTarget(G, source, perSpot.target).filter(
            (card) => !card.isDead
        );
    }
    if (perSpot.assignedToSkirmish) {
        cards = cards.filter((card) => isCardAssignedToSkirmish(G, card));
    }
    if (perSpot.notAssignedToSkirmish) {
        cards = cards.filter((card) => !isCardAssignedToSkirmish(G, card));
    }
    if (perSpot.excludeSource) {
        const sourceId = source.instanceId || source.id;
        cards = cards.filter(
            (card) =>
                card.instanceId !== sourceId && card.id !== sourceId
        );
    }
    let n = cards.length;
    if (perSpot.limit !== undefined) n = Math.min(n, perSpot.limit);
    return Math.max(0, n);
}

function countPerCultureTokens(
    G: GameState,
    per: NonNullable<
        Extract<AbilityEffect, { type: 'MODIFY_STAT' }>['perCultureTokens']
    >
): number {
    let n = countSpottedCultureTokens(G, per.culture);
    if (per.limit !== undefined) n = Math.min(n, per.limit);
    return Math.max(0, n);
}

function countPerCardWithCultureToken(
    G: GameState,
    per: NonNullable<
        Extract<
            AbilityEffect,
            { type: 'MODIFY_STAT' }
        >['perCardWithCultureToken']
    >
): number {
    let n = 0;
    forEachInPlayCard(G, (card) => {
        if (card.isDead) return;
        if (tokenCountOnCard(card, 'ANY') <= 0) return;
        if (cardMatchesTarget(card, per.target)) n += 1;
    });
    if (per.limit !== undefined) n = Math.min(n, per.limit);
    return Math.max(0, n);
}

function countPerCardsInHand(
    G: GameState,
    source: CardState,
    per: NonNullable<
        Extract<AbilityEffect, { type: 'MODIFY_STAT' }>['perCardsInHand']
    >
): number {
    const playerId =
        per.whose === 'FREE_PEOPLES'
            ? G.fpPlayerId || '0'
            : findInPlayCardOwnerId(G, source);
    if (!playerId) return 0;
    const hand = G.players[playerId]?.hand || [];
    let n = per.match?.length
        ? hand.filter((card) => card && cardMatchesTarget(card, per.match!))
              .length
        : hand.length;
    if (per.limit !== undefined) n = Math.min(n, per.limit);
    return Math.max(0, n);
}

function countDistinctRaces(
    G: GameState,
    races: string[],
    inFellowship?: boolean
): number {
    const wanted = new Set(races.map((r) => r.toUpperCase()));
    const seen = new Set<string>();
    const visit = (card: CardState) => {
        if (!card || card.isDead) return;
        const race = (card.race || '').toUpperCase();
        if (race && wanted.has(race)) seen.add(race);
    };
    if (inFellowship) {
        const fpId = G.fpPlayerId || '0';
        (G.players[fpId]?.fellowshipArea || []).forEach(visit);
    } else {
        forEachInPlayCard(G, visit);
    }
    return seen.size;
}

function cardTitleLower(card: CardState): string {
    return (
        card.title ||
        card.i18n?.en?.title ||
        card.i18n?.fr?.title ||
        ''
    )
        .trim()
        .toLowerCase();
}

/** Première carte en jeu (hors source) au titre donné. */
function findInPlayCardByTitle(
    G: GameState,
    title: string,
    exclude?: CardState
): CardState | null {
    const wanted = title.trim().toLowerCase();
    if (!wanted) return null;
    const excludeId = exclude?.instanceId || exclude?.id;
    let found: CardState | null = null;
    forEachInPlayCard(G, (card) => {
        if (found) return;
        const id = card.instanceId || card.id;
        if (excludeId && id === excludeId) return;
        if (cardTitleLower(card) === wanted) found = card;
    });
    return found;
}

function matchingTokensOnNamedCardCount(
    G: GameState,
    source: CardState,
    spec: {
        selfCulture: CardCulture;
        otherCulture: CardCulture;
        otherCardTitle: string;
        limit?: number;
    }
): number {
    const other = findInPlayCardByTitle(G, spec.otherCardTitle, source);
    if (!other) return 0;
    const selfCount = tokenCountOnCard(source, spec.selfCulture);
    const otherCount = tokenCountOnCard(other, spec.otherCulture);
    let matched = Math.min(selfCount, otherCount);
    if (spec.limit != null && matched > spec.limit) matched = spec.limit;
    return matched;
}

function modifyStatMagnitude(
    G: GameState,
    source: CardState,
    effect: Extract<AbilityEffect, { type: 'MODIFY_STAT' }>,
    beneficiary?: CardState
): number {
    const base = effect.value || 0;
    if (effect.perMatchingTokensOnNamedCard) {
        return (
            base *
            matchingTokensOnNamedCardCount(
                G,
                source,
                effect.perMatchingTokensOnNamedCard
            )
        );
    }
    if (effect.perCultureTokens) {
        return base * countPerCultureTokens(G, effect.perCultureTokens);
    }
    if (effect.perCardWithCultureToken) {
        return (
            base *
            countPerCardWithCultureToken(G, effect.perCardWithCultureToken)
        );
    }
    if (effect.perCardsInHand) {
        return base * countPerCardsInHand(G, source, effect.perCardsInHand);
    }
    if (effect.perDistinctRace) {
        return (
            base *
            countDistinctRaces(
                G,
                effect.perDistinctRace.races,
                effect.perDistinctRace.inFellowship
            )
        );
    }
    if (effect.perSpot) {
        return base * countPerSpot(G, source, effect.perSpot);
    }
    if (effect.perThreats) {
        const fpId = G.fpPlayerId || '0';
        return base * Math.max(0, G.players[fpId]?.threats || 0);
    }
    // Everyone Knows : +1 par point de vitalité au-delà du seuil.
    if (
        typeof effect.perVitalityOver === 'number' &&
        effect.perVitalityOver >= 0 &&
        beneficiary
    ) {
        // Sans G : getEffectiveVitality(G) → getWhileVitalityBonus →
        // whileConditionHolds → ici (même schéma que Porteur épuisé / résistance).
        const vit = getEffectiveVitality(beneficiary);
        return base * Math.max(0, vit - effect.perVitalityOver);
    }
    // Uruk Desecrator : −2 résist. × blessures sur le bénéficiaire.
    if (effect.perWounds && beneficiary) {
        return base * Math.max(0, beneficiary.wounds || 0);
    }
    // Agents of Orthanc : +N par culture FP au-delà du seuil.
    if (
        typeof effect.perDistinctFpCultureOver === 'number' &&
        effect.perDistinctFpCultureOver >= 0
    ) {
        return (
            base *
            Math.max(
                0,
                countDistinctFpCulturesInPlay(G) -
                    effect.perDistinctFpCultureOver
            )
        );
    }
    return base;
}

/** Cultures Peuples Libres distinctes parmi les cartes en jeu. */
export function countDistinctFpCulturesInPlay(G: GameState): number {
    const cultures = new Set<string>();
    forEachInPlayCard(G, (card) => {
        const culture = card.culture;
        if (
            culture &&
            culture !== 'NONE' &&
            FREE_PEOPLES_CULTURES.has(culture as CardCulture)
        ) {
            cultures.add(culture);
        }
    });
    return cultures.size;
}

function skirmishInvolves(skirmish: SkirmishState, cardId: string): boolean {
    if (skirmish.companionId === cardId) return true;
    if (skirmish.minionIds?.some((id) => id === cardId)) return true;
    if (skirmish.minionId === cardId) return true;
    return false;
}

function findSkirmishForCard(
    G: GameState,
    cardId: string
): SkirmishState | undefined {
    const list = G.skirmishes || [];
    if (G.activeSkirmishId) {
        const active = list.find((s) => s.id === G.activeSkirmishId);
        if (active && skirmishInvolves(active, cardId)) return active;
    }
    return list.find((s) => skirmishInvolves(s, cardId));
}

/** Opposants dans l’escarmouche de `source` (compagnon ↔ séides). */
function getSkirmishOpponents(
    G: GameState,
    source: CardState
): CardState[] {
    const sourceId = source.instanceId || source.id;
    const skirmish = findSkirmishForCard(G, sourceId);
    if (!skirmish) return [];

    if (source.kind === 'FREE_PEOPLE' || skirmish.companionId === sourceId) {
        const minionIds =
            skirmish.minionIds ||
            (skirmish.minionId ? [skirmish.minionId] : []);
        return minionIds
            .map((id) => findTargetCard(G, id) as CardState | null)
            .filter((c): c is CardState => Boolean(c));
    }

    const companion = findTargetCard(G, skirmish.companionId) as CardState | null;
    return companion ? [companion] : [];
}

/**
 * Prédicat d’un passif While.
 *
 * Règle anti-récursion : ne pas rappeler getEffective*(…, G) /
 * getWhile*Bonus depuis ici. Ces helpers re-parcourent tous les While
 * (avant même de filtrer le type d’effet) — force / vitalité / résistance
 * / limite de déplacement. Préférer la valeur sans G, ou un garde
 * explicite (`spotMinStrengthGuard`).
 */
export function whileConditionHolds(
    G: GameState,
    source: CardState,
    ability: Ability
): boolean {
    const trigger = ability.trigger;
    if (!trigger || trigger.type !== 'WHILE') return false;

    if (trigger.spotTwilight && trigger.spotTwilight > 0) {
        if ((G.twilightPool || 0) < trigger.spotTwilight) return false;
    }

    if (
        typeof trigger.cannotSpotThreats === 'number' &&
        trigger.cannotSpotThreats > 0
    ) {
        const fpId = G.fpPlayerId || '0';
        const threats = G.players[fpId]?.threats || 0;
        if (threats >= trigger.cannotSpotThreats) return false;
    }

    if (typeof trigger.spotThreats === 'number' && trigger.spotThreats > 0) {
        const fpId = G.fpPlayerId || '0';
        const threats = G.players[fpId]?.threats || 0;
        if (threats < trigger.spotThreats) return false;
    }

    if (trigger.spotCultureTokens) {
        const ownerId = findInPlayCardOwnerId(G, source);
        if (!ownerId) return false;
        const have = countCultureTokensForPlayer(
            G,
            ownerId,
            trigger.spotCultureTokens.culture
        );
        if (have < (trigger.spotCultureTokens.count || 1)) return false;
    }

    if (trigger.tokensOnSelf) {
        const have = tokenCountOnCard(source, trigger.tokensOnSelf.culture);
        if (have < (trigger.tokensOnSelf.count || 1)) return false;
    }

    if (trigger.matchingTokensOnNamedCard) {
        const matched = matchingTokensOnNamedCardCount(
            G,
            source,
            trigger.matchingTokensOnNamedCard
        );
        if (matched < 1) return false;
    }

    for (const req of trigger.spot || []) {
        const count = req.count || 1;
        let cards = resolveCostTarget(G, source, req.target);
        if (req.excludeSource) {
            const sid = source.instanceId || source.id;
            cards = cards.filter(
                (card) => (card.instanceId || card.id) !== sid
            );
        }
        if (req.bearing && req.bearing.length > 0) {
            cards = cards.filter((card) =>
                (card.attachments || []).some(
                    (att) => att && cardMatchesTarget(att, req.bearing!)
                )
            );
        }
        if (cards.length < count) return false;
    }

    if (trigger.cannotSpot && trigger.cannotSpot.length > 0) {
        for (const req of trigger.cannotSpot) {
            const count = req.count || 1;
            let cards = resolveCostTarget(G, source, req.target);
            if (req.excludeSource) {
                const sid = source.instanceId || source.id;
                cards = cards.filter(
                    (card) => (card.instanceId || card.id) !== sid
                );
            }
            if (req.bearing && req.bearing.length > 0) {
                cards = cards.filter((card) =>
                    (card.attachments || []).some(
                        (att) =>
                            att && cardMatchesTarget(att, req.bearing!)
                    )
                );
            }
            // On « spot » encore assez → la condition « cannot spot » échoue.
            if (cards.length >= count) return false;
        }
    }

    if (trigger.unwounded) {
        const fighter = findBearer(G, source) || source;
        if (fighter.isDead || (fighter.wounds || 0) > 0) return false;
    }

    if (trigger.anotherCompanionAssignedToSkirmish) {
        const sourceId = source.instanceId || source.id;
        const otherAssigned = (G.skirmishes || []).some((skirmish) => {
            if (skirmish.resolved) return false;
            const companionId = skirmish.companionId;
            if (!companionId) return false;
            return companionId !== sourceId && companionId !== source.id;
        });
        if (!otherAssigned) return false;
    }

    if (trigger.spotAny && trigger.spotAny.length > 0) {
        const anyOk = trigger.spotAny.some((req) => {
            const count = req.count || 1;
            return resolveCostTarget(G, source, req.target).length >= count;
        });
        if (!anyOk) return false;
    }

    if (trigger.skirmishing) {
        // Possession : « while skirmishing » porte sur le porteur (Ranger's Sword…).
        const fighter = findBearer(G, source) || source;
        const opponents = getSkirmishOpponents(G, fighter);
        const fpId = G.fpPlayerId || '0';
        const burdens = G.players[fpId]?.burdens || 0;
        if (
            !opponents.some((opp) => {
                if (!cardMatchesTarget(opp, trigger.skirmishing!.target)) {
                    return false;
                }
                const maxRes = trigger.skirmishing!.resistanceAtMost;
                if (typeof maxRes === 'number') {
                    // Toujours la résistance effective (While Desecrator,
                    // fardeaux, temp…) — jamais la seule base imprimée.
                    // Garde si un calcul de résist. est déjà en cours.
                    if (resistanceWhileGuard) {
                        return matchesResistanceFilter(opp, burdens, {
                            maxResistance: maxRes,
                        });
                    }
                    resistanceWhileGuard = true;
                    try {
                        return matchesResistanceFilter(
                            opp,
                            burdens,
                            { maxResistance: maxRes },
                            G
                        );
                    } finally {
                        resistanceWhileGuard = false;
                    }
                }
                return true;
            })
        ) {
            return false;
        }
    }

    if (trigger.bearing) {
        // Possession : « If bearer is mounted » → attachements du porteur.
        // Personnage : « While X bears a mount » → attachements de la source.
        const host = findBearer(G, source) || source;
        const attachments = host.attachments || [];
        if (
            !attachments.some((att) =>
                att ? cardMatchesTarget(att, trigger.bearing!.target) : false
            )
        ) {
            return false;
        }
    }

    if (trigger.atSiteKeyword) {
        // Sanctuaire Standard = emplacements 3/6 (ou mot-clé pré-Shadows)
        if (trigger.atSiteKeyword === 'SANCTUARY') {
            if (!isCurrentSiteSanctuary(G)) return false;
        } else if (!isAtSiteWithKeyword(G, trigger.atSiteKeyword)) {
            return false;
        }
    }

    if (trigger.atSiteKeywords && trigger.atSiteKeywords.length > 0) {
        const anyOk = trigger.atSiteKeywords.some((kw) => {
            if (kw === 'SANCTUARY') return isCurrentSiteSanctuary(G);
            return isAtSiteWithKeyword(G, kw);
        });
        if (!anyOk) return false;
    }

    if (trigger.bearerKeywordOrAtSiteKeyword) {
        const { bearerKeyword, siteKeyword } =
            trigger.bearerKeywordOrAtSiteKeyword;
        const bearer = findBearer(G, source) || source;
        const bearerOk = cardMatchesTarget(bearer, [[bearerKeyword]]);
        const siteOk =
            siteKeyword === 'SANCTUARY'
                ? isCurrentSiteSanctuary(G)
                : isAtSiteWithKeyword(G, siteKeyword);
        if (!bearerOk && !siteOk) return false;
    }

    if (trigger.unlessAtSiteKeyword) {
        if (trigger.unlessAtSiteKeyword === 'SANCTUARY') {
            if (isCurrentSiteSanctuary(G)) return false;
        } else if (isAtSiteWithKeyword(G, trigger.unlessAtSiteKeyword)) {
            return false;
        }
    }

    if (trigger.spotSiteKeyword) {
        const needed = trigger.spotSiteKeyword.count || 1;
        if (
            countSitesWithKeyword(G, trigger.spotSiteKeyword.keyword) < needed
        ) {
            return false;
        }
    }

    if (trigger.noOpponentControlsSite) {
        const fpId = G.fpPlayerId || '0';
        const shadowId = fpId === '0' ? '1' : '0';
        const ownerId =
            source.kind === 'SHADOW'
                ? shadowId
                : source.kind === 'FREE_PEOPLE'
                  ? fpId
                  : null;
        if (!ownerId) return false;
        const opponentId = ownerId === fpId ? shadowId : fpId;
        if (countSitesControlledBy(G, opponentId) > 0) return false;
    }

    if (trigger.stackedOnControlledSite) {
        const fpId = G.fpPlayerId || '0';
        const ownerId =
            source.kind === 'SHADOW'
                ? fpId === '0'
                    ? '1'
                    : '0'
                : source.kind === 'FREE_PEOPLE'
                  ? fpId
                  : null;
        if (!ownerId) return false;
        if (!isCardStackedOnControlledSite(G, source, ownerId)) return false;
    }

    if (trigger.atAttachedSite) {
        const hostIndex = findAttachedSiteIndex(G, source);
        if (hostIndex < 0) return false;
        if (getCurrentSiteIndex(G) !== hostIndex) return false;
    }

    if (
        trigger.spotBurdensOrRingBearerWounds &&
        trigger.spotBurdensOrRingBearerWounds > 0
    ) {
        const need = trigger.spotBurdensOrRingBearerWounds;
        const fpId = G.fpPlayerId || '0';
        const burdens = G.players[fpId]?.burdens || 0;
        if (burdens < need) {
            let rbWounds = 0;
            forEachInPlayCard(G, (card) => {
                if (isRingBearerCard(card)) {
                    rbWounds = Math.max(rbWounds, card.wounds || 0);
                }
            });
            if (rbWounds < need) return false;
        }
    }

    if (
        trigger.ringBearerExhaustedOrSpotBurdens &&
        trigger.ringBearerExhaustedOrSpotBurdens > 0
    ) {
        const need = trigger.ringBearerExhaustedOrSpotBurdens;
        const fpId = G.fpPlayerId || '0';
        const burdens = G.players[fpId]?.burdens || 0;
        if (burdens < need) {
            let rbExhausted = false;
            forEachInPlayCard(G, (card) => {
                if (isRingBearerCard(card) && !card.isDead) {
                    // Sans G : éviter getWhileVitalityBonus → WHILE
                    // (Voix du Traître / limite de déplacement).
                    if (getEffectiveVitality(card) === 1) {
                        rbExhausted = true;
                    }
                }
            });
            if (!rbExhausted) return false;
        }
    }

    if (
        typeof trigger.ringBearerMinResistance === 'number' &&
        trigger.ringBearerMinResistance > 0
    ) {
        const need = trigger.ringBearerMinResistance;
        const fpId = G.fpPlayerId || '0';
        const burdens = G.players[fpId]?.burdens || 0;
        // Garde : calcul de résist. peut re-parcourir des While.
        if (resistanceWhileGuard) return false;
        let ok = false;
        resistanceWhileGuard = true;
        try {
            forEachInPlayCard(G, (card) => {
                if (ok || card.isDead || !isRingBearerCard(card)) return;
                if (getEffectiveResistance(card, burdens, G) >= need) {
                    ok = true;
                }
            });
        } finally {
            resistanceWhileGuard = false;
        }
        if (!ok) return false;
    }

    if (trigger.hasInitiative) {
        const ownerId = findInPlayCardOwnerId(G, source);
        if (!ownerId || !playerHasInitiative(G, ownerId)) return false;
    }

    if (trigger.handSizeBetween) {
        const { min, max } = trigger.handSizeBetween;
        const ownerId = findInPlayCardOwnerId(G, source);
        if (!ownerId) return false;
        const n = G.players[ownerId]?.hand?.length || 0;
        if (n < min || n > max) return false;
    }

    if (trigger.spotMinStrength) {
        const min = trigger.spotMinStrength.min;
        const target = trigger.spotMinStrength.target;
        if (!Number.isFinite(min) || min < 0 || !target?.length) {
            return false;
        }
        // Pendant un calcul de force déjà en cours : ne pas
        // re-déclencher (sinon boucle Hillman ↔ compagnon).
        if (spotMinStrengthGuard) return false;
        let found = false;
        spotMinStrengthGuard = true;
        try {
            forEachInPlayCard(G, (card) => {
                if (found || card.isDead) return;
                if (!cardMatchesTarget(card, target)) return;
                if (getEffectiveStrength(card, G) >= min) found = true;
            });
        } finally {
            spotMinStrengthGuard = false;
        }
        if (!found) return false;
    }

    if (trigger.inRegion != null) {
        if (getFellowshipCurrentRegion(G) !== trigger.inRegion) return false;
    }

    if (trigger.moreCompanionsThanMinions) {
        const companions = countCompanionsOnBoard(G);
        const minions = countMinionsOnBoard(G);
        if (companions <= minions) return false;
    }

    if (trigger.controlThisSite) {
        const controller = siteControllerId(G, source);
        if (controller == null) return false;
    }

    // Prédicats OK, ou WHILE vide (vrai tant que la carte est en jeu).
    return true;
}

function countCompanionsOnBoard(G: GameState): number {
    const fpId = G.fpPlayerId || '0';
    return (G.players[fpId]?.fellowshipArea || []).filter(
        (c) => c?.type === 'COMPANION'
    ).length;
}

function companionIsMajorityRace(G: GameState, card: CardState): boolean {
    if (card.type !== 'COMPANION' || !card.race) return false;
    const fpId = G.fpPlayerId || '0';
    const companions = (G.players[fpId]?.fellowshipArea || []).filter(
        (c) => c?.type === 'COMPANION' && !c.isDead
    );
    if (companions.length === 0) return false;
    const counts = new Map<string, number>();
    for (const c of companions) {
        if (!c.race) continue;
        counts.set(c.race, (counts.get(c.race) || 0) + 1);
    }
    let max = 0;
    counts.forEach((n) => {
        if (n > max) max = n;
    });
    return (counts.get(card.race) || 0) === max && max > 0;
}

function countMinionsOnBoard(G: GameState): number {
    return (G.battlefield || []).filter((c) => c?.type === 'MINION').length;
}

/** Contrôleur du site source s’il est sur le chemin ; sinon undefined. */
function siteControllerId(
    G: GameState,
    source: CardState
): string | undefined {
    const id = source.instanceId || source.id;
    if (!id) return undefined;
    for (const site of G.path || []) {
        if (!site) continue;
        if ((site.instanceId || site.id) !== id) continue;
        if (site.controlledBy == null) return undefined;
        return String(site.controlledBy);
    }
    // Source déjà typée site avec controlledBy (preset / tests).
    const asSite = source as { controlledBy?: string | number };
    if (asSite.controlledBy == null) return undefined;
    return String(asSite.controlledBy);
}

/** Index du site qui porte cette attache, ou -1. */
function findAttachedSiteIndex(G: GameState, attachment: CardState): number {
    const id = attachment.instanceId || attachment.id;
    if (!id) return -1;
    for (let i = 0; i < (G.path || []).length; i++) {
        const site = G.path[i];
        if (!site?.attachments?.length) continue;
        if (
            site.attachments.some(
                (att) => att && (att.instanceId === id || att.id === id)
            )
        ) {
            return i;
        }
    }
    return -1;
}

/** Cartes empilées sur un site contrôlé (passifs type Pillager). */
function forEachStackedOnControlledSite(
    G: GameState,
    visit: (card: CardState) => void
): void {
    for (const site of G.path || []) {
        if (!site || site.controlledBy == null) continue;
        for (const stacked of site.stacked || []) {
            if (!stacked) continue;
            if (
                !isCardStackedOnControlledSite(
                    G,
                    stacked,
                    String(site.controlledBy)
                )
            ) {
                continue;
            }
            visit(stacked);
        }
    }
}

/** Conditions / attaches sur les sites du chemin. */
function forEachSiteAttachment(
    G: GameState,
    visit: (card: CardState) => void
): void {
    for (const site of G.path || []) {
        if (!site?.attachments?.length) continue;
        for (const att of site.attachments) {
            if (att) visit(att);
        }
    }
}

function forEachWhileOnCard(
    G: GameState,
    card: CardState,
    visit: (source: CardState, ability: Ability) => void
): void {
    const consider = (source: CardState) => {
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            visit(source, ability);
        }
    };

    consider(card);
    for (const att of card.attachments || []) {
        if (att) consider(att);
    }
}

/** SELF / BEARER uniquement — les cibles classe passent par le scan global. */
function localBeneficiaryMatches(
    G: GameState,
    source: CardState,
    target: 'SELF' | 'BEARER',
    cardId: string
): boolean {
    let beneficiary: CardState | null = null;
    if (target === 'SELF') {
        beneficiary = source;
    } else {
        beneficiary = findBearer(G, source);
    }
    return Boolean(beneficiary && matchCard(beneficiary, cardId));
}

/** « bearing a hand weapon / follower » sur l’effet MODIFY_STAT. */
function cardBearsMatching(
    card: CardState,
    bearing: string[][] | undefined
): boolean {
    if (!bearing || bearing.length === 0) return true;
    return (card.attachments || []).some(
        (att) => att && cardMatchesTarget(att, bearing)
    );
}

/** Filtre min/max résistance sur le bénéficiaire d’un MODIFY_STAT. */
function beneficiaryResistanceAllows(
    G: GameState,
    card: CardState,
    effect: Extract<AbilityEffect, { type: 'MODIFY_STAT' }>
): boolean {
    const minRes = effect.minResistance;
    const maxRes = effect.maxResistance;
    if (typeof minRes !== 'number' && typeof maxRes !== 'number') {
        return true;
    }
    const fpId = G.fpPlayerId || '0';
    const burdens = G.players[fpId]?.burdens || 0;
    return matchesResistanceFilter(
        card,
        burdens,
        {
            ...(typeof minRes === 'number' ? { minResistance: minRes } : {}),
            ...(typeof maxRes === 'number' ? { maxResistance: maxRes } : {}),
        },
        G
    );
}

/**
 * Bonus de force issus des passifs While sur la carte (ou ses attachements),
 * plus les « each [classe] » portés par n’importe quelle carte en jeu.
 */
export function getWhileStrengthBonus(
    G: GameState,
    card: CardState,
    options?: { suppressWeaponSources?: boolean }
): number {
    const cardId = card.instanceId || card.id;
    let bonus = 0;
    const suppressWeapons = Boolean(options?.suppressWeaponSources);

    forEachWhileOnCard(G, card, (source, ability) => {
        // Troop of Uruk-hai : pas de +force depuis une arme attachée.
        if (suppressWeapons && isWeaponAttachment(source)) return;
        for (const effect of ability.effects || []) {
            if (effect.type !== 'MODIFY_STAT') continue;
            if (effect.stat !== 'STRENGTH') continue;
            if (effect.target !== 'SELF' && effect.target !== 'BEARER') continue;
            if (!localBeneficiaryMatches(G, source, effect.target, cardId)) {
                continue;
            }
            bonus += modifyStatMagnitude(G, source, effect, card);
        }
    });

    forEachInPlayCard(G, (source) => {
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'STRENGTH') continue;
                if (effect.target === 'SKIRMISHING') {
                    // Frenzied / Blade of Lindon : adversaires du combattant
                    // (porteur si la source est une possession).
                    const fighter = findBearer(G, source) || source;
                    const opponents = getSkirmishOpponents(G, fighter);
                    if (
                        !opponents.some(
                            (opp) =>
                                (opp.instanceId || opp.id) === cardId
                        )
                    ) {
                        continue;
                    }
                    if (!beneficiaryResistanceAllows(G, card, effect)) {
                        continue;
                    }
                    bonus += modifyStatMagnitude(G, source, effect, card);
                    continue;
                }
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (!cardBearsMatching(card, effect.bearing)) continue;
                if (effect.excludeSource) {
                    const sourceId = source.instanceId || source.id;
                    if ((card.instanceId || card.id) === sourceId) continue;
                }
                if (effect.onlyIfSkirmishing) {
                    const opponents = getSkirmishOpponents(G, card);
                    if (
                        !opponents.some((opp) =>
                            cardMatchesTarget(
                                opp,
                                effect.onlyIfSkirmishing!
                            )
                        )
                    ) {
                        continue;
                    }
                }
                if (!beneficiaryResistanceAllows(G, card, effect)) {
                    continue;
                }
                bonus += modifyStatMagnitude(G, source, effect, card);
            }
        }
    });

    forEachSiteAttachment(G, (source) => {
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'STRENGTH') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (!cardBearsMatching(card, effect.bearing)) continue;
                if (effect.excludeSource) {
                    const sourceId = source.instanceId || source.id;
                    if ((card.instanceId || card.id) === sourceId) continue;
                }
                if (!beneficiaryResistanceAllows(G, card, effect)) {
                    continue;
                }
                bonus += modifyStatMagnitude(G, source, effect, card);
            }
        }
    });

    // Passifs du site actuel (Helm's Gate, Flats of Rohan, Fords, Great Gates…).
    const currentSite = getCurrentSite(G);
    if (currentSite) {
        for (const ability of currentSite.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, currentSite as CardState, ability)) {
                continue;
            }
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'STRENGTH') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (effect.ownerIsSiteController) {
                    const controller = siteControllerId(
                        G,
                        currentSite as CardState
                    );
                    if (
                        controller == null ||
                        findInPlayCardOwnerId(G, card) !== controller
                    ) {
                        continue;
                    }
                }
                if (effect.bearing) {
                    const hasBearing = (card.attachments || []).some(
                        (att) =>
                            att && cardMatchesTarget(att, effect.bearing!)
                    );
                    if (!hasBearing) continue;
                }
                if (!beneficiaryResistanceAllows(G, card, effect)) {
                    continue;
                }
                if (typeof effect.skirmishingMinionsAtLeast === 'number') {
                    const skirmish = findSkirmishForCard(G, cardId);
                    const minionCount =
                        skirmish?.minionIds?.length ||
                        (skirmish?.minionId ? 1 : 0);
                    if (minionCount < effect.skirmishingMinionsAtLeast) {
                        continue;
                    }
                }
                if (effect.majorityRaceCompanions) {
                    if (!companionIsMajorityRace(G, card)) continue;
                }
                if (effect.perBorneCards) {
                    const borne = (card.attachments || []).filter(Boolean)
                        .length;
                    bonus += (effect.value || 0) * borne;
                    continue;
                }
                bonus += modifyStatMagnitude(
                    G,
                    currentSite as CardState,
                    effect,
                    card
                );
            }
        }
    }

    // Sites contrôlés (Nurn…) : actifs même si la compagnie n’y est pas.
    for (const site of G.path || []) {
        if (!site || site.controlledBy == null) continue;
        if (
            currentSite &&
            (site.instanceId || site.id) ===
                (currentSite.instanceId || currentSite.id)
        ) {
            // Déjà traité ci-dessus.
            continue;
        }
        for (const ability of site.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!ability.trigger.controlThisSite) continue;
            if (!whileConditionHolds(G, site as CardState, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'STRENGTH') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (effect.ownerIsSiteController) {
                    const controller = String(site.controlledBy);
                    if (findInPlayCardOwnerId(G, card) !== controller) {
                        continue;
                    }
                }
                bonus += modifyStatMagnitude(
                    G,
                    site as CardState,
                    effect,
                    card
                );
            }
        }
    }

    return bonus;
}

/**
 * Mots-clés bruts des passifs While (Damage / Fierce) sur la carte (ou attachements),
 * plus les « each [classe] » portés par n’importe quelle carte en jeu.
 */
/**
 * Seuil de submersion depuis les passifs WHILE (Boromir ×3…).
 * Retourne le max des facteurs applicables (≥ 2), ou null si aucun.
 */
export function getWhileOverwhelmFactor(
    G: GameState,
    card: CardState
): number | null {
    const cardId = card.instanceId || card.id;
    let best: number | null = null;
    forEachWhileOnCard(G, card, (source, ability) => {
        for (const effect of ability.effects || []) {
            if (effect.type !== 'SET_OVERWHELM_FACTOR') continue;
            if (effect.target !== 'SELF' && effect.target !== 'BEARER') {
                continue;
            }
            if (!localBeneficiaryMatches(G, source, effect.target, cardId)) {
                continue;
            }
            const factor = effect.factor || 0;
            if (factor < 2) continue;
            best = best == null ? factor : Math.max(best, factor);
        }
    });
    return best;
}

export function getWhileKeywordRaws(
    G: GameState,
    card: CardState
): string[] {
    const cardId = card.instanceId || card.id;
    const raw: string[] = [];

    const pushKeyword = (
        effect: Extract<AbilityEffect, { type: 'MODIFY_KEYWORD' }>
    ) => {
        const times =
            typeof effect.perDistinctFpCultureOver === 'number' &&
            effect.perDistinctFpCultureOver >= 0
                ? Math.max(
                      0,
                      countDistinctFpCulturesInPlay(G) -
                          effect.perDistinctFpCultureOver
                  )
                : 1;
        for (let i = 0; i < times; i++) raw.push(effect.keyword);
    };

    forEachWhileOnCard(G, card, (source, ability) => {
        for (const effect of ability.effects || []) {
            if (effect.type !== 'MODIFY_KEYWORD') continue;
            if (effect.target !== 'SELF' && effect.target !== 'BEARER') continue;
            if (!localBeneficiaryMatches(G, source, effect.target, cardId)) {
                continue;
            }
            pushKeyword(effect);
        }
    });

    forEachInPlayCard(G, (source) => {
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_KEYWORD') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                pushKeyword(effect);
            }
        }
    });

    // Passifs du site actuel (Window on the West, Moria Stairway…).
    const currentSite = getCurrentSite(G);
    if (currentSite) {
        for (const ability of currentSite.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_KEYWORD') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (effect.bearing) {
                    const hasBearing = (card.attachments || []).some(
                        (att) =>
                            att && cardMatchesTarget(att, effect.bearing!)
                    );
                    if (!hasBearing) continue;
                }
                raw.push(effect.keyword);
            }
        }
    }

    // Passifs depuis une pile (Pillager empilé → besiegers fierce).
    forEachStackedOnControlledSite(G, (source) => {
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!ability.trigger.stackedOnControlledSite) continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_KEYWORD') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                raw.push(effect.keyword);
            }
        }
    });

    return raw;
}

/**
 * Suppressions de mots-clés par les passifs While (cartes en jeu + site
 * courant). Harrowdale : un séide en combat contre un compagnon Rohan
 * perd Fierce (et ne peut pas le gagner tant que le passif tient).
 */
export function getWhileKeywordSuppressions(
    G: GameState,
    card: CardState
): Set<string> {
    const suppressed = new Set<string>();
    const cardId = card.instanceId || card.id;

    const collect = (source: CardState, abilities: Ability[]) => {
        for (const ability of abilities) {
            if (ability.trigger?.type !== 'WHILE') continue;
            // Harrowdale : la condition « skirmishing » porte sur le
            // bénéficiaire (le séide qui perd Fierce), pas sur la source —
            // whileConditionHolds la lit depuis la source (un site ne
            // combat pas), donc on la vérifie ici contre `card`.
            const hostedByEffect = (ability.effects || []).some(
                (e) => e.type === 'MODIFY_KEYWORD' && e.skirmishingHostedByEffect
            );
            const vsBearer = (ability.effects || []).some(
                (e) =>
                    e.type === 'MODIFY_KEYWORD' && e.skirmishingBearerOfSource
            );
            if (hostedByEffect) {
                if (ability.trigger?.type !== 'WHILE') continue;
                const target = ability.trigger.skirmishing?.target;
                if (!target) continue;
                const opponents = getSkirmishOpponents(G, card);
                if (
                    !opponents.some((opp) => cardMatchesTarget(opp, target))
                ) {
                    continue;
                }
            } else if (vsBearer) {
                const bearer = findBearer(G, source);
                if (!bearer) continue;
                const opponents = getSkirmishOpponents(G, card);
                const bearerId = bearer.instanceId || bearer.id;
                if (
                    !opponents.some(
                        (opp) => (opp.instanceId || opp.id) === bearerId
                    )
                ) {
                    continue;
                }
            } else if (!whileConditionHolds(G, source, ability)) {
                continue;
            }
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_KEYWORD') continue;
                if (!effect.suppress) continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                // Mot-clé valué (DAMAGE +1) : clé = DAMAGE.
                const kw = String(effect.keyword).toUpperCase().split(/\s+/)[0];
                if (kw) suppressed.add(kw);
            }
        }
    };

    forEachInPlayCard(G, (source) => {
        if ((source.instanceId || source.id) === cardId) return;
        collect(source, source.abilities || []);
    });

    const currentSite = getCurrentSite(G);
    if (currentSite) {
        collect(
            currentSite as unknown as CardState,
            currentSite.abilities || []
        );
    }

    return suppressed;
}

/**
 * Modificateur de coût crépuscule :
 * - While SELF TWILIGHT_COST sur la carte (Olog −2 / empilé) — lu aussi depuis la main ;
 * - passifs en jeu (Ambition : −1 sur tes événements culture) ;
 * - « played on » (Frodo) : seulement si `host` est fourni et match la source.
 */
export function getWhileTwilightCostModifier(
    G: GameState,
    card: CardState,
    host?: CardState | null
): number {
    let mod = 0;
    for (const ability of card.abilities || []) {
        if (ability.trigger?.type !== 'WHILE') continue;
        if (!whileConditionHolds(G, card, ability)) continue;
        for (const effect of ability.effects || []) {
            if (effect.type !== 'MODIFY_STAT') continue;
            if (effect.stat !== 'TWILIGHT_COST') continue;
            if (effect.target !== 'SELF') continue;
            if (effect.onlyIfRoaming) continue;
            mod += modifyStatMagnitude(G, card, effect);
        }
    }

    const cardOwnerId = cardOwnerFromKind(G, card);
    forEachInPlayCard(G, (source) => {
        if (source.isDead) return;
        if (cardOwnerId) {
            const sourceOwner = findInPlayCardOwnerId(G, source);
            if (sourceOwner !== cardOwnerId) return;
        }
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'TWILIGHT_COST') continue;
                if (effect.onlyIfRoaming) continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (effect.playedOn === 'SELF') {
                    if (!host) continue;
                    const sourceId = source.instanceId || source.id;
                    if (!sourceId || !matchCard(host, sourceId)) continue;
                }
                mod += modifyStatMagnitude(G, source, effect);
            }
        }
    });

    // Site courant (East Road : each companion twilight cost +2).
    const currentSite = getCurrentSite(G);
    if (currentSite) {
        for (const ability of currentSite.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'TWILIGHT_COST') continue;
                if (effect.onlyIfRoaming) continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (effect.playedOn === 'SELF') continue;
                if (
                    effect.firstHunterMinionEachShadowPhase &&
                    G.hunterMinionPlayedThisShadowPhase
                ) {
                    continue;
                }
                mod += modifyStatMagnitude(
                    G,
                    currentSite as CardState,
                    effect
                );
            }
        }
    }

    return mod;
}

/**
 * Réduction de pénalité d’errance (Éclaireurs Orques, Rues de Bree…).
 * Somme des « roaming penalty … is −N » applicables ; 0 si le séide n’erre pas.
 */
export function getWhileRoamingPenaltyModifier(
    G: GameState,
    card: CardState
): number {
    if (!isMinionRoaming(card, getCurrentSiteIndex(G))) return 0;

    let mod = 0;
    const cardOwnerId = cardOwnerFromKind(G, card);
    forEachInPlayCard(G, (source) => {
        if (source.isDead) return;
        if (cardOwnerId) {
            const sourceOwner = findInPlayCardOwnerId(G, source);
            if (sourceOwner !== cardOwnerId) return;
        }
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'TWILIGHT_COST') continue;
                if (!effect.onlyIfRoaming) continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                mod += modifyStatMagnitude(G, source, effect);
            }
        }
    });

    const currentSite = getCurrentSite(G);
    if (currentSite) {
        for (const ability of currentSite.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'TWILIGHT_COST') continue;
                if (!effect.onlyIfRoaming) continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                mod += modifyStatMagnitude(
                    G,
                    currentSite as CardState,
                    effect
                );
            }
        }
    }

    return mod;
}

/**
 * Bonus de résistance (While / site) — Hill of Sight, etc.
 * Même périmètre que la force site + passifs « each » en jeu.
 */
export function getWhileResistanceBonus(
    G: GameState,
    card: CardState
): number {
    const cardId = card.instanceId || card.id;
    let bonus = 0;

    // SELF / BEARER (Legolas forêt, possessions « bearer is resistance +N »…).
    forEachWhileOnCard(G, card, (source, ability) => {
        for (const effect of ability.effects || []) {
            if (effect.type !== 'MODIFY_STAT') continue;
            if (effect.stat !== 'RESISTANCE') continue;
            if (effect.target !== 'SELF' && effect.target !== 'BEARER') continue;
            if (!localBeneficiaryMatches(G, source, effect.target, cardId)) {
                continue;
            }
            bonus += modifyStatMagnitude(G, source, effect, card);
        }
    });

    forEachInPlayCard(G, (source) => {
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'RESISTANCE') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (!cardBearsMatching(card, effect.bearing)) continue;
                if (effect.excludeSource) {
                    const sourceId = source.instanceId || source.id;
                    if ((card.instanceId || card.id) === sourceId) continue;
                }
                if (effect.yours) {
                    const sourceOwner = findInPlayCardOwnerId(G, source);
                    const cardOwner = findInPlayCardOwnerId(G, card);
                    if (
                        !sourceOwner ||
                        !cardOwner ||
                        sourceOwner !== cardOwner
                    ) {
                        continue;
                    }
                }
                bonus += modifyStatMagnitude(G, source, effect, card);
            }
        }
    });

    const currentSite = getCurrentSite(G);
    if (currentSite) {
        for (const ability of currentSite.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, currentSite as CardState, ability)) {
                continue;
            }
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'RESISTANCE') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (!cardBearsMatching(card, effect.bearing)) continue;
                if (effect.excludeSource) {
                    const sourceId =
                        currentSite.instanceId || currentSite.id;
                    if ((card.instanceId || card.id) === sourceId) continue;
                }
                bonus += modifyStatMagnitude(
                    G,
                    currentSite as CardState,
                    effect,
                    card
                );
            }
        }
    }

    return bonus;
}

/**
 * Bonus de vitalité max (While en jeu) — Little Golden Flower, etc.
 */
export function getWhileVitalityBonus(
    G: GameState,
    card: CardState
): number {
    let bonus = 0;

    forEachInPlayCard(G, (source) => {
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type !== 'MODIFY_STAT') continue;
                if (effect.stat !== 'VITALITY') continue;
                if (!Array.isArray(effect.target)) continue;
                if (!cardMatchesTarget(card, effect.target)) continue;
                if (!cardBearsMatching(card, effect.bearing)) continue;
                bonus += modifyStatMagnitude(G, source, effect);
            }
        }
    });

    return bonus;
}

function cardOwnerFromKind(G: GameState, card: CardState): string | null {
    const fpId = G.fpPlayerId || '0';
    if (card.kind === 'FREE_PEOPLE') return fpId;
    if (card.kind === 'SHADOW') return fpId === '0' ? '1' : '0';
    return null;
}

/**
 * True si un passif While en jeu demande d’ignorer la phase donnée.
 */
export function shouldSkipPhase(
    G: GameState,
    phase: 'ARCHERY'
): boolean {
    let skip = false;
    const visit = (source: CardState) => {
        if (skip) return;
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (effect.type === 'SKIP_PHASE' && effect.phase === phase) {
                    skip = true;
                    return;
                }
            }
        }
    };
    forEachInPlayCard(G, visit);
    forEachSiteAttachment(G, visit);
    return skip;
}

/** True si la carte est affectée à un combat (escarmouche). */
function isCardAssignedToSkirmish(G: GameState, card: CardState): boolean {
    const id = card.instanceId || card.id;
    if (!id) return false;
    return (G.skirmishes || []).some(
        (sk) =>
            !sk.resolved &&
            (sk.companionId === id || (sk.minionIds || []).includes(id))
    );
}

function forbidWoundsCoversCard(
    G: GameState,
    source: CardState,
    effect: AbilityEffect,
    card: CardState
): boolean {
    if (effect.type !== 'FORBID_WOUNDS') return false;
    // Ligne de Défense : immunité hors combat uniquement.
    if (
        effect.exceptDuringSkirmishes &&
        isCardAssignedToSkirmish(G, card)
    ) {
        return false;
    }
    if (effect.target === 'SELF') {
        return (source.instanceId || source.id) === (card.instanceId || card.id);
    }
    if (effect.target === 'BEARER') {
        const bearer = findBearer(G, source);
        return Boolean(
            bearer &&
                (bearer.instanceId || bearer.id) ===
                    (card.instanceId || card.id)
        );
    }
    if (Array.isArray(effect.target)) {
        return cardMatchesTarget(card, effect.target);
    }
    return false;
}

function isWeaponAttachment(att: CardState): boolean {
    const subtype = String(att.subtype || '').toUpperCase();
    return subtype === 'HAND-WEAPON' || subtype === 'RANGED-WEAPON';
}

/**
 * True si un adversaire d’escarmouche (ou son attachement) annule les
 * bonus de force des armes sur `card` (Troop of Uruk-hai…).
 */
function isStrengthBonusSuppressed(
    G: GameState,
    card: CardState,
    effectType: 'SUPPRESS_WEAPON_STRENGTH' | 'SUPPRESS_POSSESSION_STRENGTH'
): boolean {
    if (!card || card.isDead) return false;
    const opponents = getSkirmishOpponents(G, card);
    for (const opp of opponents) {
        const sources = [opp, ...(opp.attachments || []).filter(Boolean)];
        for (const source of sources) {
            for (const ability of source.abilities || []) {
                if (ability.trigger?.type !== 'WHILE') continue;
                if (!whileConditionHolds(G, source, ability)) continue;
                for (const effect of ability.effects || []) {
                    if (effect.type !== effectType) continue;
                    if (effect.target === 'SKIRMISHING') return true;
                    if (
                        Array.isArray(effect.target) &&
                        cardMatchesTarget(card, effect.target)
                    ) {
                        return true;
                    }
                }
            }
        }
    }
    return false;
}

export function isWeaponStrengthSuppressed(
    G: GameState,
    card: CardState
): boolean {
    return isStrengthBonusSuppressed(G, card, 'SUPPRESS_WEAPON_STRENGTH');
}

/**
 * True si un adversaire d’escarmouche (ou son attachement) annule les
 * bonus de force des possessions sur `card` (Radagast Tender of Beasts…).
 */
export function isPossessionStrengthSuppressed(
    G: GameState,
    card: CardState
): boolean {
    return isStrengthBonusSuppressed(G, card, 'SUPPRESS_POSSESSION_STRENGTH');
}

export { isWeaponAttachment };

/**
 * True si un passif While actif interdit les blessures sur cette carte
 * (Patrol of Uruk-hai, Line of Defense en soutien, Polearm…).
 */
export function cardCannotTakeWoundsWhile(
    G: GameState,
    card: CardState
): boolean {
    if (!card || card.isDead) return false;
    let forbidden = false;
    const visit = (source: CardState) => {
        if (forbidden) return;
        for (const ability of source.abilities || []) {
            if (ability.trigger?.type !== 'WHILE') continue;
            if (
                !(ability.effects || []).some(
                    (effect) => effect.type === 'FORBID_WOUNDS'
                )
            ) {
                continue;
            }
            if (!whileConditionHolds(G, source, ability)) continue;
            for (const effect of ability.effects || []) {
                if (forbidWoundsCoversCard(G, source, effect, card)) {
                    forbidden = true;
                    return;
                }
            }
        }
    };
    // Toutes les cartes en jeu (soutien inclus) + attachements.
    forEachInPlayCard(G, visit);
    return forbidden;
}
