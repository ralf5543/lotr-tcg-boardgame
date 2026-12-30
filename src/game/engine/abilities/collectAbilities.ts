import type { Ability, AbilityTargetRef, CardKeyword, CardState, CostSelector, GameState } from '../../types';
import { TRANSLATIONS } from '../../translations';
import { getKeywordValue } from '../keywords/keywordUtils';
import {
    forEachInPlayCard,
    resolveCostTarget,
} from './resolveCostTarget';
import { getCurrentSiteIndex } from '../../logic/sites';
import type { SupportedLanguage } from '../../../i18n/languages';
import { localizeGameTerms } from '../../../i18n/terms';
import { getKeywordInfo, getKeywordLabel } from '../../../i18n/keywords';

export function abilityMatchesPhase(ability: Ability, rawPhase: string): boolean {
    const currentPhase = (rawPhase || '').toUpperCase();
    const normalizedPhase = (rawPhase || '')
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .toUpperCase();

    return ability.phases.some((phase) => {
        const upper = phase.toUpperCase();
        return upper === currentPhase || upper === normalizedPhase;
    });
}

export function collectCardAbilities(
    card: CardState
): { source: CardState; ability: Ability }[] {
    const rows: { source: CardState; ability: Ability }[] = [];

    for (const ability of card.abilities || []) {
        rows.push({ source: card, ability });
    }

    for (const attachment of card.attachments || []) {
        if (!attachment) continue;
        for (const ability of attachment.abilities || []) {
            rows.push({ source: attachment, ability });
        }
    }

    return rows;
}

function exertTargetIsOtherCharacter(ability: Ability): boolean {
    const exert = ability.cost?.[0]?.exert?.[0];
    if (!exert) return false;
    return exert.target !== 'SELF' && exert.target !== 'BEARER';
}

/**
 * Nom propre (casse mixte, ex. « Gandalf ») — même critère que matchers.
 * Classe / culture UPPERCASE (« MAN », « GONDOR ») → pas un nom propre.
 */
function isProperNameCostToken(token: string): boolean {
    const trim = token.trim();
    const upper = trim.toUpperCase();
    return (
        trim !== upper &&
        !/^bearer$/i.test(trim) &&
        /[a-zà-ÿ]/i.test(trim)
    );
}

/**
 * Coût exert vers un nom propre uniquement (ex. « exert Gandalf »).
 * « Exert a Gandalf Man » = filtres de classe → false → bouton sur la situation.
 * Voir `.cursor/rules/support-area-ability-host.mdc`.
 */
function exertTargetIsProperName(ability: Ability): boolean {
    const exert = ability.cost?.[0]?.exert?.[0];
    if (!exert || typeof exert.target === 'string') return false;
    const groups = exert.target as string[][];
    if (groups.length === 0) return false;
    return groups.every(
        (group) =>
            group.length > 0 && group.every((token) => isProperNameCostToken(token))
    );
}

/** Coût « discard this » : le bouton reste sur la source, pas de projection. */
function abilityDiscardsSelf(ability: Ability): boolean {
    return (ability.cost?.[0]?.discardFromPlay || []).some(
        (req) => req.target === 'SELF'
    );
}

/** Projection support → personnage : uniquement nom propre (pas classe). */
function abilityMayProjectFromSupport(ability: Ability): boolean {
    if (!exertTargetIsOtherCharacter(ability)) return false;
    if (abilityDiscardsSelf(ability)) return false;
    return exertTargetIsProperName(ability);
}

/**
 * Site : pas de bouton sur le site — projection sur cible désignable
 * (exert, ou spot DESIGNATION → effet COST_TARGET, ex. Northern Pelennor).
 * Réponse optionnelle sans coût site (Starkhorn…) = toaster Activer, jamais
 * bulle sur le vainqueur. Cartes en jeu = bulle + toaster générique.
 */
function siteDesignateCostTarget(ability: Ability): string[][] | null {
    const exert = ability.cost?.[0]?.exert?.[0];
    if (exert && Array.isArray(exert.target)) return exert.target;
    const hasExert = Boolean(ability.cost?.[0]?.exert?.length);
    if (hasExert) return null;
    const spotDesignate = ability.cost?.[0]?.spot?.find(
        (s) => Array.isArray(s.target) && s.mode === 'DESIGNATION'
    );
    if (spotDesignate && Array.isArray(spotDesignate.target)) {
        return spotDesignate.target;
    }
    // Spot condition sans DESIGNATION (Shores…) : pas de projection —
    // toaster de phase (sitePhaseAbility), jamais bulle sur chaque Orque.
    return null;
}

function abilityMayProjectFromSite(ability: Ability): boolean {
    if (abilityDiscardsSelf(ability)) return false;
    // Réponses / triggers : jamais de projection (toaster ou inerte).
    if (ability.trigger) return false;
    const phases = (ability.phases || []).map((p) => p.toUpperCase());
    if (phases.length === 0) return false;
    if (phases.some((p) => p.startsWith('START_OF'))) return false;
    const target = siteDesignateCostTarget(ability);
    if (!target) return false;
    // Même garde-fou que l’exert « autre personnage ».
    return !target.every(
        (group) =>
            group.length === 1 &&
            (group[0] === 'SELF' || group[0] === 'BEARER')
    );
}

function isSiteCard(card: CardState): boolean {
    return card.kind === 'SITE' || card.type === 'SITE';
}

export function abilityProjectsOnto(
    G: GameState,
    source: CardState,
    ability: Ability,
    host: CardState
): boolean {
    const fromSite = isSiteCard(source);
    if (fromSite) {
        if (!abilityMayProjectFromSite(ability)) return false;
    } else if (!abilityMayProjectFromSupport(ability)) {
        return false;
    }
    if (
        source.type === 'COMPANION' ||
        source.type === 'ALLY' ||
        source.type === 'MINION'
    ) {
        return false;
    }
    const sourceId = source.instanceId || source.id;
    const hostId = host.instanceId || host.id;
    if (sourceId === hostId) return false;

    const designateTarget = siteDesignateCostTarget(ability);
    if (!designateTarget) return false;
    const exert = ability.cost[0]?.exert?.[0];
    const spotReq = ability.cost[0]?.spot?.find((s) =>
        Array.isArray(s.target)
    );
    const pool = resolveCostTarget(G, source, designateTarget);
    if (spotReq && (spotReq.count || 1) > 0 && pool.length < (spotReq.count || 1)) {
        return false;
    }
    return pool.some((card) => {
        if ((card.instanceId || card.id) !== hostId) return false;
        if (exert?.excludeKeywords?.length) {
            if (
                exert.excludeKeywords.some(
                    (kw) => getKeywordValue(card, kw, G) >= 0
                )
            ) {
                return false;
            }
        }
        return true;
    });
}

export function collectProjectedAbilities(
    G: GameState,
    host: CardState
): { source: CardState; ability: Ability }[] {
    const rows: { source: CardState; ability: Ability }[] = [];
    const consider = (card: CardState) => {
        if ((card.instanceId || card.id) === (host.instanceId || host.id)) {
            return;
        }
        for (const ability of card.abilities || []) {
            if (abilityProjectsOnto(G, card, ability, host)) {
                rows.push({ source: card, ability });
            }
        }
    };
    forEachInPlayCard(G, consider);
    // Site courant uniquement (texte de site = compagnie ici).
    const current = G.path?.[getCurrentSiteIndex(G)];
    if (current) consider(current as CardState);
    return rows;
}

/**
 * Capacités affichées sur cette carte :
 * - les siennes (sauf WHEN_PLAYED / YOU_PLAY / WHILE, et sauf celles qui se
 *   projettent — bouton alors sur le personnage) ;
 * - attachements ;
 * - projections (support → nom propre ; site → cible d’exert désignable).
 */
/**
 * Coût « à payer » (exert, défausse, jetons…) — hors spot informatif.
 * Voir `.cursor/rules/support-area-ability-host.mdc`.
 */
export function abilityHasPaymentCost(ability: Ability): boolean {
    for (const option of ability.cost || []) {
        if (!option) continue;
        if (option.exert && option.exert.length > 0) return true;
        if (option.discardFromPlay && option.discardFromPlay.length > 0) {
            return true;
        }
        if (option.discardFromHand) return true;
        if (option.removeCultureTokens) return true;
        if (option.removeThreats || option.addThreats) return true;
        if (option.addBurdens || option.removeBurdens) return true;
        if (option.addTwilight || option.removeTwilight) return true;
        if (
            option.spot?.some(
                (s) => Array.isArray(s.target) && s.mode === 'DESIGNATION'
            )
        ) {
            return true;
        }
    }
    return false;
}

/** Réponse optionnelle « you may » sans coût de paiement. */
export function abilityIsCostlessOptionalResponse(ability: Ability): boolean {
    if (!ability.optional) return false;
    if (!abilityMatchesPhase(ability, 'RESPONSE')) return false;
    if (abilityHasPaymentCost(ability)) return false;
    return true;
}

/**
 * Toaster Activer / Passer : uniquement les réponses optionnelles sans coût
 * d’un **site** (pas de bulle sur le site). Cartes en jeu → bulle + toaster
 * générique (« Jouez une réponse ou passez »).
 */
export function abilityUsesResponseToaster(
    ability: Ability,
    source: CardState
): boolean {
    if (!abilityIsCostlessOptionalResponse(ability)) return false;
    return isSiteCard(source);
}

export function collectVisibleAbilities(
    G: GameState | undefined,
    card: CardState
): { source: CardState; ability: Ability }[] {
    const own = collectCardAbilities(card).filter(({ ability, source }) => {
        if (
            ability.trigger?.type === 'WHEN_PLAYED' ||
            ability.trigger?.type === 'YOU_PLAY' ||
            ability.trigger?.type === 'WHILE' ||
            ability.trigger?.type === 'WHEN_ASSIGNED' ||
            ability.trigger?.type === 'END_OF_TURN' ||
            ability.trigger?.type === 'START_OF_FELLOWSHIP'
        ) {
            return false;
        }
        // Site : jamais de bouton sur le site (projection, toaster moves/phase/réponse).
        if (isSiteCard(source)) {
            return false;
        }
        // Nom propre depuis une situation support : bouton sur le personnage
        // projeté (Périls inconnus → Gandalf). Pas pour un compagnon/séide
        // qui a lui-même le texte (Faramir : affaiblir Gandalf → reste sur Faramir).
        if (
            abilityMayProjectFromSupport(ability) &&
            source.type !== 'COMPANION' &&
            source.type !== 'ALLY' &&
            source.type !== 'MINION'
        ) {
            return false;
        }
        return true;
    });
    if (!G) return own;
    return [...own, ...collectProjectedAbilities(G, card)];
}

export function cardOrAttachmentsHaveActionPhases(card: CardState): boolean {
    const hasOwn = Boolean(
        (card.actionPhases && card.actionPhases.length > 0) ||
            (card.abilities && card.abilities.length > 0)
    );
    if (hasOwn) return true;

    return Boolean(
        card.attachments?.some(
            (att) =>
                (att.actionPhases && att.actionPhases.length > 0) ||
                (att.abilities && att.abilities.length > 0)
        )
    );
}

/** Cultures reconnues pour le rendu en `<symbol>…</symbol>` (FormattedText). */
const CULTURE_TOKENS = new Set([
    'DUNLAND',
    'DWARVEN',
    'ELVEN',
    'GANDALF',
    'GOLLUM',
    'GONDOR',
    'ISENGARD',
    'MEN',
    'MORIA',
    'ORC',
    'RAIDER',
    'WRAITH',
    'ROHAN',
    'SAURON',
    'SHIRE',
    'URUK-HAI',
]);

const TYPE_TOKENS = new Set(Object.keys(TRANSLATIONS.type));
const RACE_TOKENS = new Set(Object.keys(TRANSLATIONS.race));

/**
 * Jetons à la fois culture et race (ORC, WRAITH, URUK-HAI…).
 * Mot nu dans le gametext = race ; `<symbol>` = culture.
 * Au formatage on départage via le contexte des autres jetons.
 */
const AMBIGUOUS_CULTURE_RACE = new Set(
    [...CULTURE_TOKENS].filter((token) => RACE_TOKENS.has(token))
);

function cultureSymbol(token: string): string {
    return `<symbol>${token.toLowerCase()}</symbol>`;
}

/** Nom propre (Gollum, Sméagol…) : casse mixte — pas culture / classe. */
function isProperNameFilterToken(token: string): boolean {
    const trim = token.trim();
    return (
        trim.length > 0 &&
        trim !== trim.toUpperCase() &&
        /[a-zà-ÿ]/i.test(trim)
    );
}

function translateCriterionToken(token: string): string {
    // « Gollum » nu = personnage nommé, pas le symbole culture Gollum.
    if (isProperNameFilterToken(token)) return token;

    const upper = token.toUpperCase();
    // Camps (filtres de cible) : jamais de jeton brut « free_people ».
    if (upper === 'FREE_PEOPLE') return 'des Peuples Libres';
    if (upper === 'SHADOW') return 'de l’Ombre';
    // Pas de franglais : CHARACTER n’est pas dans TRANSLATIONS.type.
    if (upper === 'CHARACTER') return 'personnage';
    // Filtre « hunter » (sans valeur) — distinct de HUNTER 1/2…
    if (upper === 'HUNTER') return 'chasseur';
    if (upper === 'LURKER') return 'rôdeur';
    if (upper.startsWith('SIGNET_')) {
        const name = upper.slice('SIGNET_'.length);
        const pretty = name.charAt(0) + name.slice(1).toLowerCase();
        return `sceau ${pretty}`;
    }
    // Culture non ambiguë → symbole. Ambigu (ORC…) → race en priorité
    // (le symbole culture n’est émis que via cultureSymbol dans formatFilterList).
    if (CULTURE_TOKENS.has(upper) && !AMBIGUOUS_CULTURE_RACE.has(upper)) {
        return cultureSymbol(upper);
    }
    const typeLabel = TRANSLATIONS.type[upper as keyof typeof TRANSLATIONS.type];
    if (typeLabel) return typeLabel;

    const raceLabel = TRANSLATIONS.race[upper as keyof typeof TRANSLATIONS.race];
    if (raceLabel) return raceLabel;

    const cultureLabel =
        TRANSLATIONS.culture[upper as keyof typeof TRANSLATIONS.culture];
    if (cultureLabel) return cultureSymbol(upper);

    const keywordInfo = getKeywordInfo(token) || getKeywordInfo(upper);
    if (keywordInfo) return keywordInfo.label.toLowerCase();

    if (token !== token.toUpperCase()) return token;
    return token.toLowerCase();
}

/**
 * Sépare culture / race / type. Pour ORC / WRAITH / URUK-HAI :
 * - déjà une culture claire (SAURON…) → race (« sauron Orc »)
 * - type ou race claire (minion, Man…) → culture (« orc minion »)
 * - seul → race (mot nu, pas symbole)
 */
function partitionFilterTokens(tokens: string[]): {
    cultures: string[];
    races: string[];
    types: string[];
    other: string[];
} {
    const properNames = tokens.filter((token) => isProperNameFilterToken(token));
    const classTokens = tokens.filter(
        (token) => !isProperNameFilterToken(token)
    );
    const upper = classTokens.map((token) => token.toUpperCase());
    const types = upper.filter((token) => TYPE_TOKENS.has(token));
    const unambiguousCultures = upper.filter(
        (token) => CULTURE_TOKENS.has(token) && !RACE_TOKENS.has(token)
    );
    const unambiguousRaces = upper.filter(
        (token) => RACE_TOKENS.has(token) && !CULTURE_TOKENS.has(token)
    );
    const ambiguous = upper.filter((token) =>
        AMBIGUOUS_CULTURE_RACE.has(token)
    );

    const cultures = [...unambiguousCultures];
    const races = [...unambiguousRaces];
    // Mot nu « Orc / Uruk-hai / Wraith » = race (Web : « séide orque »).
    // Culture uniquement via symbole / jeton non ambigu (SAURON…).
    for (const token of ambiguous) {
        races.push(token);
    }

    const classified = new Set([...cultures, ...races, ...types]);
    const other = [
        ...upper.filter((token) => !classified.has(token)),
        ...properNames,
    ];
    return { cultures, races, types, other };
}

function formatFilterList(tokens: string[]): string {
    // Race / classe d’abord, mot-clé ring en suffixe (« Homme associé à l’Anneau »).
    const trailing = new Set(['UNBOUND', 'RING-BOUND']);
    const suffix = tokens.filter((token) =>
        trailing.has(token.toUpperCase())
    );
    const rest = tokens.filter(
        (token) => !trailing.has(token.toUpperCase())
    );

    const { cultures, races, types, other } = partitionFilterTokens(rest);

    // Culture + race|type → « orque <symbol>sauron</symbol> » / « séide <symbol>orc</symbol> »
    // (symbole = adjectif de culture, après le nom).
    if (
        cultures.length === 1 &&
        other.length === 0 &&
        ((races.length === 1 && types.length === 0) ||
            (types.length === 1 && races.length === 0))
    ) {
        const headToken = races[0] || types[0];
        const head = translateCriterionToken(headToken).toLowerCase();
        const kw = suffix.map(translateCriterionToken).join(' ');
        const core = `${head} ${cultureSymbol(cultures[0])}`;
        return kw ? `${core} ${kw}` : core;
    }

    // Race + type (sans culture) → « séide orque » (Web), pas « orque séide ».
    if (
        cultures.length === 0 &&
        races.length === 1 &&
        types.length === 1 &&
        other.length === 0
    ) {
        const typeLabel = translateCriterionToken(types[0]).toLowerCase();
        const raceLabel = translateCriterionToken(races[0]).toLowerCase();
        const kw = suffix.map(translateCriterionToken).join(' ');
        const core = `${typeLabel} ${raceLabel}`;
        return kw ? `${core} ${kw}` : core;
    }

    // Garde l’ordre d’origine des jetons ; cultures ambiguës → symbole uniquement
    // si classées comme culture (ORC + MINION), sinon race (SAURON + ORC).
    return [...rest, ...suffix]
        .map((token) => {
            const upper = token.toUpperCase();
            if (cultures.includes(upper)) return cultureSymbol(upper);
            if (races.includes(upper) && AMBIGUOUS_CULTURE_RACE.has(upper)) {
                return (
                    TRANSLATIONS.race[
                        upper as keyof typeof TRANSLATIONS.race
                    ] ?? token
                );
            }
            return translateCriterionToken(token);
        })
        .join(' ');
}

function formatTargetPhrase(
    target: AbilityTargetRef | undefined,
    opts?: { stackFromHand?: boolean; asCultureCard?: boolean }
): string | null {
    if (
        !target ||
        target === 'SELF' ||
        target === 'BEARER' ||
        target === 'WINNER' ||
        target === 'COST_TARGET'
    ) {
        return null;
    }
    if (target === 'SKIRMISHING') return 'un personnage au combat';
    if (Array.isArray(target)) {
        if (
            target.length > 1 &&
            target.every((branch) => Array.isArray(branch))
        ) {
            return target
                .map((branch) => formatArticleForFilters(branch, opts))
                .join(' ou ');
        }
        return formatArticleForFilters(target.flat(), opts);
    }
    return null;
}

/** « une carte <symbol>gondor</symbol> » si culture seule ; sinon « un séide … ». */
function formatArticleForFilters(
    tokens: string[],
    opts?: { stackFromHand?: boolean; asCultureCard?: boolean }
): string {
    // Nom propre (Gandalf, Gollum…) : titre seul — pas « un Gandalf »
    // (unicité : une seule copie en jeu).
    if (
        tokens.length > 0 &&
        tokens.every((token) => isProperNameCostToken(token))
    ) {
        return formatFilterList(tokens);
    }
    const { cultures, races, types, other } = partitionFilterTokens(tokens);
    // Défausse / empile depuis la main : « a [wraith] card » = culture,
    // même si WRAITH est aussi une race (sinon « un spectre »).
    if (
        (opts?.stackFromHand || opts?.asCultureCard) &&
        races.length === 1 &&
        cultures.length === 0 &&
        types.length === 0 &&
        other.length === 0 &&
        AMBIGUOUS_CULTURE_RACE.has(races[0]!)
    ) {
        return `une carte ${cultureSymbol(races[0]!)}`;
    }
    if (
        cultures.length === 1 &&
        races.length === 0 &&
        types.length === 0 &&
        other.length === 0
    ) {
        return `une carte ${cultureSymbol(cultures[0]!)}`;
    }
    return `un ${formatFilterList(tokens)}`;
}

function translateKeyword(keyword: CardKeyword | string): string {
    return getKeywordLabel(String(keyword));
}

function formatEffectBit(
    effect: Ability['effects'][number],
    source: CardState
): string {
    if (effect.type === 'WOUND') {
        if (effect.target === 'SKIRMISHING') {
            if (effect.match) {
                const who = effect.match
                    .map((branch) => formatFilterList(branch))
                    .join(' ou ');
                return `blesser un ${who} au combat`;
            }
            return 'blesser un personnage au combat';
        }
        if (Array.isArray(effect.target)) {
            const who = formatTargetPhrase(effect.target);
            return who ? `blesser ${who}` : 'blesser';
        }
        return 'blesser';
    }
    if (effect.type === 'EXERT') {
        const who = formatTargetPhrase(effect.target);
        return who ? `affaiblir ${who}` : 'affaiblir';
    }
    if (effect.type === 'EXHAUST') {
        const who = formatTargetPhrase(effect.target);
        const except = effect.excludeRingBearer
            ? ' (sauf le Porteur de l’Anneau)'
            : '';
        return who
            ? `épuiser ${who}${except}`
            : `épuiser${except}`;
    }
    if (effect.type === 'ADD_TWILIGHT') {
        const base = `ajouter <symbol>twilight${effect.count}</symbol>`;
        if (effect.countIfSpot) {
            const min = effect.countIfSpot.min ?? 1;
            const who =
                formatTargetPhrase(effect.countIfSpot.target) || 'une carte';
            const bare = who
                .replace(/^un(?:e)?\s+/i, '')
                .replace(/^./, (ch) => ch.toLowerCase());
            const plural =
                min > 1 && !bare.endsWith('s') ? `${bare}s` : bare;
            return (
                `${base} (ou <symbol>twilight${effect.countIfSpot.count}</symbol>` +
                ` si vous pouvez désigner ${min} ${plural})`
            );
        }
        return base;
    }
    if (effect.type === 'DRAW') {
        return `piocher ${effect.count} carte${effect.count > 1 ? 's' : ''}`;
    }
    if (effect.type === 'CHOOSE_ONE') {
        return effect.options
            .map((option) => {
                const label = option.label.trim();
                if (!label) return '';
                return label.charAt(0).toLowerCase() + label.slice(1);
            })
            .filter(Boolean)
            .join(' ou ');
    }
    if (effect.type === 'DISCARD_TOP_OF_DECK') {
        if (effect.perSpot) {
            const who = formatFilterList(effect.perSpot.target.flat());
            const base =
                'défausser une carte du dessus de la pioche pour chaque ' +
                who;
            if (effect.addBurdenPerShadowDiscarded) {
                return (
                    base +
                    ' ; ajouter un fardeau pour chaque carte Ombre ainsi défaussée'
                );
            }
            return base;
        }
        const n = effect.count || 1;
        return `défausser les ${n} carte${n > 1 ? 's' : ''} du dessus de la pioche`;
    }
    if (effect.type === 'DISCARD_FROM_HAND') {
        const n = effect.count;
        const cards = `${n} carte${n > 1 ? 's' : ''}`;
        const whose =
            effect.whose === 'FREE_PEOPLES'
                ? ' des Peuples Libres'
                : effect.whose === 'SHADOW'
                  ? ' de l’Ombre'
                  : '';
        if (effect.atRandom) {
            return `défausser ${cards} au hasard de la main${whose}`;
        }
        return effect.upTo
            ? `défausser jusqu’à ${cards} de la main${whose}`
            : `défausser ${cards} de la main${whose}`;
    }
    if (effect.type === 'PUT_HAND_UNDER_DECK') {
        return effect.kind === 'SHADOW'
            ? 'placer les cartes Ombre de votre main sous votre pioche'
            : 'placer les cartes Peuples Libres de votre main sous votre pioche';
    }
    if (effect.type === 'REVEAL_HAND') {
        const parts: string[] = [];
        if (effect.countEqualToBurdens && effect.whose === 'OPPONENT') {
            parts.push(
                effect.random
                    ? 'révéler X cartes au hasard de la main adverse (X = fardeaux)'
                    : 'révéler X cartes de la main adverse (X = fardeaux)'
            );
        } else {
            parts.push(
                effect.whose === 'OPPONENT'
                    ? 'révéler la main adverse'
                    : 'révéler votre main'
            );
        }
        if (effect.aftermath?.putHandUnderDeck === 'SHADOW') {
            parts.push(
                'placer les cartes Ombre sous votre pioche'
            );
        } else if (effect.aftermath?.putHandUnderDeck === 'FREE_PEOPLE') {
            parts.push(
                'placer les cartes Peuples Libres sous votre pioche'
            );
        }
        if (effect.aftermath?.mayDiscardOne) {
            parts.push('vous pouvez défausser 1 carte révélée');
        }
        if (effect.aftermath?.discardSource) {
            parts.push('défausser cette carte');
        }
        return parts.join(' ; ');
    }
    if (effect.type === 'REMOVE_TWILIGHT') {
        return effect.countFromSpot
            ? 'retirer <symbol>twilightX</symbol>'
            : `retirer <symbol>twilight${effect.count || 0}</symbol>`;
    }
    if (effect.type === 'REMOVE_BURDENS') {
        if (effect.countFromSpot) return 'retirer X fardeaux';
        const n = effect.count || 0;
        return `retirer ${n} fardeau${n > 1 ? 'x' : ''}`;
    }
    if (effect.type === 'REMOVE_THREATS') {
        const n = effect.count || 0;
        return `retirer ${n} menace${n > 1 ? 's' : ''}`;
    }
    if (effect.type === 'ADD_THREATS') {
        const n = effect.count || 0;
        return `ajouter ${n} menace${n > 1 ? 's' : ''}`;
    }
    if (effect.type === 'CANCEL_SKIRMISH') {
        if (effect.involving === 'BEARER') {
            return 'annuler un combat impliquant le détenteur';
        }
        if (effect.involving === 'SELF') {
            return 'annuler un combat impliquant ce personnage';
        }
        const who = formatTargetPhrase(effect.involving);
        return who
            ? `annuler un combat impliquant ${who}`
            : 'annuler un combat';
    }
    if (effect.type === 'REPLACE_IN_SKIRMISH') {
        const who = formatTargetPhrase(effect.target) || 'un personnage';
        const resist = effect.lessResistanceThanSource
            ? ' de moindre résistance'
            : '';
        return `remplacer ${who}${resist} dans un combat`;
    }
    if (effect.type === 'SET_OVERWHELM_FACTOR') {
        const who = formatTargetPhrase(effect.target);
        const factor = effect.factor || 3;
        const base = who
            ? `empêcher ${who} d’être submergé`
            : 'empêcher d’être submergé';
        return factor === 3
            ? `${base} sauf si sa force est triplée`
            : `${base} (seuil ×${factor})`;
    }
    if (effect.type === 'HEAL') {
        if (effect.multiFromSpot) {
            return 'guérir X compagnons';
        }
        if (effect.countFromSpot) {
            const who = formatTargetPhrase(effect.target);
            return who ? `guérir ${who} X fois` : 'guérir X fois';
        }
        if (effect.target === 'SELF' || effect.target === 'BEARER') {
            const name =
                source.i18n?.fr?.title ||
                source.title ||
                source.i18n?.en?.title;
            return name ? `guérir ${name}` : 'guérir';
        }
        const who = formatTargetPhrase(effect.target);
        return who ? `guérir ${who}` : 'guérir';
    }
    if (effect.type === 'DISCARD') {
        const flat = Array.isArray(effect.target)
            ? effect.target.flat()
            : [];
        const n = effect.count || 1;
        const many = n > 1;
        // « condition » = situation en français (féminin).
        if (flat.includes('WEATHER')) {
            return many
                ? `défausser ${n} situations climat`
                : 'défausser une situation climat';
        }
        if (flat.includes('CONDITION') && flat.includes('FREE_PEOPLE')) {
            return many
                ? `défausser ${n} situations des Peuples Libres`
                : 'défausser une situation des Peuples Libres';
        }
        if (flat.includes('CONDITION') && flat.includes('SHADOW')) {
            return many
                ? `défausser ${n} situations de l’Ombre`
                : 'défausser une situation de l’Ombre';
        }
        if (flat.includes('CONDITION')) {
            return many
                ? `défausser ${n} situations`
                : 'défausser une situation';
        }
        const except = effect.excludeRingBearer
            ? ' (sauf le Porteur de l’Anneau)'
            : '';
        const who = formatTargetPhrase(effect.target);
        if (who) {
            return many
                ? `défausser ${n}× ${who}${except}`
                : `défausser ${who}${except}`;
        }
        return many
            ? `défausser ${n} cartes${except}`
            : `défausser${except}`;
    }
    if (effect.type === 'DISCARD_ALL') {
        if (effect.skirmishingWith) {
            const withWho = formatFilterList(effect.skirmishingWith.flat());
            const who =
                effect.target === 'SKIRMISHING'
                    ? 'chaque séide'
                    : `chaque ${formatFilterList(
                          Array.isArray(effect.target)
                              ? effect.target.flat()
                              : []
                      )}`;
            const dead = effect.thenDeadPileMatching
                ? ` et placer ce ${formatFilterList(effect.thenDeadPileMatching.flat())} dans votre pile de mort`
                : '';
            return `défausser ${who} au combat contre un ${withWho}${dead}`;
        }
        if (effect.target === 'SKIRMISHING') {
            return 'défausser chaque séide au combat';
        }
        if (Array.isArray(effect.target)) {
            return `défausser chaque ${formatFilterList(effect.target.flat())}`;
        }
        return 'défausser toutes les situations';
    }
    if (effect.type === 'PREVENT_WOUND') {
        return 'empêcher cette blessure';
    }
    if (effect.type === 'PREVENT_DISCARD') {
        return 'empêcher cette défausse';
    }
    if (effect.type === 'PREVENT_BURDEN') {
        return 'empêcher ce point-fardeau';
    }
    if (effect.type === 'CANCEL_ABILITY_EFFECT') {
        return 'annuler la capacité';
    }
    if (effect.type === 'GRANT_SITE_KEYWORD') {
        const kw = String(effect.keyword || '').toLowerCase();
        const terrain =
            kw === 'mountain'
                ? 'montagne'
                : kw === 'forest'
                  ? 'forêt'
                  : kw === 'battleground'
                    ? 'champ de bataille'
                    : kw === 'river'
                      ? 'rivière'
                      : kw === 'underground'
                        ? 'souterrain'
                        : kw === 'plains'
                          ? 'plaine'
                          : kw;
        if (typeof effect.siteNumber === 'number') {
            return `le site ${effect.siteNumber} est une ${terrain}`;
        }
        return `chaque site du chemin est une ${terrain}`;
    }
    if (effect.type === 'FORBID_WOUNDS') {
        const who = formatTargetPhrase(effect.target);
        return who
            ? `empêcher toutes les blessures à ${who}`
            : 'empêcher toutes les blessures';
    }
    if (effect.type === 'PLACE_CULTURE_TOKEN') {
        const cultureBit =
            effect.culture === 'FREE_PEOPLES'
                ? 'Peuples Libres'
                : `<symbol>${String(effect.culture).toLowerCase()}</symbol>`;
        if (effect.perSpot) {
            const who = formatFilterList(effect.perSpot.target.flat());
            const n = effect.count || 1;
            return `placer ${n} jeton${n > 1 ? 's' : ''} ${cultureBit} ici par ${who} spoté`;
        }
        const n = effect.count || 1;
        return `placer ${n} jeton${n > 1 ? 's' : ''} ${cultureBit} ici`;
    }
    if (effect.type === 'REINFORCE_CULTURE_TOKEN') {
        const n = effect.count || 1;
        const cultureBit =
            effect.culture === 'FREE_PEOPLES'
                ? 'Peuples Libres'
                : `<symbol>${String(effect.culture).toLowerCase()}</symbol>`;
        return `renforcer ${n} jeton${n > 1 ? 's' : ''} ${cultureBit}`;
    }
    if (effect.type === 'WEAR_RING') {
        return 'mettre l’Anneau Unique';
    }
    if (effect.type === 'MAKE_RING_BEARER') {
        return `devenir Porteur de l’Anneau (résistance ${effect.resistance})`;
    }
    if (effect.type === 'BECOME_MINION') {
        const fierce = (effect.keywords || []).includes('FIERCE')
            ? 'fierce '
            : '';
        const race = effect.race ? `${effect.race.toLowerCase()} ` : '';
        return `devenir un séide ${fierce}${race}(force ${effect.strength}, vitalité ${effect.vitality}) jusqu’au ralliement`;
    }
    if (effect.type === 'RETURN_ATTACHMENTS_TO_HAND') {
        return 'retourner les attachements Peuples Libres en main';
    }
    if (effect.type === 'SUPPRESS_POSSESSION_STRENGTH') {
        return 'annuler la force des possessions adverses';
    }
    if (effect.type === 'SUPPRESS_CHARACTER_PLAY_RESTRICTIONS') {
        return 'ignorer les restrictions d’affectation / archerie jusqu’au ralliement';
    }
    if (effect.type === 'CLEAR_CULTURE_TOKENS') {
        return 'retirer tous les jetons ici';
    }
    if (effect.type === 'ALLOW_SKIRMISH') {
        const who = source.i18n?.fr?.title || source.title || 'ce personnage';
        return `permettre à ${who} de combattre`;
    }
    if (effect.type === 'ADD_TEMP_SITE_NUMBER') {
        const who = formatTargetPhrase(effect.target);
        const sign = effect.value > 0 ? '+' : '';
        const bit = `numéro de site ${sign}${effect.value} jusqu’au ralliement`;
        return who ? `${bit} à ${who}` : bit;
    }
    if (effect.type === 'ADD_TEMP_STAT') {
        const statLabels: Record<string, string> = {
            STRENGTH: 'force',
            VITALITY: 'vitalité',
            RESISTANCE: 'résistance',
            TWILIGHT_COST: 'crépuscule',
        };
        const stat = statLabels[effect.stat] || effect.stat.toLowerCase();
        const who = formatTargetPhrase(effect.target);
        if (effect.perCultureTokensOnSelf) {
            const cultureBit =
                effect.perCultureTokensOnSelf.culture === 'FREE_PEOPLES'
                    ? 'Peuples Libres'
                    : `<symbol>${String(effect.perCultureTokensOnSelf.culture).toLowerCase()}</symbol>`;
            const lim = effect.perCultureTokensOnSelf.limit;
            const scale = `${stat} +${effect.value} par jeton ${cultureBit} ici${lim != null ? ` (limite +${lim})` : ''}`;
            return who ? `${scale} à ${who}` : scale;
        }
        if (effect.perSpot) {
            const spotted = formatFilterList(effect.perSpot.target.flat());
            const sign = effect.value > 0 ? '+' : '';
            const assignedBit = effect.perSpot.assignedToSkirmish
                ? ' affecté à un combat'
                : effect.perSpot.notAssignedToSkirmish
                  ? ' non affecté à un combat'
                  : '';
            const scale = `${stat} ${sign}${effect.value} par ${spotted}${assignedBit}`;
            return who ? `${scale} à ${who}` : scale;
        }
        if (effect.perWoundsOnCostTarget) {
            const sign = effect.value > 0 ? '+' : '';
            const scale = `${stat} ${sign}${effect.value} par blessure sur la cible désignée`;
            return who ? `${scale} à ${who}` : scale;
        }
        const bit = effect.valueFromSourceStat
            ? `ajouter sa ${stat}`
            : (() => {
                  const sign = effect.value > 0 ? '+' : '';
                  return `${stat} ${sign}${effect.value}`;
              })();
        return who ? `${bit} à ${who}` : bit;
    }
    if (effect.type === 'ADD_TEMP_KEYWORD') {
        const bit = translateKeyword(effect.keyword);
        const who = formatTargetPhrase(effect.target);
        return who ? `${bit} à ${who}` : bit;
    }
    if (effect.type === 'SUPPRESS_KEYWORD') {
        const bit = `perdre ${translateKeyword(effect.keyword)}`;
        const who = formatTargetPhrase(effect.target);
        return who ? `${bit} (${who})` : bit;
    }
    if (effect.type === 'PLAY_NEXT_SITE') {
        return 'jouer le prochain site de la Compagnie';
    }
    if (effect.type === 'REPLACE_SITE') {
        if (effect.from === 'SITES_DECK') {
            if (effect.scope === 'REGION') {
                if (effect.siteKeyword) {
                    const terrain = translateKeyword(
                        effect.siteKeyword
                    ).toLowerCase();
                    return `remplacer un site de la région actuelle par un site ${terrain} du deck d’aventure`;
                }
                return 'remplacer un site de la région actuelle par un site du deck d’aventure';
            }
            if (effect.scope === 'OPPONENT') {
                return 'remplacer un site adverse par un site du même numéro de votre deck d’aventure';
            }
            if (effect.scope === 'CURRENT') {
                if (effect.siteKeyword) {
                    const terrain = translateKeyword(
                        effect.siteKeyword
                    ).toLowerCase();
                    return `remplacer le site actuel par un site ${terrain} du deck d’aventure`;
                }
                return 'remplacer le site actuel par un site du deck d’aventure';
            }
        }
        return 'remplacer un site';
    }
    if (effect.type === 'EXCHANGE_SITE') {
        return 'échanger un de vos sites du chemin avec un site du deck d’aventure';
    }
    if (effect.type === 'TAKE_CONTROL_SITE') {
        return 'prendre le contrôle d’un site';
    }
    if (effect.type === 'FORCE_ASSIGN') {
        const who = formatTargetPhrase(effect.companion);
        const except = effect.excludeRingBearer
            ? ' (sauf le Porteur de l’Anneau)'
            : '';
        return who
            ? `assigner un séide à ${who}${except}`
            : `assigner un séide à un compagnon${except}`;
    }
    if (effect.type === 'RETURN_TO_HAND') {
        const who = formatTargetPhrase(effect.target);
        return who
            ? `renvoyer ${who} dans la main de son propriétaire`
            : 'renvoyer une carte dans la main de son propriétaire';
    }
    if (effect.type === 'PREVENT_MOVE_AGAIN') {
        return 'empêcher la compagnie d’avancer à nouveau ce tour';
    }
    if (effect.type === 'MODIFY_MOVE_LIMIT') {
        const n = effect.value || 0;
        const sign = n >= 0 ? `+${n}` : `${n}`;
        return `limite de déplacement ${sign}`;
    }
    if (effect.type === 'FORCE_CHOOSE_MOVE_AGAIN') {
        return 'obliger les Peuples Libres à se déplacer à nouveau';
    }
    if (effect.type === 'LIBERATE_SITE') {
        return 'libérer un site';
    }
    if (effect.type === 'STACK_ON_CONTROLLED_SITE') {
        const who = Array.isArray(effect.target)
            ? formatTargetPhrase(effect.target)
            : null;
        return who
            ? `empiler ${who} sur un site que vous contrôlez`
            : 'empiler ce séide sur un site que vous contrôlez';
    }
    if (effect.type === 'STACK_ON_SELF') {
        if (effect.target === 'WINNER') {
            return 'empiler le vainqueur ici';
        }
        const who = formatTargetPhrase(effect.target, {
            stackFromHand: effect.from === 'HAND',
        });
        if (effect.from === 'HAND') {
            return who
                ? `empiler ${who} depuis la main ici`
                : 'empiler une carte depuis la main ici';
        }
        return who ? `empiler ${who} ici` : 'empiler une carte ici';
    }
    if (effect.type === 'TAKE_FROM_STACK') {
        return 'prendre en main une carte empilée ici';
    }
    if (effect.type === 'PLAY_FROM_CARD_STACK') {
        const who = formatTargetPhrase(effect.target);
        return `jouer ${who} empilé ici (comme depuis la main)`;
    }
    if (effect.type === 'TAKE_FROM_DISCARD') {
        const who = formatTargetPhrase(effect.target, {
            asCultureCard: true,
        });
        return who
            ? `prendre ${who} de la défausse en main`
            : 'prendre une carte de la défausse en main';
    }
    if (effect.type === 'PLACE_FROM_DISCARD_ON_DECK') {
        const who = formatTargetPhrase(effect.target, {
            asCultureCard: true,
        });
        if (effect.position === 'SHUFFLE') {
            return who
                ? `remélanger ${who} de la défausse dans la pioche`
                : 'remélanger une carte de la défausse dans la pioche';
        }
        return who
            ? `placer ${who} de la défausse sur le dessus de la pioche`
            : 'placer une carte de la défausse sur le dessus de la pioche';
    }
    if (effect.type === 'PUT_FROM_HAND_UNDER_DECK') {
        const who = formatTargetPhrase(effect.target);
        return who
            ? `révéler ${who} de la main et le placer sous la pioche`
            : 'révéler une carte de la main et la placer sous la pioche';
    }
    if (effect.type === 'KILL') {
        const who =
            effect.target === 'SKIRMISHING'
                ? 'le personnage adverse en combat'
                : formatTargetPhrase(effect.target);
        return who ? `tuer ${who}` : 'tuer un personnage';
    }
    if (effect.type === 'REVEAL_OPPONENT_TOP') {
        return `révéler les ${effect.count} premières cartes de la pioche adverse`;
    }
    if (effect.type === 'REVEAL_OWN_TOP') {
        return `révéler les ${effect.count} premières cartes de votre pioche`;
    }
    if (effect.type === 'REVEAL_OWN_UNTIL') {
        return `révéler jusqu’à une carte Ombre, puis force +${effect.strengthPerCard} par carte révélée`;
    }
    if (effect.type === 'PLAY_FROM_HAND') {
        const who = formatTargetPhrase(effect.target);
        const dead = effect.ignoreDeadPile
            ? ' (même si une autre copie est dans votre pile de mort)'
            : '';
        const onSelf = effect.attachTo === 'SELF' ? ' sur lui' : '';
        return who
            ? `jouer ${who} depuis la main${onSelf}${dead}`
            : `jouer une carte depuis la main${onSelf}${dead}`;
    }
    if (effect.type === 'PLAY_FROM_DECK_OR_DISCARD') {
        const who = formatTargetPhrase(effect.target);
        const from =
            effect.from === 'DISCARD'
                ? 'la défausse'
                : effect.from === 'DECK'
                  ? 'la pioche'
                  : effect.from === 'DEAD_PILE'
                    ? 'la pile de mort'
                    : 'la pioche ou la défausse';
        const reduce = effect.twilightReduce || 0;
        const reduceBit =
            reduce > 0 ? ` (−${reduce} crépuscule)` : '';
        return who
            ? `jouer ${who} depuis ${from}${reduceBit}`
            : `jouer une carte depuis ${from}${reduceBit}`;
    }
    if (effect.type === 'SEARCH_DECK_TO_DISCARD') {
        const who = formatTargetPhrase(effect.target);
        return who
            ? `chercher ${who} dans la pioche et la placer en défausse`
            : 'chercher une carte dans la pioche et la placer en défausse';
    }
    if (effect.type === 'PLAY_FROM_STACK') {
        const who = Array.isArray(effect.target)
            ? formatTargetPhrase(effect.target)
            : null;
        const reduce = effect.twilightReduce || 0;
        const reduceBit =
            reduce > 0 ? ` (−${reduce} crépuscule)` : '';
        const grants = (effect.grantsTempKeywords || [])
            .map((g) => translateKeyword(g.keyword))
            .filter(Boolean);
        const stats = (effect.grantsTempStats || []).map((g) => {
            const label =
                g.stat === 'STRENGTH'
                    ? 'force'
                    : g.stat === 'VITALITY'
                      ? 'vitalité'
                      : g.stat;
            return `${label} ${g.value > 0 ? '+' : ''}${g.value}`;
        });
        const grantBits = [...grants, ...stats];
        const grantBit =
            grantBits.length > 0
                ? ` (${grantBits.join(' et ')} jusqu’au ralliement)`
                : '';
        if (who) {
            return `jouer ${who} empilé sur un site que vous contrôlez${reduceBit}${grantBit}`;
        }
        return reduce > 0
            ? `jouer ce séide depuis la pile (−${reduce} crépuscule)`
            : 'jouer ce séide depuis la pile';
    }
    return '';
}

/** Libellé FR d’un filtre cible (bulle / toaster de désignation). */
export function formatAbilityWhoLabel(
    tokens: string[],
    asDesignation: boolean
): string {
    if (tokens.includes('PIPEWEED')) {
        return asDesignation ? 'une herbe à pipe' : 'herbe à pipe';
    }
    const label = formatFilterList(tokens);
    // Nom propre (Gandalf, Gollum…) : le titre seul — pas « votre »
    // (le texte dit souvent « Exert Gandalf », pas « your Gandalf »).
    if (
        tokens.length === 1 &&
        isProperNameCostToken(tokens[0]!)
    ) {
        return label;
    }
    if (asDesignation) return `un ${label}`;
    return label;
}

function formatCostWho(
    target: CostSelector['target'] | undefined,
    source: CardState,
    asDesignation: boolean
): string {
    if (target === 'BEARER') return 'le détenteur';
    if (Array.isArray(target)) {
        // DNF : [[Gollum],[Sméagol]] = « Gollum ou Sméagol »
        if (
            target.length > 1 &&
            target.every((branch) => Array.isArray(branch))
        ) {
            return target
                .map((branch) =>
                    formatAbilityWhoLabel(branch.flat(), asDesignation)
                )
                .join(' ou ');
        }
        return formatAbilityWhoLabel(target.flat(), asDesignation);
    }
    return source.i18n?.fr?.title || source.title || 'cette carte';
}

/**
 * Libellé « Désigner … » pour une option dont le seul coût est un spot
 * (bulles scindées « Affaiblir X ou désigner Y »). Pas pour un spot
 * condition amont d’un autre coût.
 */
function formatSpotDesignationCostLabel(
    ability: Ability,
    source: CardState
): string {
    const option = ability.cost[0];
    const spot = option?.spot?.[0];
    if (!spot) return '';
    if (option?.exert?.length) return '';
    if (option?.discardFromPlay?.length) return '';
    if (option?.discardFromHand) return '';
    if (option?.discardEntireHand) return '';
    if (option?.removeCultureTokens) return '';
    if (option?.addTwilight) return '';
    if (option?.removeTwilight) return '';
    if (option?.addBurdens) return '';
    if (option?.removeBurdens) return '';
    if (option?.addThreats) return '';
    if (option?.removeThreats) return '';
    if (option?.addThreatsEqualTo) return '';
    if (option?.spotBurdens) return '';
    const tokens = Array.isArray(spot.target) ? spot.target.flat() : [];
    if (tokens.includes('PIPE')) return 'Désigner X pipes';
    const n = spot.count || 1;
    if (n > 1) {
        return `Désigner ${n} ${formatCostWho(spot.target, source, false)}`;
    }
    return `Désigner ${formatCostWho(spot.target, source, true)}`;
}

function formatCostLabel(ability: Ability, source: CardState): string {
    const option = ability.cost[0];
    const parts: string[] = [];
    const exert = option?.exert?.[0];
    if (exert) {
        const count = exert.count || 1;
        if (exert.distinctTargets && count > 1 && Array.isArray(exert.target)) {
            const who = formatFilterList(exert.target.flat());
            parts.push(`Affaiblir ${count} ${who}`);
        } else {
            const who = formatCostWho(
                exert.target,
                source,
                exert.mode === 'DESIGNATION'
            );
            const times = count > 1 ? ` ${count} fois` : '';
            const initAlt =
                typeof exert.countIfInitiative === 'number' &&
                exert.countIfInitiative > 0 &&
                exert.countIfInitiative !== count
                    ? ` (ou ${exert.countIfInitiative} si initiative)`
                    : '';
            parts.push(`Affaiblir ${who}${times}${initAlt}`);
        }
    }
    const spot = option?.spot?.[0];
    // « spot » n’est pas un coût à désigner (condition amont), sauf pipes
    // où le nombre spoté détermine l’effet (X pipes → retirer X…).
    // Exception bulles scindées : voir formatSpotDesignationCostLabel
    // + dual-cost-ability-label.mdc (appel depuis formatAbilityLabelParts).
    if (spot) {
        const tokens = Array.isArray(spot.target) ? spot.target.flat() : [];
        if (tokens.includes('PIPE')) {
            parts.push('Désigner X pipes');
        } else if (
            spot.mode === 'DESIGNATION' &&
            Array.isArray(spot.target)
        ) {
            const hasOtherCost = Boolean(
                option?.exert?.length ||
                    option?.discardFromPlay?.length ||
                    option?.discardFromHand ||
                    option?.discardEntireHand ||
                    option?.removeCultureTokens ||
                    option?.addTwilight ||
                    option?.removeTwilight ||
                    option?.addBurdens ||
                    option?.removeBurdens ||
                    option?.addThreats ||
                    option?.removeThreats
            );
            // Spot seule : « Désigner … ». Spot + autre coût : seulement si
            // l’autre coût est déjà listé (exert / défausse) ; sinon condition.
            if (
                !hasOtherCost ||
                option?.exert?.length ||
                option?.discardFromPlay?.length
            ) {
                parts.push(
                    `Désigner ${formatCostWho(spot.target, source, true)}`
                );
            }
        }
    }
    if (option?.addTwilight && option.addTwilight > 0) {
        parts.push(
            `ajouter <symbol>twilight${option.addTwilight}</symbol>`
        );
    }
    if (option?.addBurdens && option.addBurdens > 0) {
        const n = option.addBurdens;
        parts.push(
            `ajouter ${n} fardeau${n > 1 ? 'x' : ''}`
        );
    }
    if (option?.removeBurdens && option.removeBurdens > 0) {
        const n = option.removeBurdens;
        parts.push(`retirer ${n} fardeau${n > 1 ? 'x' : ''}`);
    }
    if (option?.removeThreats && option.removeThreats > 0) {
        const n = option.removeThreats;
        parts.push(`retirer ${n} menace${n > 1 ? 's' : ''}`);
    }
    if (option?.addThreats && option.addThreats > 0) {
        const n = option.addThreats;
        parts.push(`ajouter ${n} menace${n > 1 ? 's' : ''}`);
    }
    if (option?.addThreatsEqualTo === 'SKIRMISHING_MINIONS_VITALITY') {
        parts.push(
            'ajouter autant de menaces que la vitalité des séides au combat'
        );
    }
    if (option?.removeTwilight && option.removeTwilight > 0) {
        parts.push(
            `retirer <symbol>twilight${option.removeTwilight}</symbol>`
        );
    }
    if (typeof option?.spotBurdens === 'number' && option.spotBurdens > 0) {
        const n = option.spotBurdens;
        parts.unshift(`Spotter ${n} fardeau${n > 1 ? 'x' : ''}`);
    }
    // spotTwilight / spotHand / spotThreats / cannotSpotThreats : conditions, pas coûts affichés
    if (option?.discardFromPlay?.length) {
        const discardTarget = option.discardFromPlay[0]?.target;
        if (discardTarget === 'SELF' || discardTarget === 'BEARER') {
            // « this / it » → nom de la carte (évite l’ambiguïté sur un porteur).
            const name =
                source.i18n?.fr?.title || source.title || 'cette carte';
            parts.push(`Défausser ${name}`);
        } else {
            parts.push(
                `Défausser ${formatCostWho(discardTarget, source, true)}`
            );
        }
    }
    if (option?.discardFromHand && option.discardFromHand > 0) {
        const n = option.discardFromHand;
        const filters = option.discardFromHandFilters;
        const who =
            filters && filters.length > 0
                ? formatCostWho(filters, source, true)
                : `carte${n > 1 ? 's' : ''}`;
        parts.push(
            filters && filters.length > 0
                ? `Défausser ${who} de la main`
                : `Défausser ${n} carte${n > 1 ? 's' : ''} de la main`
        );
    }
    if (option?.discardEntireHand) {
        parts.push('Défausser votre main');
    }
    if (option?.removeCultureTokens) {
        const { culture, count } = option.removeCultureTokens;
        const n = count || 1;
        const cultureBit =
            culture === 'FREE_PEOPLES'
                ? 'Peuples Libres'
                : `<symbol>${String(culture).toLowerCase()}</symbol>`;
        parts.push(
            `Retirer ${n} jeton${n > 1 ? 's' : ''} ${cultureBit}`
        );
    }
    return parts.join(' et ');
}

function capitalizeLabel(text: string): string {
    if (!text) return text;
    if (text.startsWith('<')) return text;
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Retire le préfixe de phase (« **Combat :** », « Skirmish: », …). */
function stripPhasePrefixFromClause(clause: string): string {
    return clause
        .replace(/^\*\*[^*]+?\s*:?\*\*\s*:?\s*/i, '')
        .replace(
            /^(?:Combat|Skirmish|Manœuvre|Manoeuvre|Maneuver|Compagnie|Communauté|Fellowship|Archerie|Archery|Affectationt?|Assignment|Ralliement|Regroupement|Regroup|Réponse|Response|Ombre|Shadow)\s*:?\s*/i,
            ''
        )
        .trim();
}

/**
 * Découpe une clause papier FR en coût / effet (`… pour …`).
 * Sans « pour » : toute la clause = effet.
 */
export function splitStoredAbilityClause(clause: string): {
    cost: string;
    effect: string;
} {
    const body = stripPhasePrefixFromClause(clause)
        .replace(/\s+/g, ' ')
        .replace(/\.$/, '')
        .trim();
    if (!body) return { cost: '', effect: '' };

    const pour = body.match(/^(.+?)\s+pour\s+(.+)$/i);
    if (pour) {
        return {
            cost: capitalizeLabel(pour[1].trim()),
            effect: pour[2].trim(),
        };
    }
    return { cost: '', effect: capitalizeLabel(body) };
}

function formatAbilityLabelFromAst(
    ability: Ability,
    source: CardState
): { cost: string; effect: string } {
    let cost = capitalizeLabel(formatCostLabel(ability, source));
    const effects = ability.effects || [];
    // « Play X to Y » (Elendil, Faramir…) : jouer depuis la main = coût jaune,
    // le reste = effet après « : ».
    let effectBits = effects;
    if (
        !cost &&
        effects.length >= 2 &&
        effects[0]?.type === 'PLAY_FROM_HAND'
    ) {
        cost = capitalizeLabel(formatEffectBit(effects[0], source));
        effectBits = effects.slice(1);
    }
    // Révéler le dessus puis « si… » : la révélation s’affiche comme coût.
    let revealFollowEffect = '';
    if (
        !cost &&
        effectBits.length === 1 &&
        effectBits[0]?.type === 'REVEAL_OWN_TOP' &&
        (effectBits[0].ifCulture || effectBits[0].thenKeyword)
    ) {
        cost = capitalizeLabel(formatEffectBit(effectBits[0], source));
        const follow = effectBits[0].thenKeyword;
        const culture = effectBits[0].ifCulture
            ? String(effectBits[0].ifCulture).toLowerCase()
            : '';
        const keyword = follow?.keyword
            ? String(follow.keyword).toLowerCase()
            : '';
        effectBits = [];
        const followBits: string[] = [];
        if (culture) {
            followBits.push(
                `s'il s'agit d'une carte <symbol>${culture}</symbol>`
            );
        }
        if (keyword) {
            followBits.push(`devient ${keyword}`);
        }
        revealFollowEffect = followBits.join(', ');
    }
    let effectRaw =
        revealFollowEffect ||
        effectBits
            .map((effect) => formatEffectBit(effect, source))
            .filter(Boolean)
            .join(' et ');
    if (
        typeof ability.requiresAtSiteNumber === 'number' &&
        ability.requiresAtSiteNumber > 0
    ) {
        const siteBit = `si au site ${ability.requiresAtSiteNumber}`;
        effectRaw = effectRaw
            ? `${siteBit}, ${effectRaw}`
            : siteBit;
    }
    if (
        typeof ability.requiresAtSiteNumberAtMost === 'number' &&
        ability.requiresAtSiteNumberAtMost > 0
    ) {
        const siteBit = `aux sites 1 à ${ability.requiresAtSiteNumberAtMost}`;
        effectRaw = effectRaw
            ? `${siteBit}, ${effectRaw}`
            : siteBit;
    }
    if (
        typeof ability.requiresAtSiteNumberAtLeast === 'number' &&
        ability.requiresAtSiteNumberAtLeast > 0
    ) {
        const siteBit = `à partir du site ${ability.requiresAtSiteNumberAtLeast}`;
        effectRaw = effectRaw
            ? `${siteBit}, ${effectRaw}`
            : siteBit;
    }
    if (ability.requiresAtSiteKeyword) {
        const kw = String(ability.requiresAtSiteKeyword)
            .toLowerCase()
            .replace(/_/g, ' ');
        const siteBit = `sur un site ${kw}`;
        effectRaw = effectRaw
            ? `${siteBit}, ${effectRaw}`
            : siteBit;
    }
    const effect = cost ? effectRaw : capitalizeLabel(effectRaw);
    return { cost, effect };
}

export function formatAbilityLabelParts(
    ability: Ability,
    source: CardState,
    /** Carte sur laquelle la bulle est ouverte (porteur, site…). */
    host?: CardState,
    /** Langue d’interface (crépuscule → twilight…). */
    uiLang: SupportedLanguage = 'fr'
): { cost: string; effect: string } {
    const finish = (costLabel: string, effectLabel: string) => ({
        // Repli termes (pas une grammaire complète) tant que l’AST n’est pas 5×.
        cost: localizeGameTerms(costLabel, uiLang),
        effect: localizeGameTerms(effectLabel, uiLang),
    });

    // Préférer la clause FR papier (`textFr`) ; sinon génération depuis le modèle.
    // Voir `.cursor/rules/dual-cost-ability-label.mdc` : si le papier joint
    // plusieurs coûts (« Affaiblissez X ou désignez Y »), chaque bulle AST
    // n’en a qu’un → coût depuis le modèle, effet papier conservé.
    const fromAst = formatAbilityLabelFromAst(ability, source);
    let cost = fromAst.cost;
    let effect = fromAst.effect;
    const stored = ability.textFr?.trim();
    if (stored) {
        const fromText = splitStoredAbilityClause(stored);
        const hasPour = /\spour\s/i.test(stripPhasePrefixFromClause(stored));
        // Clause sans « pour » alors que le modèle a un coût → garder l’AST
        // (évite d’avaler le coût dans la ligne d’effet).
        if (fromText.effect && (hasPour || !fromAst.cost)) {
            // Coûts alternatifs collés dans le papier (« X ou Y pour … »)
            // alors que chaque ability n’en a qu’un → séparer via l’AST.
            if (/(?:\s|\()ou\s/i.test(fromText.cost)) {
                const spotCost = capitalizeLabel(
                    formatSpotDesignationCostLabel(ability, source)
                );
                cost = fromAst.cost || spotCost;
                effect = fromText.effect;
            } else {
                cost = fromText.cost;
                effect = fromText.effect;
            }
        }
    }

    // Révéler puis condition : 1re phrase = coût, le reste = effet (Rúmil…).
    const revealOwn = (ability.effects || []).find(
        (item) => item.type === 'REVEAL_OWN_TOP'
    );
    if (
        revealOwn &&
        (revealOwn.ifCulture || revealOwn.thenKeyword) &&
        stored
    ) {
        const body = stripPhasePrefixFromClause(stored)
            .replace(/\s+/g, ' ')
            .trim();
        const split = body.match(/^(.+?[.!?])\s+(.+)$/);
        if (split) {
            cost = capitalizeLabel(split[1].replace(/[.!?]$/, '').trim());
            effect = split[2].replace(/\.$/, '').trim();
        }
    }

    // Capacité d’une carte attachée, listée sur le porteur / site → préfixer
    // le nom de l’attachement (Heavy Axe sur Glóin, etc.).
    // Pas pour une projection support→personnage (Périls inconnus).
    // Voir `.cursor/rules/attachment-ability-label.mdc`.
    if (host && abilityComesFromAttachment(ability, source, host)) {
        const name = source.i18n?.fr?.title || source.title;
        if (name) {
            return finish(cost ? `${name} — ${cost}` : name, effect);
        }
    }

    // Projection site → hôte : coût = cette carte (pas « un personnage » à choisir).
    if (
        host &&
        isSiteCard(source) &&
        abilityMayProjectFromSite(ability) &&
        (host.instanceId || host.id) !== (source.instanceId || source.id)
    ) {
        const exert = ability.cost?.[0]?.exert?.[0];
        if (exert && Array.isArray(exert.target)) {
            // Garder les autres coûts de la même option (Dol Guldur : menace).
            const option = ability.cost?.[0];
            const extra: string[] = [];
            if (option?.removeThreats && option.removeThreats > 0) {
                const n = option.removeThreats;
                extra.push(`retirer ${n} menace${n > 1 ? 's' : ''}`);
            }
            if (option?.addThreats && option.addThreats > 0) {
                const n = option.addThreats;
                extra.push(`ajouter ${n} menace${n > 1 ? 's' : ''}`);
            }
            if (option?.addBurdens && option.addBurdens > 0) {
                const n = option.addBurdens;
                extra.push(`ajouter ${n} fardeau${n > 1 ? 'x' : ''}`);
            }
            if (option?.addTwilight && option.addTwilight > 0) {
                extra.push(
                    `ajouter <symbol>twilight${option.addTwilight}</symbol>`
                );
            }
            if (option?.removeTwilight && option.removeTwilight > 0) {
                extra.push(
                    `retirer <symbol>twilight${option.removeTwilight}</symbol>`
                );
            }
            cost = ['Affaiblir ce personnage', ...extra].join(' et ');
            if (!effect) effect = fromAst.effect;
        } else if (
            ability.cost?.[0]?.spot?.some((s) => s.mode === 'DESIGNATION')
        ) {
            cost = 'Désigner ce personnage';
            if (!effect) effect = fromAst.effect;
        } else if (siteDesignateCostTarget(ability)) {
            // Spot condition (Shores) : le coût reste celui de l’AST (« Spotter… »).
            if (!effect) effect = fromAst.effect;
        }
    }

    return finish(cost, effect);
}

/** True si `source` est une carte attachée au `host` (ou marquée ATTACHMENT). */
export function abilityComesFromAttachment(
    ability: Ability,
    source: CardState,
    host: CardState
): boolean {
    const hostId = host.instanceId || host.id;
    const sourceId = source.instanceId || source.id;
    if (!hostId || !sourceId || hostId === sourceId) return false;
    if (ability.source === 'ATTACHMENT') return true;
    return (host.attachments || []).some(
        (att) => (att.instanceId || att.id) === sourceId
    );
}
