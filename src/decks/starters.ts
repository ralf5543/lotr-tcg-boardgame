import starterBlackRiderSaruman from '../game/decks/starters/starter-black-rider-saruman.json';
import starterShadowsAragorn from '../game/decks/starters/starter-shadows-aragorn.json';
import starterShadowsArwen from '../game/decks/starters/starter-shadows-arwen.json';
import starterShadowsEowyn from '../game/decks/starters/starter-shadows-eowyn.json';
import starterShadowsGandalf from '../game/decks/starters/starter-shadows-gandalf.json';
import starterShadowsLegolas from '../game/decks/starters/starter-shadows-legolas.json';
import starterShadowsMouthOfSauron from '../game/decks/starters/starter-shadows-mouth-of-sauron.json';
import {
    DEFAULT_GAME_FORMAT,
    normalizeDeckFormat,
} from './formatRules';
import type { DeckConfig } from './types';

export const STARTER_SHADOWS_EOWYN_ID = 'starter-shadows-eowyn';
export const STARTER_SHADOWS_ARAGORN_ID = 'starter-shadows-aragorn';
export const STARTER_SHADOWS_GANDALF_ID = 'starter-shadows-gandalf';
export const STARTER_SHADOWS_LEGOLAS_ID = 'starter-shadows-legolas';
export const STARTER_SHADOWS_ARWEN_ID = 'starter-shadows-arwen';
export const STARTER_SHADOWS_MOUTH_OF_SAURON_ID =
    'starter-shadows-mouth-of-sauron';
export const STARTER_BLACK_RIDER_SARUMAN_ID = 'starter-black-rider-saruman';

const PRECON_DECK_KEY = 'lotr.preconDeckId';

function cloneStarter(raw: DeckConfig): DeckConfig {
    return {
        ...raw,
        kind: 'starter',
        format: normalizeDeckFormat(raw.format ?? DEFAULT_GAME_FORMAT),
        startingCompanionIds: [...(raw.startingCompanionIds || [])],
        freePeople: [...(raw.freePeople || [])],
        shadow: [...(raw.shadow || [])],
        siteIds: [...(raw.siteIds || [])],
    };
}

/** Catalogue en dur — hors comptes / seeds playtest / Mes decks. */
export function getStarterDecks(): DeckConfig[] {
    return [
        cloneStarter(starterShadowsEowyn as DeckConfig),
        cloneStarter(starterShadowsAragorn as DeckConfig),
        cloneStarter(starterShadowsGandalf as DeckConfig),
        cloneStarter(starterShadowsLegolas as DeckConfig),
        cloneStarter(starterShadowsArwen as DeckConfig),
        cloneStarter(starterShadowsMouthOfSauron as DeckConfig),
        cloneStarter(starterBlackRiderSaruman as DeckConfig),
    ];
}

export function getStarterDeckById(id: string): DeckConfig | undefined {
    return getStarterDecks().find((d) => d.id === id);
}

export function loadPreconDeckId(): string {
    if (typeof sessionStorage === 'undefined') return '';
    try {
        const id = sessionStorage.getItem(PRECON_DECK_KEY) || '';
        return getStarterDeckById(id) ? id : '';
    } catch {
        return '';
    }
}

export function savePreconDeckId(id: string): void {
    if (typeof sessionStorage === 'undefined') return;
    try {
        if (!id) sessionStorage.removeItem(PRECON_DECK_KEY);
        else sessionStorage.setItem(PRECON_DECK_KEY, id);
    } catch {
        /* ignore */
    }
}
