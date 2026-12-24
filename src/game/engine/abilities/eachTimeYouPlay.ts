import type { Ability, CardState, GameState } from '../../types';
import { setStatus } from '../../../i18n/status';
import { applyAbilityEffect } from './applyAbilityEffect';
import { canPayAbilityCost, payAbilityCost } from './payAbilityCost';
import { forEachInPlayCard } from './resolveCostTarget';
import { cardMatchesTarget } from '../validations/matchers';
import { resolveWhenPlayed } from './whenPlayed';
import { enforceWhileSelfDiscards } from './enforceWhileDiscard';
import { pauseActionYieldForResponses } from '../responseWindow';
import { findBearer } from './resolveCostTarget';
import { getCurrentSite } from '../../logic/sites';
import { abilityNeedsEffectDesignation } from './designation';
import { abilityOwnerPlayerId } from './payAbilityCost';
import { skirmishMatchesInvolving } from './cancelSkirmish';

function youPlaySkirmishOk(
    G: GameState,
    source: CardState,
    trigger: Extract<NonNullable<Ability['trigger']>, { type: 'YOU_PLAY' }>,
    phase?: string
): boolean {
    const involving = trigger.duringSkirmishInvolving;
    if (!involving) return true;
    const phaseKey = (phase || '').toLowerCase();
    if (phaseKey && phaseKey !== 'skirmish' && phaseKey !== 'startofskirmish') {
        return false;
    }
    const skirmishId = G.activeSkirmishId;
    const skirmish = (G.skirmishes || []).find((s) => s.id === skirmishId);
    if (!skirmish) return false;
    return skirmishMatchesInvolving(G, skirmish, source, involving);
}

export function isYouPlayAbility(ability: Ability): boolean {
    return ability.trigger?.type === 'YOU_PLAY';
}

function queueOrOfferYouPlayPending(
    G: GameState,
    source: CardState,
    ability: Ability,
    playerId: string,
    phase?: string
): void {
    const sourceInstanceId = source.instanceId || source.id;
    if (!sourceInstanceId) return;
    const entry = {
        playerId,
        sourceInstanceId,
        abilityId: ability.id,
        phase,
    };
    if (G.pendingWhenPlayed) {
        if (!G.pendingYouPlayQueue) G.pendingYouPlayQueue = [];
        G.pendingYouPlayQueue.push(entry);
        return;
    }
    G.pendingWhenPlayed = entry;
    setStatus(G, 'DESIGNATE_TRIGGERED_TARGET');
    pauseActionYieldForResponses(G, playerId);
}

/**
 * Each time you play a [classe] : cartes déjà en jeu du même camp, pas la carte
 * qu’on vient de jouer (sinon une condition « weather » se déclencherait sur elle-même).
 */
export function resolveEachTimeYouPlay(
    G: GameState,
    playedCard: CardState,
    options?: { playerId?: string; phase?: string }
): void {
    const playedId = playedCard.instanceId || playedCard.id;
    const playedKind = playedCard.kind;
    const ownerId =
        options?.playerId ||
        abilityOwnerPlayerId(G, playedCard) ||
        (playedCard.kind === 'SHADOW'
            ? G.fpPlayerId === '0'
                ? '1'
                : '0'
            : G.fpPlayerId || '0');

    forEachInPlayCard(G, (source) => {
        if ((source.instanceId || source.id) === playedId) return;

        for (const ability of source.abilities || []) {
            if (!isYouPlayAbility(ability) || ability.optional) continue;
            const trigger = ability.trigger;
            if (!trigger || trigger.type !== 'YOU_PLAY') continue;
            if (!trigger.anyCamp && source.kind !== playedKind) continue;
            if (!cardMatchesTarget(playedCard, trigger.played)) continue;
            if (!youPlaySkirmishOk(G, source, trigger, options?.phase)) {
                continue;
            }
            if (!canPayAbilityCost(G, source, ability.cost)) continue;

            const actingId =
                trigger.anyCamp
                    ? abilityOwnerPlayerId(G, source) || ownerId
                    : ownerId;

            // Throne… : désigner le séide à rendre fierce.
            if (abilityNeedsEffectDesignation(G, source, ability)) {
                enqueueOrOfferYouPlayPending(
                    G,
                    source,
                    ability,
                    actingId,
                    options?.phase
                );
                continue;
            }

            if (!payAbilityCost(G, source, ability.cost)) continue;
            applyAbilityEffect(G, source, ability);
        }
    });
}

/**
 * Réponse optionnelle « Each time / If you play… » sur une carte déjà en jeu
 * (Simple Living…) → toaster Activer / Passer via pendingWhenPlayed.
 */
export function maybeOfferInPlayYouPlayResponse(
    G: GameState,
    playedCard: CardState,
    options?: { playerId?: string; phase?: string }
): void {
    if (G.pendingWhenPlayed) return;
    const playedId = playedCard.instanceId || playedCard.id;
    const ownerId =
        options?.playerId ||
        (playedCard.kind === 'SHADOW'
            ? G.fpPlayerId === '0'
                ? '1'
                : '0'
            : G.fpPlayerId || '0');

    forEachInPlayCard(G, (source) => {
        if (G.pendingWhenPlayed) return;
        if ((source.instanceId || source.id) === playedId) return;

        for (const ability of source.abilities || []) {
            if (!isYouPlayAbility(ability) || !ability.optional) continue;
            const trigger = ability.trigger;
            if (!trigger || trigger.type !== 'YOU_PLAY') continue;
            if (!trigger.anyCamp && source.kind !== playedCard.kind) continue;
            if (!cardMatchesTarget(playedCard, trigger.played)) continue;
            if (!youPlaySkirmishOk(G, source, trigger, options?.phase)) {
                continue;
            }
            if (trigger.onCompanion) {
                const bearer = findBearer(G, playedCard);
                if (!bearer || bearer.type !== 'COMPANION') continue;
            }
            if (!canPayAbilityCost(G, source, ability.cost)) continue;

            const sourceId = source.instanceId || source.id;
            if (!sourceId) continue;
            const actingId =
                trigger.anyCamp
                    ? abilityOwnerPlayerId(G, source) || ownerId
                    : ownerId;
            G.pendingWhenPlayed = {
                playerId: actingId,
                sourceInstanceId: sourceId,
                abilityId: ability.id,
                phase: options?.phase,
            };
            setStatus(G, 'OPTIONAL_EFFECT_AVAILABLE');
            pauseActionYieldForResponses(G, actingId);
            return;
        }
    });
}

/**
 * Trollshaw Forest : réponse optionnelle du site courant quand le FP joue
 * un artefact / possession **sur un compagnon** → toaster « vous pouvez
 * piocher » (pendingWhenPlayed marqué fromSite).
 */
export function maybeOfferSiteYouPlayResponse(
    G: GameState,
    playedCard: CardState,
    options?: { playerId?: string; phase?: string }
): void {
    if (G.pendingWhenPlayed) return;
    const fpId = G.fpPlayerId || '0';
    const playerId = options?.playerId || fpId;
    if (playerId !== fpId) return;

    const site = getCurrentSite(G);
    if (!site?.abilities?.length) return;

    for (const ability of site.abilities) {
        if (!isYouPlayAbility(ability) || !ability.optional) continue;
        if (ability.responsePlayer && ability.responsePlayer !== 'FREE_PEOPLE') {
            continue;
        }
        const trigger = ability.trigger;
        if (!trigger || trigger.type !== 'YOU_PLAY') continue;
        if (!cardMatchesTarget(playedCard, trigger.played)) continue;

        if (trigger.onCompanion) {
            const bearer = findBearer(G, playedCard);
            if (!bearer || bearer.type !== 'COMPANION') continue;
        }
        if (!canPayAbilityCost(G, site as unknown as CardState, ability.cost)) {
            continue;
        }
        // Pioche vide / limite de 4 en phase de compagnie → pas de fenêtre.
        const drawCount = (ability.effects || []).reduce(
            (sum, e) => sum + (e.type === 'DRAW' ? e.count || 0 : 0),
            0
        );
        if (drawCount > 0) {
            if ((G.players[fpId]?.deck?.length || 0) <= 0) continue;
            const phase = (options?.phase || '').toLowerCase();
            if (
                phase === 'fellowship' &&
                (G.fellowshipCardsDrawn || 0) >= 4
            ) {
                continue;
            }
        }

        const siteKey = (site as { instanceId?: string }).instanceId || site.id;
        if (!siteKey) return;
        G.pendingWhenPlayed = {
            playerId: fpId,
            sourceInstanceId: siteKey,
            abilityId: ability.id,
            phase: options?.phase,
            fromSite: true,
        };
        setStatus(G, 'OPTIONAL_SITE_EFFECT');
        pauseActionYieldForResponses(G, fpId);
        return;
    }
}

export function afterCardPlayed(
    G: GameState,
    card: CardState,
    options?: { playerId?: string; phase?: string; skipWhenPlayed?: boolean }
): void {
    const playedId = card.instanceId || card.id;
    if (playedId) G.lastPlayedCardId = playedId;
    const phase = (options?.phase || '').toLowerCase();
    if (
        (phase === 'shadow' || phase === 'startofshadow') &&
        card.type === 'MINION' &&
        cardMatchesTarget(card, [['HUNTER', 'MINION']])
    ) {
        G.hunterMinionPlayedThisShadowPhase = true;
    }
    if (!options?.skipWhenPlayed) {
        resolveWhenPlayed(G, card, options);
    }
    resolveEachTimeYouPlay(G, card, options);
    maybeOfferInPlayYouPlayResponse(G, card, options);
    maybeOfferSiteYouPlayResponse(G, card, options);
    enforceWhileSelfDiscards(G);
}
