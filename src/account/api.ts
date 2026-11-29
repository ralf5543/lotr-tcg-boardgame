import type { DeckConfig } from '../decks/types';

export type AccountUser = {
    id: string;
    email: string;
    displayName: string;
    avatarId: string;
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

export async function registerAccount(input: {
    email: string;
    password: string;
    displayName?: string;
    avatarId?: string;
}): Promise<
    { ok: true; user: AccountUser } | { ok: false; error: string }
> {
    const res = await apiJson<{ user: AccountUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(input),
    });
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, user: res.data.user };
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
