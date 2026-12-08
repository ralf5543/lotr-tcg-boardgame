import type { ContactPublic, DirectMessage } from './api';

export const CONTACTS_CHAT_MOCK_KEY = 'lotr.contactsChatMock';
export const CONTACTS_CHAT_MOCK_EVENT = 'lotr-contacts-chat-mock';
export const MOCK_SELF_ID = 'mock-self';

const MOCK_CONTACT_SEED: ContactPublic[] = [
    {
        id: 'mock-contact-1',
        displayName: 'Aragorn',
        avatarId: 'o_aragorn_unique',
        online: true,
        unreadCount: 2,
    },
    {
        id: 'mock-contact-2',
        displayName: 'Éowyn',
        avatarId: 'o_eowynsisterdaughteroftheo',
        online: true,
        unreadCount: 0,
    },
    {
        id: 'mock-contact-3',
        displayName: 'Gimli',
        avatarId: 'o_gimli_unique',
        online: false,
        unreadCount: 1,
    },
    {
        id: 'mock-contact-4',
        displayName: '',
        avatarId: 'o_alcarin',
        online: false,
        unreadCount: 0,
    },
];

/** Compteurs non lus mutables (réinitialisés à chaque activation du mock). */
let mockContacts: ContactPublic[] = MOCK_CONTACT_SEED.map((c) => ({ ...c }));

const MOCK_THREADS: Record<string, DirectMessage[]> = {
    'mock-contact-1': [
        {
            id: 'm1',
            senderId: 'mock-contact-1',
            body: 'Tu as 5 minutes pour une partie ?',
            createdAt: Date.now() - 120_000,
        },
        {
            id: 'm2',
            senderId: MOCK_SELF_ID,
            body: 'Oui, je crée — je t’envoie le code.',
            createdAt: Date.now() - 90_000,
        },
        {
            id: 'm3',
            senderId: 'mock-contact-1',
            body: 'Parfait. Shadows Rohan vs Orques ?',
            createdAt: Date.now() - 60_000,
        },
        {
            id: 'm4',
            senderId: 'mock-contact-1',
            body: 'Prêt quand tu veux.',
            createdAt: Date.now() - 30_000,
        },
    ],
    'mock-contact-2': [
        {
            id: 'm5',
            senderId: MOCK_SELF_ID,
            body: 'Salut !',
            createdAt: Date.now() - 86400_000,
        },
        {
            id: 'm6',
            senderId: 'mock-contact-2',
            body: 'Hello — plus tard ce soir ?',
            createdAt: Date.now() - 86000_000,
        },
    ],
    'mock-contact-3': [
        {
            id: 'm7',
            senderId: 'mock-contact-3',
            body: 'J’ai refait mon deck Nains.',
            createdAt: Date.now() - 3_600_000,
        },
    ],
    'mock-contact-4': [],
};

export function isContactsChatMockEnabled(): boolean {
    if (!import.meta.env.DEV) return false;
    if (typeof window === 'undefined') return false;
    if (sessionStorage.getItem(CONTACTS_CHAT_MOCK_KEY) === '1') return true;
    return (
        new URLSearchParams(window.location.search).get('contactsMock') === '1'
    );
}

export function setContactsChatMockEnabled(on: boolean): void {
    if (!import.meta.env.DEV || typeof window === 'undefined') return;
    if (on) {
        resetMockContactsState();
        sessionStorage.setItem(CONTACTS_CHAT_MOCK_KEY, '1');
        const url = new URL(window.location.href);
        url.searchParams.set('contactsMock', '1');
        window.history.replaceState({}, '', url.toString());
    } else {
        sessionStorage.removeItem(CONTACTS_CHAT_MOCK_KEY);
        const url = new URL(window.location.href);
        url.searchParams.delete('contactsMock');
        window.history.replaceState({}, '', url.toString());
    }
    window.dispatchEvent(new Event(CONTACTS_CHAT_MOCK_EVENT));
}

export function resetMockContactsState(): void {
    mockContacts = MOCK_CONTACT_SEED.map((c) => ({ ...c }));
}

export function getMockContacts(): ContactPublic[] {
    return mockContacts.map((c) => ({ ...c }));
}

export function getMockTotalUnread(contacts: ContactPublic[]): number {
    return contacts.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
}

export function getMockMessages(otherId: string): DirectMessage[] {
    const thread = MOCK_THREADS[otherId] ?? [];
    return thread.map((m) => ({ ...m }));
}

export function appendMockMessage(
    otherId: string,
    body: string
): DirectMessage {
    const msg: DirectMessage = {
        id: `mock-local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        senderId: MOCK_SELF_ID,
        body,
        createdAt: Date.now(),
    };
    const prev = MOCK_THREADS[otherId] ?? [];
    MOCK_THREADS[otherId] = [...prev, msg];
    return msg;
}

export function markMockThreadRead(otherId: string): ContactPublic[] {
    const contact = mockContacts.find((c) => c.id === otherId);
    if (contact) contact.unreadCount = 0;
    return getMockContacts();
}
