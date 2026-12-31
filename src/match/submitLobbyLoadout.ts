import type { DeckConfig } from '../decks/types';
import {
    isDeckCompatibleWithFormat,
    validateDeck,
} from '../decks/validateDeck';
import { loadDeckForPlayer } from '../decks/deckStorage';
import { sessionProfileForSetup } from '../session/playerProfile';
import { peekPendingLoadout } from './pendingLoadout';

/** Deck à poser en antichambre (stash invité, sinon sélection locale). */
export async function resolveLobbyDeck(): Promise<DeckConfig> {
    return peekPendingLoadout() ?? (await loadDeckForPlayer('0'));
}

type ReadyMove = (
    deck: DeckConfig,
    profile?: { name?: string; avatar?: string }
) => void;

export type SubmitLobbyResult =
    | { ok: true }
    | { ok: false; error: string; code?: 'FORMAT' | 'INVALID' };

/** Envoie readyWithLoadout avec le profil de session courant. */
export async function submitLobbyLoadout(
    readyWithLoadout: ReadyMove | undefined,
    matchFormat?: string
): Promise<SubmitLobbyResult> {
    if (!readyWithLoadout) {
        return {
            ok: false,
            error: 'Coup d’antichambre indisponible (rechargez la page).',
        };
    }
    const deck = await resolveLobbyDeck();
    if (matchFormat && !isDeckCompatibleWithFormat(deck, matchFormat)) {
        const validation = validateDeck(deck, matchFormat);
        const detail =
            validation.errors?.[0]?.message ||
            'Deck incompatible avec le format de cette partie.';
        return { ok: false, error: detail, code: 'FORMAT' };
    }
    const validation = validateDeck(
        deck,
        matchFormat ?? deck.format
    );
    if (!validation.ok) {
        const detail =
            validation.errors?.[0]?.message ||
            'Deck invalide pour ce format.';
        return { ok: false, error: detail, code: 'INVALID' };
    }
    readyWithLoadout(deck, sessionProfileForSetup());
    return { ok: true };
}
