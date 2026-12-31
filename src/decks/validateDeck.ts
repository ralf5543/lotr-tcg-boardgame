import { getCardById } from '../game/cardsData';
import { cardMatchesTarget } from '../game/engine/validations/matchers';
import { getEffectiveKeywords } from '../game/engine/keywords/keywordUtils';
import type { Ability, CardState, CostSelector } from '../game/types';
import type { DeckWhereKey } from '../i18n/ui/deckValidation';
import {
    getGameFormatLabel,
    isCardSetLegal,
    isOnRList,
    isOnXList,
    isStandardSiteSet,
    MAX_COPIES_PER_TITLE,
    MAX_RING_BEARER_COPIES_IN_DECK,
    MAX_SITES_SAME_TWILIGHT,
    MIN_DRAW_DECK_SIZE,
    normalizeDeckFormat,
    STARTING_FELLOWSHIP_TWILIGHT_CAP,
    type GameFormatId,
} from './formatRules';
import type { DeckConfig, DeckIssue, DeckValidationResult } from './types';

function isSiteCard(card: CardState): boolean {
    const raw = card as CardState & { type?: string; kind?: string };
    return raw.type === 'SITE' || raw.kind === 'SITE';
}

function issue(
    code: string,
    message: string,
    severity: DeckIssue['severity'] = 'error',
    params?: DeckIssue['params']
): DeckIssue {
    return { code, severity, message, params };
}

function cardTitle(card: CardState): string {
    return (
        card.i18n?.en?.title ||
        card.i18n?.fr?.title ||
        card.title ||
        card.id
    ).trim();
}

function resolveCard(id: string): CardState | undefined {
    return getCardById(id);
}

/** Seul Frodon jouable comme compagnon, jamais comme Porteur. */
export const FRODO_COMPANION_ONLY_ID = '13R149';

function cardTitleKey(card: CardState): string {
    return cardTitle(card).toLowerCase();
}

export function isFrodoCard(card: CardState | undefined): boolean {
    if (!card) return false;
    const title = cardTitleKey(card);
    return title === 'frodo' || title === 'frodon';
}

export function isLegalRingBearer(card: CardState | undefined): boolean {
    if (!card || card.type !== 'COMPANION') return false;
    if (card.id === FRODO_COMPANION_ONLY_ID) return false;
    if (card.canBeRingbearer) return true;
    return isFrodoCard(card);
}

/** Compagnon de départ : pas un Frodon Porteur (sauf 13R149). */
export function isStartingFellowshipCompanion(
    card: CardState | undefined
): boolean {
    if (!card || card.type !== 'COMPANION') return false;
    if (isFrodoCard(card) && card.id !== FRODO_COMPANION_ONLY_ID) return false;
    return true;
}

export function isOneRing(card: CardState | undefined): boolean {
    return Boolean(card && card.type === 'RING');
}

/**
 * Réductions WHILE évaluables hors plateau :
 * - Halbarad : Porteur résist. ≥ N
 * - Éomer / Théoden… : spot classe déjà en jeu (Porteur + compagnons
 *   posés avant — CR 4.0 Starting Fellowship : un autre Homme Rohan d’abord ;
 *   la carte en cours de pose ne se spot pas elle-même).
 */
/** Résistance imprimée du Porteur (défaut 6, comme en jeu). */
function ringBearerPrintedResistance(
    ringBearer?: CardState | null
): number {
    if (!ringBearer) return 0;
    const raw = Number(ringBearer.resistance);
    return Number.isFinite(raw) && raw > 0 ? raw : 6;
}

/** Clés de trigger WHILE qu’on sait évaluer à la construction. */
const DECK_BUILD_WHILE_KEYS = new Set([
    'type',
    'spot',
    'ringBearerMinResistance',
]);

function isDeckBuildEvaluableWhile(
    trigger: Extract<Ability['trigger'], { type: 'WHILE' }>
): boolean {
    for (const key of Object.keys(trigger)) {
        if (DECK_BUILD_WHILE_KEYS.has(key)) continue;
        const val = (trigger as Record<string, unknown>)[key];
        if (val === undefined || val === null) continue;
        if (Array.isArray(val) && val.length === 0) continue;
        if (typeof val === 'boolean' && !val) continue;
        // Condition hors portée (site, menaces, jetons…) → ignore ce passif.
        return false;
    }
    const hasSpot = Array.isArray(trigger.spot) && trigger.spot.length > 0;
    const minRes = trigger.ringBearerMinResistance;
    const hasRb = typeof minRes === 'number' && minRes > 0;
    return hasSpot || hasRb;
}

function deckBuildSpotSatisfied(
    spot: CostSelector[],
    source: CardState,
    alreadyInPlay: CardState[]
): boolean {
    for (const req of spot) {
        // Attachements / force relative : pas connus à la construction.
        if (req.bearing?.length || req.minAttachments || req.lessStrengthThanBearer) {
            return false;
        }
        const count = req.count || 1;
        // Jamais la carte en cours de pose (même sans excludeSource papier).
        let cards = alreadyInPlay.filter(
            (c) => c !== source && cardMatchesTarget(c, req.target)
        );
        if (req.excludeSource) {
            cards = cards.filter((c) => c.id !== source.id);
        }
        if (req.excludeKeywords?.length) {
            const banned = new Set(
                req.excludeKeywords.map((k) => String(k).toUpperCase())
            );
            cards = cards.filter((c) => {
                const kws = getEffectiveKeywords(c);
                return !kws.some(
                    (kw) =>
                        banned.has(kw.key) ||
                        banned.has(String(kw.raw).toUpperCase())
                );
            });
        }
        if (typeof req.minVitality === 'number' && req.minVitality > 0) {
            cards = cards.filter(
                (c) => (Number(c.vitality) || 0) >= req.minVitality!
            );
        }
        if (cards.length < count) return false;
    }
    return true;
}

function deckBuildTwilightCostModifier(
    card: CardState,
    ringBearer?: CardState | null,
    alreadyInPlay: CardState[] = []
): number {
    let mod = 0;
    const rbRes = ringBearerPrintedResistance(ringBearer);
    for (const ability of card.abilities || []) {
        if (ability.trigger?.type !== 'WHILE') continue;
        if (!isDeckBuildEvaluableWhile(ability.trigger)) continue;

        const minRes = ability.trigger.ringBearerMinResistance;
        if (typeof minRes === 'number' && minRes > 0 && rbRes < minRes) {
            continue;
        }
        if (
            ability.trigger.spot?.length &&
            !deckBuildSpotSatisfied(
                ability.trigger.spot,
                card,
                alreadyInPlay
            )
        ) {
            continue;
        }

        for (const effect of ability.effects || []) {
            if (effect.type !== 'MODIFY_STAT') continue;
            if (effect.stat !== 'TWILIGHT_COST') continue;
            if (effect.target !== 'SELF') continue;
            mod += Number(effect.value) || 0;
        }
    }
    return mod;
}

/**
 * Coût crépuscule d’un compagnon de départ, avec les cartes **déjà posées**
 * (Porteur + compagnons précédents). Ordre CR : une par une.
 */
export function startingCompanionTwilightCost(
    card: CardState,
    ringBearer?: CardState | null,
    alreadyInPlay?: CardState[] | null
): number {
    const printed = Number(card.twilightCost) || 0;
    const reduce = Number(card.startingFellowshipTwilightReduce) || 0;
    const pool =
        alreadyInPlay ?? (ringBearer ? [ringBearer] : []);
    const whileMod = deckBuildTwilightCostModifier(card, ringBearer, pool);
    return Math.max(0, printed - reduce + whileMod);
}

function permuteIndices(n: number): number[][] {
    if (n <= 0) return [[]];
    if (n === 1) return [[0]];
    const out: number[][] = [];
    const walk = (prefix: number[], rest: number[]) => {
        if (rest.length === 0) {
            out.push(prefix);
            return;
        }
        for (let i = 0; i < rest.length; i++) {
            walk(
                [...prefix, rest[i]!],
                [...rest.slice(0, i), ...rest.slice(i + 1)]
            );
        }
    };
    walk(
        [],
        Array.from({ length: n }, (_, i) => i)
    );
    return out;
}

/**
 * Coût total mini de la compagnie de départ (meilleur ordre de pose).
 * `unitCosts` aligné sur `companions` (coûts de cet ordre optimal).
 */
export function computeStartingFellowshipTwilight(
    companions: CardState[],
    ringBearer?: CardState | null
): { total: number; unitCosts: number[] } {
    if (companions.length === 0) {
        return { total: 0, unitCosts: [] };
    }
    let bestTotal = Number.POSITIVE_INFINITY;
    let bestCosts = companions.map(() => 0);

    for (const order of permuteIndices(companions.length)) {
        const played: CardState[] = ringBearer ? [ringBearer] : [];
        const costs = new Array<number>(companions.length).fill(0);
        let total = 0;
        for (const i of order) {
            const card = companions[i]!;
            const cost = startingCompanionTwilightCost(card, ringBearer, played);
            costs[i] = cost;
            total += cost;
            played.push(card);
        }
        if (total < bestTotal) {
            bestTotal = total;
            bestCosts = costs;
        }
    }
    return { total: bestTotal, unitCosts: bestCosts };
}

function pushForbiddenCard(
    errors: DeckIssue[],
    id: string,
    card: CardState | undefined,
    where: DeckWhereKey,
    format: GameFormatId,
    opts?: { checkFormatSet?: boolean }
): void {
    if (!card) {
        errors.push(
            issue(
                'UNKNOWN_CARD',
                `Carte introuvable : ${id} (${where}).`,
                'error',
                { id, where }
            )
        );
        return;
    }
    if (isOnXList(id, format)) {
        errors.push(
            issue(
                'X_LIST',
                `${cardTitle(card)} (${id}) est sur la liste X (${where}).`,
                'error',
                { title: cardTitle(card), id, where }
            )
        );
    }
    // Sites : pool 11–18 géré à part (SITE_SET), pas le filtre block.
    if (opts?.checkFormatSet !== false && !isSiteCard(card)) {
        const set = Number(card.set) || 0;
        if (!isCardSetLegal(set, format)) {
            const formatLabel = getGameFormatLabel(format);
            errors.push(
                issue(
                    'FORMAT_SET',
                    `${cardTitle(card)} (${id}) : set ${set} hors format ${formatLabel} (${where}).`,
                    'error',
                    {
                        title: cardTitle(card),
                        id,
                        set,
                        format: formatLabel,
                        where,
                    }
                )
            );
        }
    }
}

/**
 * Valide un deck pour un format de légalité.
 * Sans `formatOverride` : `config.format` (défaut Expanded).
 * Avec override : règles du format de table (partie, liste compatible).
 * `ok` = aucune erreur (les avertissements n’empêchent pas « Jouable »).
 */
export function validateDeck(
    config: DeckConfig,
    formatOverride?: GameFormatId | unknown
): DeckValidationResult {
    const errors: DeckIssue[] = [];
    const warnings: DeckIssue[] = [];
    const format = normalizeDeckFormat(
        formatOverride ?? config.format
    );

    if (!config.name?.trim()) {
        errors.push(issue('NAME', 'Le deck doit avoir un nom.'));
    }

    const rb = resolveCard(config.ringBearerId);
    pushForbiddenCard(errors, config.ringBearerId, rb, 'ringBearer', format);
    if (!isLegalRingBearer(rb)) {
        errors.push(
            issue(
                'RING_BEARER',
                'Porteur invalide : choisissez Frodon ou un personnage pouvant porter l’Anneau.'
            )
        );
    }

    const ring = resolveCard(config.oneRingId);
    pushForbiddenCard(errors, config.oneRingId, ring, 'oneRing', format);
    if (!isOneRing(ring)) {
        errors.push(
            issue(
                'ONE_RING',
                'L’Anneau Unique doit être une carte de type Anneau.'
            )
        );
    }

    // Compagnons de départ
    let startingCost = 0;
    const startingIds = config.startingCompanionIds || [];
    const startingCards: CardState[] = [];
    for (const id of startingIds) {
        const card = resolveCard(id);
        pushForbiddenCard(errors, id, card, 'starting', format);
        if (!card) continue;
        if (!isStartingFellowshipCompanion(card)) {
            errors.push(
                issue(
                    'STARTING_TYPE',
                    isFrodoCard(card)
                        ? `${cardTitle(card)} ne peut pas être dans la compagnie de départ.`
                        : `${cardTitle(card)} n’est pas un compagnon (compagnie de départ).`,
                    'error',
                    {
                        title: cardTitle(card),
                        frodo: isFrodoCard(card) ? 1 : 0,
                    }
                )
            );
            continue;
        }
        if (rb && cardTitle(card).toLowerCase() === cardTitle(rb).toLowerCase()) {
            // Même titre que le Porteur en départ : inhabituel mais possible (autre version).
        }
        startingCards.push(card);
    }
    startingCost = computeStartingFellowshipTwilight(
        startingCards,
        rb
    ).total;
    if (startingCost > STARTING_FELLOWSHIP_TWILIGHT_CAP) {
        errors.push(
            issue(
                'STARTING_COST',
                `Coût de la compagnie de départ : ${startingCost} (max ${STARTING_FELLOWSHIP_TWILIGHT_CAP}).`,
                'error',
                {
                    cost: startingCost,
                    max: STARTING_FELLOWSHIP_TWILIGHT_CAP,
                }
            )
        );
    }

    const freePeople = config.freePeople || [];
    const shadow = config.shadow || [];

    for (const id of freePeople) {
        const card = resolveCard(id);
        pushForbiddenCard(errors, id, card, 'fpDraw', format);
        if (!card) continue;
        if (isSiteCard(card)) {
            errors.push(
                issue(
                    'FP_SITE',
                    `Site interdit dans la pioche : ${id}.`,
                    'error',
                    { id }
                )
            );
        }
        if (card.type === 'RING') {
            errors.push(
                issue(
                    'FP_RING',
                    `Anneau interdit dans la pioche : ${id}.`,
                    'error',
                    { id }
                )
            );
        }
        if (card.kind === 'SHADOW') {
            // Avertissement : données / Gollum parfois ambigus ; ne bloque pas « Jouable ».
            warnings.push(
                issue(
                    'FP_KIND',
                    `${cardTitle(card)} est marquée Ombre (pioche Peuples Libres).`,
                    'warning',
                    { title: cardTitle(card) }
                )
            );
        }
    }

    for (const id of shadow) {
        const card = resolveCard(id);
        pushForbiddenCard(errors, id, card, 'shadowDraw', format);
        if (!card) continue;
        if (isSiteCard(card)) {
            errors.push(
                issue(
                    'SHADOW_SITE',
                    `Site interdit dans la pioche : ${id}.`,
                    'error',
                    { id }
                )
            );
        }
        if (card.type === 'RING') {
            errors.push(
                issue(
                    'SHADOW_RING',
                    `Anneau interdit dans la pioche : ${id}.`,
                    'error',
                    { id }
                )
            );
        }
        if (card.kind === 'FREE_PEOPLE') {
            warnings.push(
                issue(
                    'SHADOW_KIND',
                    `${cardTitle(card)} est marquée Peuples Libres (pioche Ombre).`,
                    'warning',
                    { title: cardTitle(card) }
                )
            );
        }
    }

    const fpCount = freePeople.length + startingIds.length;
    const shadowCount = shadow.length;
    if (fpCount !== shadowCount) {
        errors.push(
            issue(
                'BALANCE',
                `Peuples Libres (${fpCount} = pioche ${freePeople.length} + départ ${startingIds.length}) ≠ Ombre (${shadowCount}).`,
                'error',
                {
                    fp: fpCount,
                    fpDraw: freePeople.length,
                    starting: startingIds.length,
                    shadow: shadowCount,
                }
            )
        );
    }
    const drawSize = freePeople.length + shadow.length + startingIds.length;
    if (drawSize < MIN_DRAW_DECK_SIZE) {
        errors.push(
            issue(
                'SIZE',
                `Pioche trop petite : ${drawSize} cartes (min ${MIN_DRAW_DECK_SIZE}, départ inclus).`,
                'error',
                { n: drawSize, min: MIN_DRAW_DECK_SIZE }
            )
        );
    }

    // Copies par titre (pioche + départ)
    const titleCounts = new Map<string, number>();
    for (const id of [...freePeople, ...shadow, ...startingIds]) {
        const card = resolveCard(id);
        if (!card) continue;
        const title = cardTitle(card).toLowerCase();
        titleCounts.set(title, (titleCounts.get(title) || 0) + 1);
    }
    const rbTitle = rb ? cardTitle(rb).toLowerCase() : '';
    for (const [title, count] of titleCounts) {
        const max =
            rbTitle && title === rbTitle
                ? MAX_RING_BEARER_COPIES_IN_DECK
                : MAX_COPIES_PER_TITLE;
        if (count > max) {
            errors.push(
                issue(
                    'COPIES',
                    `Trop de copies de « ${title} » : ${count} (max ${max}).`,
                    'error',
                    { title, count, max }
                )
            );
        }
    }

    // R-list : au plus 1 exemplaire par id (pioche + départ + porteur + anneau)
    const idCounts = new Map<string, number>();
    for (const id of [
        config.ringBearerId,
        config.oneRingId,
        ...startingIds,
        ...freePeople,
        ...shadow,
    ]) {
        if (!id) continue;
        const key = id.toLowerCase();
        idCounts.set(key, (idCounts.get(key) || 0) + 1);
    }
    const reportedRList = new Set<string>();
    for (const [key, count] of idCounts) {
        if (count <= 1 || reportedRList.has(key)) continue;
        // Retrouver un id d’origine pour le lookup (casse).
        const sampleId =
            [
                config.ringBearerId,
                config.oneRingId,
                ...startingIds,
                ...freePeople,
                ...shadow,
            ].find((id) => id.toLowerCase() === key) || key;
        if (!isOnRList(sampleId, format)) continue;
        reportedRList.add(key);
        const card = resolveCard(sampleId);
        const title = card ? cardTitle(card) : sampleId;
        errors.push(
            issue(
                'R_LIST',
                `${title} (${sampleId}) : liste R — 1 exemplaire max (actuellement ${count}).`,
                'error',
                { title, id: sampleId, count, max: 1 }
            )
        );
    }

    // Sites
    const siteIds = config.siteIds || [];
    if (siteIds.length !== 9) {
        errors.push(
            issue(
                'SITE_COUNT',
                `Le paquet d’aventure doit avoir 9 sites (actuellement ${siteIds.length}).`,
                'error',
                { n: siteIds.length }
            )
        );
    }
    const seenSites = new Set<string>();
    const twilightCounts = new Map<number, number>();
    for (const id of siteIds) {
        if (seenSites.has(id.toLowerCase())) {
            errors.push(
                issue('SITE_DUP', `Site en double : ${id}.`, 'error', {
                    id,
                })
            );
        }
        seenSites.add(id.toLowerCase());
        const card = resolveCard(id);
        pushForbiddenCard(errors, id, card, 'adventure', format, {
            checkFormatSet: false,
        });
        if (!card) continue;
        if (!isSiteCard(card)) {
            errors.push(
                issue('SITE_TYPE', `${id} n’est pas un site.`, 'error', {
                    id,
                })
            );
            continue;
        }
        if (!isStandardSiteSet(Number(card.set) || 0)) {
            errors.push(
                issue(
                    'SITE_SET',
                    `${cardTitle(card)} (${id}) : sites sets 11–18 uniquement.`,
                    'error',
                    { title: cardTitle(card), id }
                )
            );
        }
        const tw = Number(card.twilightCost) || 0;
        twilightCounts.set(tw, (twilightCounts.get(tw) || 0) + 1);
    }
    for (const [tw, count] of twilightCounts) {
        if (count > MAX_SITES_SAME_TWILIGHT) {
            errors.push(
                issue(
                    'SITE_TWILIGHT',
                    `${count} sites à crépuscule ${tw} (max ${MAX_SITES_SAME_TWILIGHT}).`,
                    'error',
                    {
                        count,
                        tw,
                        max: MAX_SITES_SAME_TWILIGHT,
                    }
                )
            );
        }
    }

    return {
        ok: errors.length === 0,
        errors,
        warnings,
    };
}

/**
 * Deck jouable dans le format de table : légal sous ces règles
 * (un deck WotR peut l’être en Expanded / Open ; l’inverse non).
 */
export function isDeckCompatibleWithFormat(
    config: DeckConfig,
    tableFormat: GameFormatId | unknown
): boolean {
    return validateDeck(config, tableFormat).ok;
}

/**
 * Choisit un deck **jouable** pour l’actif (siège).
 * Si `preferredId` est valide → le garde ; sinon voisin après / avant,
 * puis premier jouable de la liste. Chaîne vide si aucun.
 */
export function pickPlayableDeckId(
    preferredId: string | undefined | null,
    decks: DeckConfig[]
): string {
    if (decks.length === 0) return '';
    const preferred =
        preferredId && decks.find((d) => d.id === preferredId);
    if (preferred && validateDeck(preferred).ok) {
        return preferred.id;
    }
    const idx = preferredId
        ? decks.findIndex((d) => d.id === preferredId)
        : -1;
    if (idx >= 0) {
        for (let i = idx + 1; i < decks.length; i++) {
            const d = decks[i]!;
            if (validateDeck(d).ok) return d.id;
        }
        for (let i = idx - 1; i >= 0; i--) {
            const d = decks[i]!;
            if (validateDeck(d).ok) return d.id;
        }
    }
    const any = decks.find((d) => validateDeck(d).ok);
    return any?.id || '';
}
