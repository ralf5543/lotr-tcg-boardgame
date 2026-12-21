/** Chemins SPA — Accueil / Decks / Partie. */

export const HOME_PATH = '/';
export const DECKS_PATH = '/decks';
export const PLAY_PATH = '/play';
export const FONT_GALLERY_PATH = '/dev/fonts';

export type PlayTarget = {
    match: string;
    player?: string;
    bot?: boolean;
};

export type DecksTarget = {
    local?: boolean;
};

export function homePath(): string {
    return HOME_PATH;
}

export function fontGalleryPath(): string {
    return FONT_GALLERY_PATH;
}

export function decksPath(opts?: DecksTarget): string {
    if (!opts?.local) return DECKS_PATH;
    const q = new URLSearchParams({ local: '1' });
    return `${DECKS_PATH}?${q.toString()}`;
}

export function playPath(opts: PlayTarget): string {
    const q = new URLSearchParams();
    q.set('match', opts.match);
    if (opts.bot) {
        q.set('bot', '1');
    } else {
        q.set('player', opts.player ?? '0');
    }
    return `${PLAY_PATH}?${q.toString()}`;
}

export function parsePlaySearch(search: string): {
    matchId: string;
    playerId: string;
    isBot: boolean;
} {
    const params = new URLSearchParams(
        search.startsWith('?') ? search.slice(1) : search
    );
    const isBot = params.get('bot') === '1';
    return {
        matchId: params.get('match') || 'default',
        playerId: isBot ? '0' : params.get('player') || '0',
        isBot,
    };
}

/**
 * Anciennes URLs `/?view=decks|play&…` → chemin équivalent (replace).
 * Retourne null si rien à migrer.
 */
export function legacyViewRedirect(
    pathname: string,
    search: string
): string | null {
    if (pathname !== '/' && pathname !== '') return null;
    const params = new URLSearchParams(
        search.startsWith('?') ? search.slice(1) : search
    );
    const view = params.get('view') || '';
    const wantsPlay =
        view === 'play' ||
        params.get('bot') === '1' ||
        params.has('player') ||
        params.has('match');

    if (view === 'decks') {
        params.delete('view');
        const q = params.toString();
        return q ? `${DECKS_PATH}?${q}` : DECKS_PATH;
    }

    if (wantsPlay) {
        params.delete('view');
        const q = params.toString();
        return q ? `${PLAY_PATH}?${q}` : PLAY_PATH;
    }

    return null;
}
