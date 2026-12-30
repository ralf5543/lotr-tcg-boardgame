import starterBlackRiderSaruman from '../game/decks/starters/starter-black-rider-saruman.json';
import starterShadowsAragorn from '../game/decks/starters/starter-shadows-aragorn.json';
import starterBloodlinesArwen from '../game/decks/starters/starter-bloodlines-arwen.json';
import starterBloodlinesBoromir from '../game/decks/starters/starter-bloodlines-boromir.json';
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
export const STARTER_BLOODLINES_ARWEN_ID = 'starter-bloodlines-arwen';
export const STARTER_BLOODLINES_BOROMIR_ID = 'starter-bloodlines-boromir';
/** Ancien id, encore possible en session après le renommage Shadows → Bloodlines. */
const STARTER_SHADOWS_ARWEN_ID_LEGACY = 'starter-shadows-arwen';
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
        cloneStarter(starterShadowsMouthOfSauron as DeckConfig),
        cloneStarter(starterBlackRiderSaruman as DeckConfig),
        cloneStarter(starterBloodlinesArwen as DeckConfig),
        cloneStarter(starterBloodlinesBoromir as DeckConfig),
    ];
}

function resolveStarterDeckId(id: string): string {
    return id === STARTER_SHADOWS_ARWEN_ID_LEGACY
        ? STARTER_BLOODLINES_ARWEN_ID
        : id;
}

const STARTER_THUMBNAIL_DIR = 'interface/thumbnails_starters/WOTR';

/** Vignettes boîte — dossiers futurs (autres blocs) à côté de `WOTR/`. */
const STARTER_THUMBNAILS: Record<string, string> = {
    [STARTER_SHADOWS_EOWYN_ID]: `${STARTER_THUMBNAIL_DIR}/Eowyn.jpg`,
    [STARTER_SHADOWS_ARAGORN_ID]: `${STARTER_THUMBNAIL_DIR}/Aragorn.jpg`,
    [STARTER_SHADOWS_GANDALF_ID]: `${STARTER_THUMBNAIL_DIR}/Gandalf.jpg`,
    [STARTER_SHADOWS_LEGOLAS_ID]: `${STARTER_THUMBNAIL_DIR}/Legolas.jpg`,
    [STARTER_SHADOWS_MOUTH_OF_SAURON_ID]: `${STARTER_THUMBNAIL_DIR}/Mouth.jpg`,
    [STARTER_BLACK_RIDER_SARUMAN_ID]: `${STARTER_THUMBNAIL_DIR}/Saruman.jpg`,
    [STARTER_BLOODLINES_ARWEN_ID]: `${STARTER_THUMBNAIL_DIR}/Arwen.jpg`,
    [STARTER_BLOODLINES_BOROMIR_ID]: `${STARTER_THUMBNAIL_DIR}/Boromir.jpg`,
};

export function getStarterThumbnailSrc(id: string): string | undefined {
    return STARTER_THUMBNAILS[resolveStarterDeckId(id)];
}

export function getStarterDeckById(id: string): DeckConfig | undefined {
    const resolved = resolveStarterDeckId(id);
    return getStarterDecks().find((d) => d.id === resolved);
}

export function loadPreconDeckId(): string {
    if (typeof sessionStorage === 'undefined') return '';
    try {
        const id = sessionStorage.getItem(PRECON_DECK_KEY) || '';
        return getStarterDeckById(id)?.id || '';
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
