import {
    stashBotMatchDecks,
    stashBotMatchFormat,
    stashBotMatchProfiles,
} from '../game/bot/botMatchSetup';
import {
    defaultAvatarForSeat,
    fallbackSeatName,
    sessionProfileForSetup,
} from '../session/playerProfile';
import { loadDeckForPlayer } from './deckStorage';
import type { DeckConfig } from './types';

/**
 * Prépare un match solo Local vs BOT (siège 1) :
 * stash des decks + id de match pour l’URL `?bot=1&player=0`.
 * Passer les decks explicitement (starters / compte) — évite le repli seeds.
 */
export async function prepareBotMatch(
    decks?: {
        '0': DeckConfig;
        '1': DeckConfig;
    },
    matchFormat?: string
): Promise<string> {
    const resolved = decks ?? {
        '0': await loadDeckForPlayer('0'),
        '1': await loadDeckForPlayer('1'),
    };
    const host = sessionProfileForSetup();
    stashBotMatchDecks(resolved);
    if (matchFormat) stashBotMatchFormat(matchFormat);
    stashBotMatchProfiles({
        '0': {
            name: host.name || fallbackSeatName('0'),
            avatar: host.avatar,
        },
        '1': {
            name: 'BOT',
            avatar: defaultAvatarForSeat('1').path,
        },
    });
    return `bot-${Date.now()}`;
}
