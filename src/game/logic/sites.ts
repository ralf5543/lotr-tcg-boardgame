import { setStatus } from '../../i18n/status';
import type {
    CardKeyword,
    CardState,
    GameState,
    SiteCardState,
} from '../types';
import { getEffectiveTwilightCost } from '../../utils/roamingDetection';
import { cardMatchesTarget } from '../engine/validations/matchers';
import { forEachInPlayCard } from '../engine/abilities/resolveCostTarget';
import {
    getSkirmishWoundLimit,
    skirmishWoundsTaken,
} from './skirmishWoundLimit';
import {
    cardCannotTakeWoundsWhile,
    getWhileRoamingPenaltyModifier,
    whileConditionHolds,
} from './stats/mechanics/whileModifier';

export function getCurrentSiteIndex(G: GameState): number {
    const fpId = G.fpPlayerId || '0';
    return G.players[fpId]?.currentSiteIndex ?? G.currentSiteIndex ?? 0;
}

/** Site du chemin où se trouve la compagnie (null si case vide). */
export function getCurrentSite(G: GameState): SiteCardState | null {
    const index = getCurrentSiteIndex(G);
    const site = G.path?.[index];
    return site ?? null;
}

/**
 * Prochain site de la Compagnie s’il est déjà posé sur le chemin
 * (sinon inconnu : en règles modernes le site suivant n’est posé qu’au déplacement).
 */
export function getFellowshipNextSite(G: GameState): SiteCardState | null {
    const index = getCurrentSiteIndex(G);
    const site = G.path?.[index + 1];
    return site ?? null;
}

/** Évite la re-entrée whileConditionHolds → isAtSiteWithKeyword → ici. */
let grantSiteKeywordGuard = false;

function siteNumberOnPath(G: GameState, site: SiteCardState): number | null {
    if (typeof site.siteNumber === 'number') return site.siteNumber;
    const idx = (G.path || []).findIndex(
        (entry) =>
            entry &&
            ((entry.instanceId && entry.instanceId === site.instanceId) ||
                entry === site ||
                (entry.id === site.id && entry.ownerId === site.ownerId))
    );
    return idx >= 0 ? idx + 1 : null;
}

/**
 * Terrains conférés par des situations en jeu
 * (« Any site 9 is a mountain », « Each site … is a battleground »).
 */
function addGrantedSiteKeywords(
    G: GameState,
    site: SiteCardState,
    found: Set<CardKeyword>
): void {
    if (grantSiteKeywordGuard) return;
    grantSiteKeywordGuard = true;
    try {
        forEachInPlayCard(G, (card) => {
            for (const ability of card.abilities || []) {
                if (ability.trigger?.type !== 'WHILE') continue;
                if (!whileConditionHolds(G, card, ability)) continue;
                for (const effect of ability.effects || []) {
                    if (effect.type !== 'GRANT_SITE_KEYWORD') continue;
                    if (effect.currentSite) {
                        const curIdx = getCurrentSiteIndex(G);
                        const siteIdx = (G.path || []).findIndex(
                            (entry) =>
                                entry &&
                                ((entry.instanceId &&
                                    site.instanceId &&
                                    entry.instanceId === site.instanceId) ||
                                    entry === site)
                        );
                        if (siteIdx < 0 || siteIdx !== curIdx) continue;
                    }
                    if (typeof effect.siteNumber === 'number') {
                        const num = siteNumberOnPath(G, site);
                        if (num !== effect.siteNumber) continue;
                    }
                    if (effect.keyword) found.add(effect.keyword);
                }
            }
        });
    } finally {
        grantSiteKeywordGuard = false;
    }
}

export function getEffectiveSiteKeywords(
    site: SiteCardState | null | undefined,
    G?: GameState
): CardKeyword[] {
    if (!site) return [];
    const found = new Set<CardKeyword>();
    for (const kw of site.keywords || []) {
        if (kw) found.add(kw as CardKeyword);
    }
    // « This site is a Plains. » / gains terrain — s’ajoute, ne remplace pas
    // (CR : « gains that keyword » ; White Hand Attacker → multi-terrains).
    for (const att of site.attachments || []) {
        for (const kw of att?.grantsKeywords || []) {
            if (kw) found.add(kw as CardKeyword);
        }
    }
    if (G) {
        addGrantedSiteKeywords(G, site, found);
    }
    return Array.from(found);
}

export function siteHasKeyword(
    site: SiteCardState | null | undefined,
    keyword: CardKeyword,
    G?: GameState
): boolean {
    return getEffectiveSiteKeywords(site, G).includes(keyword);
}

/** La compagnie est-elle sur un site portant ce mot-clé ? */
export function isAtSiteWithKeyword(
    G: GameState,
    keyword: CardKeyword
): boolean {
    return siteHasKeyword(getCurrentSite(G), keyword, G);
}

/**
 * Y a-t-il au moins un site posé sur le chemin avec ce mot-clé ?
 * (« spot an underground site », etc.)
 */
export function canSpotSiteWithKeyword(
    G: GameState,
    keyword: CardKeyword
): boolean {
    return countSitesWithKeyword(G, keyword) >= 1;
}

/** Nombre de sites posés sur le chemin portant ce mot-clé. */
export function countSitesWithKeyword(
    G: GameState,
    keyword: CardKeyword
): number {
    return (G.path || []).filter(
        (site) => site !== null && siteHasKeyword(site, keyword, G)
    ).length;
}

/** Sites du chemin matchant **au moins un** des terrains (1 fois / site). */
export function countSitesWithAnyKeyword(
    G: GameState,
    keywords: readonly CardKeyword[]
): number {
    if (!keywords.length) return 0;
    return (G.path || []).filter(
        (site) =>
            site !== null &&
            keywords.some((kw) => siteHasKeyword(site, kw, G))
    ).length;
}

export function isCurrentSiteSanctuary(G: GameState): boolean {
    const index = getCurrentSiteIndex(G);
    // Standard / post-Shadows : sites 3 et 6 du chemin sont des sanctuaires
    // (la carte y « gagne » Sanctuary tant qu’elle est à cet emplacement).
    if (index === 2 || index === 5) return true;
    // Sites pré-Shadows : mot-clé imprimé éventuel
    return siteHasKeyword(getCurrentSite(G), 'SANCTUARY', G);
}

function currentSiteHasPassiveEffect(
    G: GameState,
    effectType:
        | 'FORBID_FOLLOWER_TRANSFER'
        | 'FORBID_CULTURE_TOKEN_CHANGES'
        | 'FORBID_HEAL'
        | 'FORBID_WOUND_PREVENTION'
        | 'FORBID_REMOVE_BURDENS'
        | 'REMOVE_FROM_GAME_INSTEAD_OF_DISCARD'
): boolean {
    const site = getCurrentSite(G);
    if (!site?.abilities?.length) return false;
    return site.abilities.some(
        (ability) =>
            ability.trigger?.type === 'WHILE' &&
            (ability.effects || []).some((effect) => effect.type === effectType)
    );
}

/** Rohan Uplands : pas de blessures d’archerie sur les cibles du passif. */
export function cannotTakeArcheryWoundsFromSite(
    G: GameState,
    card: CardState
): boolean {
    if (
        card.cannotTakeArcheryWounds &&
        !card.suppressCharacterPlayRestrictionsUntil
    ) {
        return true;
    }
    const site = getCurrentSite(G);
    if (!site?.abilities?.length) return false;
    for (const ability of site.abilities) {
        if (ability.trigger?.type !== 'WHILE') continue;
        for (const effect of ability.effects || []) {
            if (effect.type !== 'FORBID_ARCHERY_WOUNDS') continue;
            if (cardMatchesTarget(card, effect.target)) return true;
        }
    }
    return false;
}

/**
 * Une blessure peut-elle être infligée à cette carte **maintenant** ?
 * Si non → la carte n’est pas une cible légale : effet / capacité / événement
 * ne peuvent pas être joués vers elle (CR : cible invalide = action illégale).
 */
export function canCardTakeWound(G: GameState, card: CardState): boolean {
    if (!card || card.isDead) return false;
    // Phase d’archerie (fenêtre ACTIONS → assignation) : immunités site / carte.
    if (G.archeryState && cannotTakeArcheryWoundsFromSite(G, card)) {
        return false;
    }
    // While « cannot take wounds » (Patrouille ourouke…).
    if (cardCannotTakeWoundsWhile(G, card)) {
        return false;
    }
    // Capacité activée « prevent all wounds » jusqu’à une phase (Faramir…).
    if (card.forbidWoundsUntil) {
        return false;
    }
    // Condition animée (Pallando Deceived…) : cannot take wounds.
    if (card.animatedMinion?.cannotTakeWounds) {
        return false;
    }
    // Plafond par escarmouche (Armure de Pippin) : déjà atteint → plus
    // aucune blessure n’est légale sur cette carte dans ce combat.
    const limit = getSkirmishWoundLimit(G, card);
    if (
        limit !== null &&
        skirmishWoundsTaken(card, G.activeSkirmishId) >= limit
    ) {
        return false;
    }
    return true;
}

/** Streets of Bree : suivants non transférables. */
export function isFollowerTransferForbidden(G: GameState): boolean {
    return currentSiteHasPassiveEffect(G, 'FORBID_FOLLOWER_TRANSFER');
}

/** Redhorn Pass : jetons de culture intouchables. */
export function areCultureTokenChangesForbidden(G: GameState): boolean {
    return currentSiteHasPassiveEffect(G, 'FORBID_CULTURE_TOKEN_CHANGES');
}

/** Steward's Tomb : blessures non soignables. */
export function areHealsForbidden(G: GameState): boolean {
    return currentSiteHasPassiveEffect(G, 'FORBID_HEAL');
}

/** Steward's Tomb : blessures non prévenables. */
export function isWoundPreventionForbidden(G: GameState): boolean {
    return currentSiteHasPassiveEffect(G, 'FORBID_WOUND_PREVENTION');
}

/** Steward's Tomb : fardeaux non retirables. */
export function areBurdenRemovalsForbidden(G: GameState): boolean {
    return currentSiteHasPassiveEffect(G, 'FORBID_REMOVE_BURDENS');
}

/** Foot of Mount Doom : la défausse est remplacée par le retrait du jeu. */
export function isDiscardReplacedByRemoval(G: GameState): boolean {
    return currentSiteHasPassiveEffect(
        G,
        'REMOVE_FROM_GAME_INSTEAD_OF_DISCARD'
    );
}

/**
 * Pile où doit atterrir une carte « à défausser » pour ce joueur :
 * les cartes retirées du jeu si Foot of Mount Doom est le site courant,
 * sinon sa défausse.
 */
export function discardDestinationPile(
    G: GameState,
    playerId: string
): CardState[] {
    const player = G.players[playerId];
    if (!player) return [];
    if (isDiscardReplacedByRemoval(G)) {
        if (!player.removedFromGame) player.removedFromGame = [];
        return player.removedFromGame;
    }
    if (!player.discard) player.discard = [];
    return player.discard;
}

/** Place une carte dans la pile de destination d’une défausse (voir ci-dessus). */
export function placeCardIntoDiscardPile(
    G: GameState,
    playerId: string,
    card: CardState
): void {
    discardDestinationPile(G, playerId).push(card);
}

/** Région 1 (sites 1–3), 2 (4–6) ou 3 (7–9). */
export function getSiteRegion(siteNumber: number): 1 | 2 | 3 {
    if (siteNumber <= 3) return 1;
    if (siteNumber <= 6) return 2;
    return 3;
}

/** Région où se trouve la compagnie (Standard). */
export function getFellowshipCurrentRegion(G: GameState): 1 | 2 | 3 {
    const index = getCurrentSiteIndex(G);
    return getSiteRegion(index + 1);
}

/** Sites posés sur le chemin dans une région donnée. */
export function getPathSitesInRegion(
    G: GameState,
    region: 1 | 2 | 3
): { site: SiteCardState; pathIndex: number }[] {
    const found: { site: SiteCardState; pathIndex: number }[] = [];
    for (let i = 0; i < 9; i++) {
        const site = G.path[i];
        if (!site) continue;
        const siteNumber = site.siteNumber ?? i + 1;
        if (getSiteRegion(siteNumber) === region) {
            found.push({ site, pathIndex: i });
        }
    }
    return found;
}

/** Sites remplaçables dans la région courante de la compagnie. */
export function getReplaceablePathSitesInCurrentRegion(
    G: GameState
): { site: SiteCardState; pathIndex: number }[] {
    return getPathSitesInRegion(G, getFellowshipCurrentRegion(G));
}

/** Crépuscule de région au déplacement vers ce numéro de site (Standard). */
export function getRegionTwilightBonus(siteNumber: number): number {
    const region = getSiteRegion(siteNumber);
    if (region === 2) return 3;
    if (region === 3) return 6;
    return 0;
}

/**
 * Sites du deck d’aventure éligibles pour un remplacement
 * (filtre terrain optionnel ; jamais un id déjà présent sur le chemin).
 */
export function getReplaceSiteCandidates(
    G: GameState,
    ownerId: string,
    siteKeyword?: CardKeyword,
    excludeSiteId?: string
): SiteCardState[] {
    const player = G.players[ownerId];
    if (!player?.sitesDeck?.length) return [];
    const pathIds = new Set(
        (G.path || [])
            .map((site) => site?.id)
            .filter((id): id is string => Boolean(id))
    );
    if (excludeSiteId) pathIds.add(excludeSiteId);
    return player.sitesDeck.filter((site) => {
        if (!site) return false;
        if (pathIds.has(site.id)) return false;
        if (siteKeyword && !siteHasKeyword(site, siteKeyword)) return false;
        return true;
    });
}

/** Au moins une paire (site path owned, site deck) pour EXCHANGE_SITE. */
export function canExchangeOwnedPathSite(
    G: GameState,
    ownerId: string
): boolean {
    return getOwnedPathSites(G, ownerId).some(
        ({ site }) =>
            getReplaceSiteCandidates(G, ownerId, undefined, site.id).length > 0
    );
}

/** Au moins une paire (site région, site deck) légale pour un replace REGION. */
export function canReplaceSiteInCurrentRegion(
    G: GameState,
    ownerId: string,
    siteKeyword?: CardKeyword
): boolean {
    return getReplaceablePathSitesInCurrentRegion(G).some(
        ({ site }) =>
            getReplaceSiteCandidates(G, ownerId, siteKeyword, site.id)
                .length > 0
    );
}

/** Sites du path dont le propriétaire n’est pas `ownerId` (Nelya…). */
export function getOpponentPathSites(
    G: GameState,
    ownerId: string
): { site: SiteCardState; pathIndex: number }[] {
    const found: { site: SiteCardState; pathIndex: number }[] = [];
    for (let i = 0; i < 9; i++) {
        const site = G.path[i];
        if (!site) continue;
        const siteOwner = site.ownerId || '';
        if (!siteOwner || siteOwner === ownerId) continue;
        found.push({ site, pathIndex: i });
    }
    return found;
}

/** Au moins une paire (site adverse path, site deck) pour REPLACE OPPONENT. */
export function canReplaceOpponentPathSite(
    G: GameState,
    ownerId: string,
    siteKeyword?: CardKeyword
): boolean {
    return getOpponentPathSites(G, ownerId).some(
        ({ site }) =>
            getReplaceSiteCandidates(G, ownerId, siteKeyword, site.id)
                .length > 0
    );
}

/** Sites du path dont `ownerId` est le joueur (pour échange Led Astray). */
export function getOwnedPathSites(
    G: GameState,
    ownerId: string
): { site: SiteCardState; pathIndex: number }[] {
    const found: { site: SiteCardState; pathIndex: number }[] = [];
    for (let i = 0; i < 9; i++) {
        const site = G.path[i];
        if (!site) continue;
        if ((site.ownerId || '') !== ownerId) continue;
        found.push({ site, pathIndex: i });
    }
    return found;
}

/** Défausse les conditions posées sur un site (pas de transfert au replace). */
export function discardSiteAttachments(
    G: GameState,
    site: SiteCardState | null | undefined
): void {
    const attachments = site?.attachments;
    if (!site || !attachments?.length) return;

    const fpId = G.fpPlayerId || '0';
    const shadowId = Object.keys(G.players).find((id) => id !== fpId) || '1';

    for (const att of attachments) {
        if (!att) continue;
        const ownerId =
            att.kind === 'FREE_PEOPLE'
                ? fpId
                : att.kind === 'SHADOW'
                  ? shadowId
                  : fpId;
        const player = G.players[ownerId];
        if (!player) continue;
        placeCardIntoDiscardPile(G, ownerId, att as CardState);
    }
    site.attachments = [];
}

/** Défausse les séides empilés sur un site (replace — pas de transfert). */
export function discardSiteStacked(
    G: GameState,
    site: SiteCardState | null | undefined
): void {
    const stacked = site?.stacked;
    if (!site || !stacked?.length) return;

    const fpId = G.fpPlayerId || '0';
    const shadowId = Object.keys(G.players).find((id) => id !== fpId) || '1';

    for (const card of stacked) {
        if (!card) continue;
        const ownerId =
            card.kind === 'FREE_PEOPLE'
                ? fpId
                : card.kind === 'SHADOW'
                  ? shadowId
                  : shadowId;
        const player = G.players[ownerId];
        if (!player) continue;
        placeCardIntoDiscardPile(G, ownerId, card);
    }
    site.stacked = [];
}

/** Sites contrôlés par un joueur, plus bas numéro d’abord. */
export function getSitesControlledBy(
    G: GameState,
    playerId: string
): { site: SiteCardState; pathIndex: number }[] {
    const found: { site: SiteCardState; pathIndex: number }[] = [];
    for (let i = 0; i < (G.path?.length || 0); i++) {
        const site = G.path?.[i];
        if (!site?.controlledBy) continue;
        if (String(site.controlledBy) !== String(playerId)) continue;
        found.push({ site, pathIndex: i });
    }
    found.sort((a, b) => {
        const na = a.site.siteNumber ?? a.pathIndex + 1;
        const nb = b.site.siteNumber ?? b.pathIndex + 1;
        return na - nb;
    });
    return found;
}

export function findStackedCardSite(
    G: GameState,
    cardId: string
): { site: SiteCardState; pathIndex: number; card: CardState } | null {
    for (let i = 0; i < (G.path?.length || 0); i++) {
        const site = G.path?.[i];
        if (!site?.stacked?.length) continue;
        const card = site.stacked.find(
            (c) => c && (c.instanceId === cardId || c.id === cardId)
        );
        if (card) return { site, pathIndex: i, card };
    }
    return null;
}

/** Séides empilés sur tes sites contrôlés, optionnellement filtrés. */
export function getStackedMinionsOnControlledSites(
    G: GameState,
    controllerId: string,
    filter?: string[][]
): CardState[] {
    const found: CardState[] = [];
    for (const { site } of getSitesControlledBy(G, controllerId)) {
        for (const card of site.stacked || []) {
            if (!card || card.type !== 'MINION' || card.kind !== 'SHADOW') {
                continue;
            }
            if (filter && !cardMatchesTarget(card, filter)) continue;
            found.push(card);
        }
    }
    return found;
}

export function isCardStackedOnControlledSite(
    G: GameState,
    card: CardState,
    controllerId: string
): boolean {
    const loc = findStackedCardSite(G, card.instanceId || card.id);
    if (!loc) return false;
    return String(loc.site.controlledBy) === String(controllerId);
}

/**
 * Retire une carte du champ de bataille (sans la défausser).
 * Défausse ses attachements.
 */
export function detachCardFromBattlefield(
    G: GameState,
    card: CardState
): CardState | null {
    const targetId = card.instanceId || card.id;
    if (!targetId || !G.battlefield) return null;
    const index = G.battlefield.findIndex(
        (c) => c && (c.instanceId === targetId || c.id === targetId)
    );
    if (index < 0) return null;
    const [removed] = G.battlefield.splice(index, 1);
    if (!removed) return null;

    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';
    for (const att of removed.attachments || []) {
        if (!att) continue;
        const ownerId =
            att.kind === 'FREE_PEOPLE'
                ? fpId
                : att.kind === 'SHADOW'
                  ? shadowId
                  : shadowId;
        const player = G.players[ownerId];
        if (!player) continue;
        placeCardIntoDiscardPile(G, ownerId, att);
    }
    removed.attachments = [];
    return removed;
}

/**
 * Empile un séide du champ de bataille sur un site contrôlé.
 * Sans `chosenSiteId` : plus bas numéro contrôlé (1ʳᵉ verticale).
 */
export function stackMinionOnControlledSite(
    G: GameState,
    card: CardState,
    controllerId: string,
    chosenSiteId?: string
): SiteCardState | null {
    if (card.type !== 'MINION' || card.kind !== 'SHADOW') return null;

    const controlled = getSitesControlledBy(G, controllerId);
    if (controlled.length === 0) return null;

    let target = controlled[0];
    if (chosenSiteId) {
        const match = controlled.find(
            ({ site }) =>
                site.instanceId === chosenSiteId || site.id === chosenSiteId
        );
        if (!match) return null;
        target = match;
    }

    const removed = detachCardFromBattlefield(G, card);
    if (!removed) return null;

    if (!target.site.stacked) target.site.stacked = [];
    target.site.stacked.push(removed);
    return target.site;
}

/**
 * Joue un séide empilé sur un site contrôlé vers le champ de bataille.
 * Retourne le coût crépuscule payé, ou null si échec.
 */
export function playStackedMinion(
    G: GameState,
    card: CardState,
    controllerId: string,
    twilightReduce = 0,
    twilightModifier = 0
): number | null {
    const loc = findStackedCardSite(G, card.instanceId || card.id);
    if (!loc) return null;
    if (String(loc.site.controlledBy) !== String(controllerId)) return null;

    const currentSiteIndex = getCurrentSiteIndex(G);
    const baseCost = getEffectiveTwilightCost(
        card,
        currentSiteIndex,
        twilightModifier,
        getWhileRoamingPenaltyModifier(G, card)
    );
    const cost = Math.max(0, baseCost - (twilightReduce || 0));
    if ((G.twilightPool || 0) < cost) return null;

    const stackIndex = (loc.site.stacked || []).findIndex(
        (c) =>
            c &&
            (c.instanceId === (card.instanceId || card.id) ||
                c.id === (card.instanceId || card.id))
    );
    if (stackIndex < 0) return null;
    const [played] = loc.site.stacked!.splice(stackIndex, 1);
    if (!played) return null;

    G.twilightPool = (G.twilightPool || 0) - cost;
    if (!G.battlefield) G.battlefield = [];
    G.battlefield.push(played);
    return cost;
}

/**
 * Sites déjà passés par la compagnie, non contrôlés — éligibles au contrôle (CR).
 * Ordre : plus bas numéro de site d’abord.
 */
export function getControllablePathSites(
    G: GameState
): { site: SiteCardState; pathIndex: number }[] {
    const currentIndex = getCurrentSiteIndex(G);
    const found: { site: SiteCardState; pathIndex: number }[] = [];
    for (let i = 0; i < currentIndex; i++) {
        const site = G.path?.[i];
        if (!site) continue;
        if (site.controlledBy) continue;
        found.push({ site, pathIndex: i });
    }
    found.sort((a, b) => {
        const na = a.site.siteNumber ?? a.pathIndex + 1;
        const nb = b.site.siteNumber ?? b.pathIndex + 1;
        return na - nb;
    });
    return found;
}

/** Y a-t-il au moins un site contrôlable sur le chemin ? */
export function canTakeControlOfASite(G: GameState): boolean {
    return getControllablePathSites(G).length > 0;
}

/** Nombre de sites contrôlés par un joueur. */
export function countSitesControlledBy(
    G: GameState,
    playerId: string
): number {
    return (G.path || []).filter(
        (site) => site !== null && site.controlledBy === playerId
    ).length;
}

/**
 * Prend le contrôle du site non contrôlé de plus bas numéro déjà passé.
 * Le site reste sur le chemin (drapeau joueur) — pas de déplacement en support.
 */
export function takeControlOfSite(
    G: GameState,
    playerId: string
): SiteCardState | null {
    const [first] = getControllablePathSites(G);
    if (!first) return null;
    first.site.controlledBy = playerId;
    return first.site;
}

/**
 * Sites contrôlés par un adversaire — éligibles à la libération (CR).
 * Ordre : plus haut numéro de site d’abord.
 */
export function getLiberatableSites(
    G: GameState,
    liberatingPlayerId: string
): { site: SiteCardState; pathIndex: number }[] {
    const found: { site: SiteCardState; pathIndex: number }[] = [];
    for (let i = 0; i < (G.path?.length || 0); i++) {
        const site = G.path?.[i];
        if (!site?.controlledBy) continue;
        if (site.controlledBy === liberatingPlayerId) continue;
        found.push({ site, pathIndex: i });
    }
    found.sort((a, b) => {
        const na = a.site.siteNumber ?? a.pathIndex + 1;
        const nb = b.site.siteNumber ?? b.pathIndex + 1;
        return nb - na;
    });
    return found;
}

export function canLiberateASite(
    G: GameState,
    liberatingPlayerId: string
): boolean {
    return getLiberatableSites(G, liberatingPlayerId).length > 0;
}

/**
 * Libère le site adverse contrôlé de plus haut numéro.
 * Reste sur le chemin ; conditions attachées défaussées (stack plus tard).
 */
export function liberateSite(
    G: GameState,
    liberatingPlayerId: string
): SiteCardState | null {
    const [first] = getLiberatableSites(G, liberatingPlayerId);
    if (!first) return null;
    discardSiteAttachments(G, first.site);
    // Stack : les séides restent empilés (inertes sans contrôle) — pas de défausse.
    delete first.site.controlledBy;
    return first.site;
}

/**
 * Remplace un site du chemin par un site du deck d’aventure du propriétaire.
 * Pas de crépuscule de move / MOVES_FROM|TO. Attachments défaussés (pas transférés).
 */
export function replacePathSiteFromDeck(
    G: GameState,
    ownerId: string,
    pathIndex: number,
    newSiteId: string,
    siteKeyword?: CardKeyword
): boolean {
    const player = G.players[ownerId];
    if (!player?.sitesDeck) return false;

    const oldSite = G.path?.[pathIndex] ?? null;
    if (!oldSite) return false;

    const deckIndex = player.sitesDeck.findIndex(
        (s) => s && (s.instanceId === newSiteId || s.id === newSiteId)
    );
    if (deckIndex < 0) return false;
    const newSite = player.sitesDeck[deckIndex];
    if (!newSite) return false;
    if (newSite.id === oldSite.id) return false;
    if (siteKeyword && !siteHasKeyword(newSite, siteKeyword)) return false;

    player.sitesDeck.splice(deckIndex, 1);

    const siteNumber = oldSite.siteNumber ?? pathIndex + 1;

    discardSiteAttachments(G, oldSite);
    discardSiteStacked(G, oldSite);

    newSite.siteNumber = siteNumber;
    newSite.ownerId = ownerId;
    newSite.attachments = [];
    newSite.stacked = [];
    delete newSite.controlledBy;

    const returned: SiteCardState = {
        ...oldSite,
        siteNumber: undefined,
        attachments: [],
        stacked: [],
        controlledBy: undefined,
    };
    const returnOwnerId = oldSite.ownerId || ownerId;
    const returnPlayer = G.players[returnOwnerId];
    if (returnPlayer?.sitesDeck) {
        returnPlayer.sitesDeck.push(returned);
    } else {
        player.sitesDeck.push(returned);
    }

    G.path[pathIndex] = newSite;
    return true;
}

/**
 * Remplace le site courant par un site du deck d’aventure du propriétaire.
 * Pas de crépuscule de move / MOVES_FROM|TO. Attachments défaussés (pas transférés).
 */
export function replaceCurrentSiteFromDeck(
    G: GameState,
    ownerId: string,
    newSiteId: string,
    siteKeyword?: CardKeyword
): boolean {
    return replacePathSiteFromDeck(
        G,
        ownerId,
        getCurrentSiteIndex(G),
        newSiteId,
        siteKeyword
    );
}

/**
 * Index du « prochain site » de la Compagnie (emplacement suivant sur le chemin).
 * −1 si déjà au site 9 (plus de prochain).
 */
export function getNextSitePathIndex(G: GameState): number {
    const current = getCurrentSiteIndex(G);
    const next = current + 1;
    if (next < 0 || next > 8) return -1;
    return next;
}

/**
 * Jouer le prochain site hors déplacement (Mere, One Good Turn…).
 * OK même si le prochain site est déjà posé (remplacement CR).
 * Deck = joueur qui active (`ownerId`).
 */
export function canPlayNextSiteFromDeck(
    G: GameState,
    ownerId: string
): boolean {
    const nextIndex = getNextSitePathIndex(G);
    if (nextIndex < 0) return false;
    const occupying = G.path?.[nextIndex] ?? null;
    return (
        getReplaceSiteCandidates(G, ownerId, undefined, occupying?.id)
            .length > 0
    );
}

/**
 * Pose / remplace le prochain site depuis le deck d’aventure du joueur actif.
 * Hors déplacement : pas d’avance de compagnie, pas de crépuscule de move.
 * Si le prochain site est déjà là : remplace (transfert attachés / empilés /
 * contrôle ; ancien site → deck d’aventure de son propriétaire) — CR / wiki.
 */
export function playNextSiteFromDeck(
    G: GameState,
    ownerId: string,
    siteId: string
): boolean {
    const player = G.players[ownerId];
    if (!player?.sitesDeck) return false;

    const nextIndex = getNextSitePathIndex(G);
    if (nextIndex < 0) return false;

    const oldSite = G.path?.[nextIndex] ?? null;
    const deckIndex = player.sitesDeck.findIndex(
        (s) => s && (s.instanceId === siteId || s.id === siteId)
    );
    if (deckIndex < 0) return false;
    const playedSite = player.sitesDeck[deckIndex];
    if (!playedSite) return false;
    if (oldSite && playedSite.id === oldSite.id) return false;

    player.sitesDeck.splice(deckIndex, 1);

    const siteNumber = nextIndex + 1;
    playedSite.ownerId = ownerId;
    playedSite.siteNumber = siteNumber;

    if (oldSite) {
        // Transfert des cartes sur / empilées + contrôle (CR « replacing sites »).
        playedSite.attachments = [...(oldSite.attachments || [])];
        playedSite.stacked = [...(oldSite.stacked || [])];
        if (oldSite.controlledBy) {
            playedSite.controlledBy = oldSite.controlledBy;
        } else {
            delete playedSite.controlledBy;
        }

        const returned: SiteCardState = {
            ...oldSite,
            siteNumber: undefined,
            attachments: [],
            stacked: [],
            controlledBy: undefined,
        };
        const returnOwnerId = oldSite.ownerId || ownerId;
        const returnPlayer = G.players[returnOwnerId];
        if (returnPlayer?.sitesDeck) {
            returnPlayer.sitesDeck.push(returned);
        } else {
            player.sitesDeck.push(returned);
        }

        G.path[nextIndex] = playedSite;
        setStatus(G, 'SITE_REPLACES_NEXT', {
            site: playedSite.name || playedSite.i18n?.fr?.title || 'Site',
        });
        return true;
    }

    playedSite.attachments = playedSite.attachments || [];
    playedSite.stacked = playedSite.stacked || [];
    delete playedSite.controlledBy;
    G.path[nextIndex] = playedSite;
    setStatus(G, 'SITE_PLACED_NEXT', {
        site: playedSite.name || playedSite.i18n?.fr?.title || 'Site',
    });
    return true;
}

