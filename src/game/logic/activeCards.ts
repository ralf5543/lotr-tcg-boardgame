import type { CardState, GameState } from '../types';
import { findInPlayCardOwnerId } from '../../utils/cardUtils';

/**
 * Cartes actives (CR) pendant le tour :
 * - sites (chemin / soutien) ;
 * - cartes Peuples Libres du joueur FP (et son Anneau Unique) ;
 * - cartes Ombre du joueur Ombre (y compris attachements Ombre sur la
 *   compagnie FP active).
 *
 * Le reste est inactif : n’affecte pas le jeu et n’est pas affecté
 * (Sleep, Caradhras = situations actives seulement ; WHILE du soutien FP
 * adverse n’applique pas, etc.).
 */
export function isCardActive(G: GameState, card: CardState): boolean {
    if (!card) return false;
    if (card.kind === 'SITE' || card.type === 'SITE') return true;

    const fpId = G.fpPlayerId || '0';
    const shadowId = fpId === '0' ? '1' : '0';

    const onBattlefield = (G.battlefield || []).some(
        (c) =>
            c === card ||
            (c.instanceId &&
                card.instanceId &&
                c.instanceId === card.instanceId) ||
            (c.attachments || []).some(
                (att) =>
                    att === card ||
                    (att?.instanceId &&
                        card.instanceId &&
                        att.instanceId === card.instanceId)
            )
    );
    if (onBattlefield) {
        return card.kind === 'SHADOW' || card.type === 'MINION';
    }

    const ownerId = findInPlayCardOwnerId(G, card);
    if (ownerId == null) return false;

    if (card.kind === 'FREE_PEOPLE' || card.type === 'RING') {
        return ownerId === fpId;
    }

    if (card.kind === 'SHADOW') {
        if (ownerId === shadowId) return true;
        // Attachement Ombre sur un personnage de la compagnie FP active.
        if (ownerId === fpId && isAttachedToFpCompanion(G, card, fpId)) {
            return true;
        }
        return false;
    }

    return false;
}

function matchId(a: CardState, b: CardState): boolean {
    if (a === b) return true;
    if (a.instanceId && b.instanceId && a.instanceId === b.instanceId) {
        return true;
    }
    return (a.instanceId || a.id) === (b.instanceId || b.id);
}

function isAttachedToFpCompanion(
    G: GameState,
    card: CardState,
    fpId: string
): boolean {
    for (const host of G.players[fpId]?.fellowshipArea || []) {
        if (!host) continue;
        if ((host.attachments || []).some((att) => att && matchId(att, card))) {
            return true;
        }
    }
    return false;
}
