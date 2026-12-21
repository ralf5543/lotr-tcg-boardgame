import { describe, expect, it } from 'vitest';
import {
    decksPath,
    fontGalleryPath,
    homePath,
    legacyViewRedirect,
    parsePlaySearch,
    playPath,
} from './paths';

describe('app/paths', () => {
    it('build home / decks / play', () => {
        expect(homePath()).toBe('/');
        expect(fontGalleryPath()).toBe('/dev/fonts');
        expect(decksPath()).toBe('/decks');
        expect(decksPath({ local: true })).toBe('/decks?local=1');
        expect(playPath({ match: 'm1', player: '0' })).toBe(
            '/play?match=m1&player=0'
        );
        expect(playPath({ match: 'm2', bot: true })).toBe(
            '/play?match=m2&bot=1'
        );
    });

    it('parsePlaySearch', () => {
        expect(parsePlaySearch('?match=abc&player=1')).toEqual({
            matchId: 'abc',
            playerId: '1',
            isBot: false,
        });
        expect(parsePlaySearch('bot=1&match=bot-1')).toEqual({
            matchId: 'bot-1',
            playerId: '0',
            isBot: true,
        });
    });

    it('legacyViewRedirect', () => {
        expect(legacyViewRedirect('/', '?view=decks')).toBe('/decks');
        expect(legacyViewRedirect('/', '?view=decks&local=1')).toBe(
            '/decks?local=1'
        );
        expect(legacyViewRedirect('/', '?view=play&match=x&player=0')).toBe(
            '/play?match=x&player=0'
        );
        expect(legacyViewRedirect('/', '?bot=1&match=b')).toBe(
            '/play?bot=1&match=b'
        );
        expect(legacyViewRedirect('/', '')).toBeNull();
        expect(legacyViewRedirect('/decks', '?view=play')).toBeNull();
    });
});
