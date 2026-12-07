const KEY_PREFIX = 'lotr.contactWatch.';

export type ContactWatchState = {
    /** Demandes entrantes fermées (ne plus toaster tant qu’elles restent). */
    dismissedIncoming: string[];
    /** Acceptations déjà signalées (toast fermé). */
    notifiedAccepted: string[];
    /** Acceptations à signaler (survivent au rechargement). */
    pendingAcceptedNotices: string[];
    /** Derniers pending sortants connus (pour détecter une acceptation). */
    knownOutgoing: string[];
    /** Premier poll fait : les amis déjà acceptés sont marqués notifiés. */
    seeded: boolean;
};

function storageKey(userId: string): string {
    return `${KEY_PREFIX}${userId}`;
}

function asIdList(value: unknown): string[] {
    return Array.isArray(value)
        ? value.filter((id): id is string => typeof id === 'string')
        : [];
}

export function loadContactWatchState(userId: string): ContactWatchState {
    try {
        const raw = localStorage.getItem(storageKey(userId));
        if (!raw) {
            return {
                dismissedIncoming: [],
                notifiedAccepted: [],
                pendingAcceptedNotices: [],
                knownOutgoing: [],
                seeded: false,
            };
        }
        const parsed = JSON.parse(raw) as Partial<ContactWatchState>;
        return {
            dismissedIncoming: asIdList(parsed.dismissedIncoming),
            notifiedAccepted: asIdList(parsed.notifiedAccepted),
            pendingAcceptedNotices: asIdList(parsed.pendingAcceptedNotices),
            knownOutgoing: asIdList(parsed.knownOutgoing),
            seeded: Boolean(parsed.seeded),
        };
    } catch {
        return {
            dismissedIncoming: [],
            notifiedAccepted: [],
            pendingAcceptedNotices: [],
            knownOutgoing: [],
            seeded: false,
        };
    }
}

export function saveContactWatchState(
    userId: string,
    state: ContactWatchState
): void {
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify(state));
    } catch {
        /* quota / privé */
    }
}
