import type { DeckConfig } from '../decks/types';

export type AccountUser = {
    id: string;
    email: string;
    displayName: string;
    avatarId: string;
    hasPassword?: boolean;
};

export type AuthProviders = {
    google: boolean;
};

async function apiJson<T>(
    path: string,
    init?: RequestInit
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
    const res = await fetch(path, {
        credentials: 'include',
        ...init,
        headers: {
            ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
            ...init?.headers,
        },
    });
    if (res.status === 204) {
        return { ok: true, data: undefined as T };
    }
    let body: unknown = null;
    const text = await res.text();
    if (text) {
        try {
            body = JSON.parse(text);
        } catch {
            body = { error: text };
        }
    }
    if (!res.ok) {
        const error =
            body &&
            typeof body === 'object' &&
            'error' in body &&
            typeof (body as { error: unknown }).error === 'string'
                ? (body as { error: string }).error
                : `HTTP_${res.status}`;
        return { ok: false, status: res.status, error };
    }
    return { ok: true, data: body as T };
}

export async function fetchAuthProviders(): Promise<AuthProviders> {
    const res = await apiJson<AuthProviders>('/api/auth/providers');
    if (!res.ok) return { google: false };
    return res.data;
}

export async function fetchMe(): Promise<AccountUser | null> {
    const res = await apiJson<{ user: AccountUser | null }>('/api/auth/me');
    if (!res.ok) return null;
    return res.data.user ?? null;
}

export async function updateAccountProfile(input: {
    displayName: string;
    avatarId: string;
}): Promise<
    { ok: true; user: AccountUser } | { ok: false; error: string }
> {
    const res = await apiJson<{ user: AccountUser }>('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(input),
    });
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, user: res.data.user };
}

export type RegisterResult =
    | {
          ok: true;
          needsVerification: true;
          email: string;
          /** Présent seulement en DEV sans Resend. */
          devCode?: string;
      }
    | { ok: true; needsVerification?: false; user: AccountUser }
    | { ok: false; error: string };

export async function registerAccount(input: {
    email: string;
    password: string;
    displayName?: string;
    avatarId?: string;
}): Promise<RegisterResult> {
    const res = await apiJson<{
        needsVerification?: boolean;
        email?: string;
        devCode?: string;
        user?: AccountUser;
    }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
    });
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data.needsVerification && res.data.email) {
        return {
            ok: true,
            needsVerification: true,
            email: res.data.email,
            ...(res.data.devCode ? { devCode: res.data.devCode } : {}),
        };
    }
    if (res.data.user) {
        return { ok: true, user: res.data.user };
    }
    return { ok: false, error: 'UNKNOWN' };
}

export async function verifyEmailAccount(input: {
    email: string;
    code: string;
}): Promise<
    { ok: true; user: AccountUser } | { ok: false; error: string }
> {
    const res = await apiJson<{ user: AccountUser }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify(input),
    });
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, user: res.data.user };
}

export async function resendVerificationEmail(input: {
    email: string;
}): Promise<
    | { ok: true; email: string; devCode?: string }
    | { ok: false; error: string }
> {
    const res = await apiJson<{
        needsVerification?: boolean;
        email?: string;
        devCode?: string;
    }>('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify(input),
    });
    if (!res.ok) return { ok: false, error: res.error };
    if (!res.data.email) return { ok: false, error: 'UNKNOWN' };
    return {
        ok: true,
        email: res.data.email,
        ...(res.data.devCode ? { devCode: res.data.devCode } : {}),
    };
}

export async function loginAccount(input: {
    email: string;
    password: string;
}): Promise<
    { ok: true; user: AccountUser } | { ok: false; error: string }
> {
    const res = await apiJson<{ user: AccountUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(input),
    });
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, user: res.data.user };
}

export async function logoutAccount(): Promise<void> {
    await apiJson('/api/auth/logout', { method: 'POST', body: '{}' });
}

export async function forgotPasswordAccount(input: {
    email: string;
}): Promise<
    | { ok: true; email: string; devCode?: string }
    | { ok: false; error: string }
> {
    const res = await apiJson<{
        ok?: boolean;
        email?: string;
        devCode?: string;
    }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(input),
    });
    if (!res.ok) return { ok: false, error: res.error };
    return {
        ok: true,
        email: res.data.email || input.email.trim().toLowerCase(),
        ...(res.data.devCode ? { devCode: res.data.devCode } : {}),
    };
}

export async function resetPasswordAccount(input: {
    email: string;
    code: string;
    password: string;
}): Promise<
    { ok: true; user: AccountUser } | { ok: false; error: string }
> {
    const res = await apiJson<{ user: AccountUser }>(
        '/api/auth/reset-password',
        {
            method: 'POST',
            body: JSON.stringify(input),
        }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, user: res.data.user };
}

export async function changePasswordAccount(input: {
    currentPassword: string;
    newPassword: string;
}): Promise<
    { ok: true; user: AccountUser } | { ok: false; error: string }
> {
    const res = await apiJson<{ user: AccountUser }>(
        '/api/auth/change-password',
        {
            method: 'POST',
            body: JSON.stringify(input),
        }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, user: res.data.user };
}

/** URL à ouvrir (navigation pleine page) pour Google OAuth. */
export function googleAuthStartUrl(): string {
    return '/api/auth/google';
}

export async function listAccountDecks(): Promise<DeckConfig[]> {
    const res = await apiJson<{ decks: DeckConfig[] }>('/api/decks');
    if (!res.ok) return [];
    return res.data.decks;
}

export async function saveAccountDeck(
    deck: DeckConfig
): Promise<
    { ok: true; deck: DeckConfig } | { ok: false; error: string }
> {
    const existing = deck.id
        ? await apiJson<{ deck: DeckConfig }>(
              `/api/decks/${encodeURIComponent(deck.id)}`
          )
        : null;
    const isUpdate = existing?.ok === true;
    const res = await apiJson<{ deck: DeckConfig }>(
        isUpdate
            ? `/api/decks/${encodeURIComponent(deck.id)}`
            : '/api/decks',
        {
            method: isUpdate ? 'PUT' : 'POST',
            body: JSON.stringify({ deck }),
        }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, deck: res.data.deck };
}

export async function deleteAccountDeck(
    deckId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
    const res = await apiJson(
        `/api/decks/${encodeURIComponent(deckId)}`,
        { method: 'DELETE' }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true };
}

/** Profil visible dans une liste de contacts (pas l’e-mail). */
export type ContactPublic = {
    id: string;
    displayName: string;
    avatarId: string;
    online?: boolean;
    unreadCount?: number;
};

export type ContactsList = {
    accepted: ContactPublic[];
    pendingIncoming: ContactPublic[];
    pendingOutgoing: ContactPublic[];
    totalUnread: number;
};

export async function listContacts(): Promise<ContactsList> {
    const res = await apiJson<ContactsList>('/api/contacts');
    if (!res.ok) {
        return {
            accepted: [],
            pendingIncoming: [],
            pendingOutgoing: [],
            totalUnread: 0,
        };
    }
    return {
        ...res.data,
        totalUnread: Number(res.data.totalUnread || 0),
    };
}

export async function pingPresence(): Promise<void> {
    await apiJson('/api/presence/ping', { method: 'POST' });
}

export type DirectMessage = {
    id: string;
    senderId: string;
    recipientId: string;
    body: string;
    createdAt: string;
    readAt: string | null;
};

export async function listMessages(
    userId: string
): Promise<DirectMessage[]> {
    const res = await apiJson<{ messages: DirectMessage[] }>(
        `/api/messages/${encodeURIComponent(userId)}`
    );
    if (!res.ok) return [];
    return res.data.messages;
}

export async function sendMessage(
    userId: string,
    body: string
): Promise<
    { ok: true; message: DirectMessage } | { ok: false; error: string }
> {
    const res = await apiJson<{ message: DirectMessage }>(
        `/api/messages/${encodeURIComponent(userId)}`,
        {
            method: 'POST',
            body: JSON.stringify({ body }),
        }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, message: res.data.message };
}

export async function markMessagesRead(
    userId: string
): Promise<{ ok: true; marked: number } | { ok: false; error: string }> {
    const res = await apiJson<{ marked: number }>(
        `/api/messages/${encodeURIComponent(userId)}/read`,
        { method: 'POST' }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, marked: Number(res.data.marked || 0) };
}

export async function requestContact(
    email: string
): Promise<
    { ok: true; contact: ContactPublic } | { ok: false; error: string }
> {
    const res = await apiJson<{ contact: ContactPublic }>('/api/contacts', {
        method: 'POST',
        body: JSON.stringify({ email }),
    });
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, contact: res.data.contact };
}

export async function acceptContact(
    userId: string
): Promise<
    { ok: true; contact: ContactPublic } | { ok: false; error: string }
> {
    const res = await apiJson<{ contact: ContactPublic }>(
        `/api/contacts/${encodeURIComponent(userId)}/accept`,
        { method: 'POST' }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, contact: res.data.contact };
}

export async function declineContact(
    userId: string
): Promise<
    { ok: true; contact: ContactPublic } | { ok: false; error: string }
> {
    const res = await apiJson<{ contact: ContactPublic }>(
        `/api/contacts/${encodeURIComponent(userId)}/decline`,
        { method: 'POST' }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, contact: res.data.contact };
}

export async function removeContact(
    userId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
    const res = await apiJson(
        `/api/contacts/${encodeURIComponent(userId)}`,
        { method: 'DELETE' }
    );
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true };
}
