/** Configuration de deck (même forme que les JSON / deckLoader). */
export interface DeckConfig {
    id: string;
    name: string;
    /** Starters en dur — hors comptes / Mes decks. */
    kind?: 'starter';
    ringBearerId: string;
    oneRingId: string;
    startingCompanionIds: string[];
    freePeople: string[];
    shadow: string[];
    siteIds: string[];
}

export type DeckIssueSeverity = 'error' | 'warning';

export interface DeckIssue {
    code: string;
    severity: DeckIssueSeverity;
    /** Repli FR (tests / journal). L’UI préfère `formatDeckIssue` + `params`. */
    message: string;
    params?: Record<string, string | number | boolean | null | undefined>;
}

export interface DeckValidationResult {
    ok: boolean;
    errors: DeckIssue[];
    warnings: DeckIssue[];
}

export interface SelectedDecks {
    '0': string;
    '1': string;
}
