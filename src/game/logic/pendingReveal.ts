import type { CardState, GameState } from '../types';
import { setStatus } from '../../i18n/status';
import { addThreats } from './threats';
import {
    placeCultureTokens,
    tokenCountOnCard,
} from './cultureTokens';
import { shufflePlayerDeck } from './playFromOutOfPlay';
import { findTargetCard } from '../../utils/cardUtils';
import { discardCardFromPlay } from '../../utils/discardCardFromPlay';
import { discardCardsFromHand } from '../engine/abilities/payAbilityCost';

function putHandUnderDeck(
    G: GameState,
    ownerId: string,
    kind: 'SHADOW' | 'FREE_PEOPLE'
): CardState[] {
    const player = G.players[ownerId];
    if (!player) return [];
    if (!player.deck) player.deck = [];
    if (!player.hand) player.hand = [];
    const moved: CardState[] = [];
    player.hand = player.hand.filter((card) => {
        if (!card || card.kind !== kind) return true;
        moved.push(card);
        return false;
    });
    if (moved.length > 0) {
        player.deck.push(...moved);
    }
    return moved;
}

/** Sièges qui doivent valider une révélation. */
export function revealConfirmSeatIds(G: GameState): string[] {
    return Object.keys(G.players || {}).map(String);
}

export function hasConfirmedPendingReveal(
    G: GameState,
    playerID: string
): boolean {
    const pending = G.pendingReveal;
    if (!pending) return false;
    return (pending.confirmedBy || []).map(String).includes(String(playerID));
}

export function revealNeedsPlayerConfirm(
    G: GameState,
    playerID: string
): boolean {
    return (
        Boolean(G.pendingReveal) &&
        Boolean(G.players[String(playerID)]) &&
        !hasConfirmedPendingReveal(G, playerID)
    );
}

function allSeatsConfirmed(G: GameState): boolean {
    const pending = G.pendingReveal;
    if (!pending) return false;
    const confirmed = new Set((pending.confirmedBy || []).map(String));
    return revealConfirmSeatIds(G).every((id) => confirmed.has(id));
}

function resolvePendingReveal(G: GameState): boolean {
    const pending = G.pendingReveal;
    if (!pending) return false;

    const viewerId = pending.viewerId || pending.playerId;
    const zone = pending.zone || 'DECK_TOP';
    const subjectId = pending.subjectPlayerId || pending.opponentId;
    const discardCardId = pending.chosenDiscardId;

    if (zone === 'HAND') {
        const aftermath = pending.aftermath;
        if (discardCardId) {
            if (!aftermath?.mayDiscardOne) {
                G.pendingReveal = undefined;
                return false;
            }
            if (!pending.cardIds.includes(discardCardId)) {
                G.pendingReveal = undefined;
                return false;
            }
            if (!discardCardsFromHand(G, subjectId, [discardCardId])) {
                G.pendingReveal = undefined;
                return false;
            }
            const discarded = findTargetCard(G, discardCardId) as CardState | null;
            const inDiscard = (G.players[subjectId]?.discard || []).find(
                (c) => c.instanceId === discardCardId || c.id === discardCardId
            );
            const name =
                inDiscard?.i18n?.fr?.title ||
                inDiscard?.title ||
                discarded?.i18n?.fr?.title ||
                discarded?.title ||
                discardCardId;
            setStatus(G, 'REVEALED_CARD_DISCARDED', { card: name });
            G.pendingReveal = undefined;
            return true;
        }
        let moved: CardState[] = [];
        if (aftermath?.putHandUnderDeck) {
            moved = putHandUnderDeck(
                G,
                subjectId,
                aftermath.putHandUnderDeck
            );
        }
        if (aftermath?.discardSource) {
            const source = findTargetCard(G, pending.sourceInstanceId);
            if (source && source.type) {
                discardCardFromPlay(G, source as CardState);
            }
        }
        if (aftermath?.mayDiscardOne) {
            setStatus(G, 'REVEAL_VALIDATED_NO_DISCARD');
        } else if (moved.length > 0) {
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
            setStatus(G, 'REVEALED_NO_SHADOW_UNDER');
        }
        G.pendingReveal = undefined;
        return true;
    }

    const opp = G.players[subjectId];
    if (!opp?.deck) {
        G.pendingReveal = undefined;
        return false;
    }

    const revealed = pending.cardIds
        .map((id) =>
            (opp.deck || []).find((c) => c.instanceId === id || c.id === id)
        )
        .filter(Boolean);

    if (pending.keepOnTop) {
        const follow = pending.thenIfCulture;
        if (follow) {
            const hit = revealed.some(
                (card) => card && card.culture === follow.culture
            );
            if (hit) {
                const source = findTargetCard(
                    G,
                    pending.sourceInstanceId
                ) as CardState | null;
                if (source) {
                    if (!source.tempKeywords) source.tempKeywords = [];
                    source.tempKeywords.push({
                        keyword: follow.keyword,
                        expiresAtPhase: follow.expiresAtPhase,
                    });
                }
            }
        }
        setStatus(G, 'REVEAL_OWN_VALIDATED');
        G.pendingReveal = undefined;
        return true;
    }

    let shadowCount = 0;
    let fpCount = 0;
    for (const card of revealed) {
        if (!card) continue;
        if (card.kind === 'SHADOW') shadowCount += 1;
        else if (card.kind === 'FREE_PEOPLE') fpCount += 1;
    }

    if (pending.perShadowCard?.type === 'ADD_THREATS' && shadowCount > 0) {
        addThreats(G, shadowCount * (pending.perShadowCard.count || 1));
    }

    if (
        pending.perFreePeoplesCard?.type === 'PLACE_CULTURE_TOKEN' &&
        fpCount > 0
    ) {
        const culture = pending.perFreePeoplesCard.culture;
        const conditions = (
            G.players[viewerId]?.supportArea || []
        ).filter(
            (c) =>
                c &&
                c.type === 'CONDITION' &&
                tokenCountOnCard(c, culture) > 0
        );
        const pickId = pending.conditionId;
        const host =
            (pickId &&
                conditions.find(
                    (c) => c.instanceId === pickId || c.id === pickId
                )) ||
            conditions[0];
        if (host) {
            placeCultureTokens(host, culture, fpCount);
        }
    }

    shufflePlayerDeck(G, subjectId);
    setStatus(G, 'REVEAL_VALIDATED_SHUFFLE', {
        shadow: shadowCount,
        fp: fpCount,
    });
    G.pendingReveal = undefined;
    return true;
}

/**
 * Un joueur valide la révélation. L’overlay et les effets différés
 * n’attendent que les deux confirmations.
 * `discardCardId` : défausse optionnelle (Alive and Unspoiled…) —
 * seul le spectateur d’origine, appliquée après les deux validations.
 */
export function confirmPendingReveal(
    G: GameState,
    playerID: string,
    discardCardId?: string
): boolean {
    const pending = G.pendingReveal;
    if (!pending) return false;
    const pid = String(playerID);
    if (!G.players[pid]) return false;
    if (hasConfirmedPendingReveal(G, pid)) return false;

    const viewerId = String(pending.viewerId || pending.playerId);
    if (discardCardId) {
        if (pid !== viewerId) return false;
        if (!pending.aftermath?.mayDiscardOne) return false;
        if (!pending.cardIds.includes(discardCardId)) return false;
        pending.chosenDiscardId = discardCardId;
    }

    pending.confirmedBy = [...(pending.confirmedBy || []), pid];

    if (!allSeatsConfirmed(G)) {
        setStatus(G, 'REVEAL_WAIT_OTHER');
        return true;
    }

    return resolvePendingReveal(G);
}
