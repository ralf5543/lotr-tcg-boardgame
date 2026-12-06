import { applyHeal } from '../../utils/applyHeal';
import { isResponseWindowOpen } from '../engine/responseWindow';
import type { CardState, GameState } from '../types';
import { areHealsForbidden, placeCardIntoDiscardPile } from './sites';

/** Titre normalisé pour l’unicité / défausse→soin (sous-titre ignoré). */
export function cardTitleKey(card?: CardState | null): string {
    if (!card) return '';
    return (
        card.title ||
        card.i18n?.fr?.title ||
        card.i18n?.en?.title ||
        ''
    )
        .trim()
        .toLowerCase();
}

function isUniqueCharacter(card: CardState): boolean {
    return (
        Boolean(card.isUnique) &&
        (card.type === 'COMPANION' || card.type === 'ALLY')
    );
}

/**
 * Cible en jeu : compagnon / allié unique blessé du même titre
 * (sous-titre peut différer).
 */
export function findDiscardToHealTarget(
    G: GameState,
    playerId: string,
    handCard: CardState
): CardState | null {
    if (!isUniqueCharacter(handCard)) return null;
    const title = cardTitleKey(handCard);
    if (!title) return null;

    const player = G.players[playerId];
    if (!player) return null;

    const pool: CardState[] = [];
    for (const c of player.fellowshipArea || []) {
        if (c) pool.push(c);
    }
    for (const c of player.supportArea || []) {
        if (c?.type === 'ALLY') pool.push(c);
    }

    return (
        pool.find(
            (c) =>
                isUniqueCharacter(c) &&
                cardTitleKey(c) === title &&
                !c.isDead &&
                (c.wounds || 0) > 0
        ) || null
    );
}

/**
 * Action de compagnie CR : défausser une carte unique de la main
 * (même titre) pour soigner le personnage unique blessé en jeu.
 */
export function canDiscardToHeal(
    G: GameState,
    playerId: string | undefined,
    handCard: CardState,
    phase?: string
): boolean {
    if (!playerId || !handCard) return false;
    if ((phase || '').toUpperCase() !== 'FELLOWSHIP') return false;
    if (playerId !== (G.fpPlayerId || '0')) return false;
    if (isResponseWindowOpen(G)) return false;
    if (areHealsForbidden(G)) return false;
    return Boolean(findDiscardToHealTarget(G, playerId, handCard));
}

/**
 * Retire la carte de la main, la défausse, soigne 1 blessure.
 * @returns la cible soignée, ou null si impossible.
 */
export function applyDiscardToHealFromHand(
    G: GameState,
    playerId: string,
    cardIndex: number
): { discarded: CardState; healed: CardState } | null {
    const player = G.players[playerId];
    if (!player?.hand?.[cardIndex]) return null;
    const handCard = player.hand[cardIndex]!;
    const target = findDiscardToHealTarget(G, playerId, handCard);
    if (!target) return null;

    const [discarded] = player.hand.splice(cardIndex, 1);
    if (!discarded) return null;

    placeCardIntoDiscardPile(G, playerId, discarded);

    const removed = applyHeal(G, target, 1, { byFreePeoples: true });
    if (removed <= 0) {
        // Soin bloqué (tombeau…) : remettre la carte en main.
        const disc = player.discard || [];
        const i = disc.lastIndexOf(discarded);
        if (i >= 0) disc.splice(i, 1);
        player.hand.splice(cardIndex, 0, discarded);
        return null;
    }

    return { discarded, healed: target };
}
