import React, { useCallback, useEffect, useState } from 'react';
import styled from 'styled-components';
import { listContacts, type ContactPublic } from './api';
import {
    loadContactWatchState,
    saveContactWatchState,
} from './contactWatchStorage';
import { useAccountSession } from './useAccountSession';
import { avatarPathForId } from '../session/playerProfile';
import { useUiMessages } from '../i18n/ui/useUiMessages';

const POLL_MS = 10_000;

type ToastItem = {
    id: string;
    kind: 'incoming' | 'accepted';
    contact: ContactPublic;
};

function contactName(contact: ContactPublic, unnamed: string): string {
    return contact.displayName.trim() || unnamed;
}

/**
 * Toasters persistants (sans auto-fermeture) pour demandes d’ami reçues
 * et acceptations — visibles dès qu’un compte est connecté.
 */
export const ContactInviteToasts: React.FC = () => {
    const account = useAccountSession();
    const { options } = useUiMessages();
    const copy = options.account.contactsPanel;
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    const dismiss = useCallback(
        (toast: ToastItem) => {
            const userId = account.user?.id;
            if (userId) {
                const state = loadContactWatchState(userId);
                if (toast.kind === 'incoming') {
                    if (!state.dismissedIncoming.includes(toast.contact.id)) {
                        state.dismissedIncoming = [
                            ...state.dismissedIncoming,
                            toast.contact.id,
                        ];
                    }
                } else {
                    state.pendingAcceptedNotices =
                        state.pendingAcceptedNotices.filter(
                            (id) => id !== toast.contact.id
                        );
                    if (!state.notifiedAccepted.includes(toast.contact.id)) {
                        state.notifiedAccepted = [
                            ...state.notifiedAccepted,
                            toast.contact.id,
                        ];
                    }
                }
                saveContactWatchState(userId, state);
            }
            setToasts((prev) => prev.filter((t) => t.id !== toast.id));
        },
        [account.user?.id]
    );

    useEffect(() => {
        if (!account.user || account.loading) {
            setToasts([]);
            return;
        }
        const userId = account.user.id;
        let cancelled = false;

        const pollOnce = async () => {
            const list = await listContacts();
            if (cancelled) return;

            let state = loadContactWatchState(userId);
            const outgoingIds = list.pendingOutgoing.map((c) => c.id);
            const incomingIds = new Set(list.pendingIncoming.map((c) => c.id));
            const acceptedById = new Map(
                list.accepted.map((c) => [c.id, c] as const)
            );

            state = {
                ...state,
                dismissedIncoming: state.dismissedIncoming.filter((id) =>
                    incomingIds.has(id)
                ),
            };

            if (!state.seeded) {
                state = {
                    ...state,
                    seeded: true,
                    notifiedAccepted: [
                        ...new Set([
                            ...state.notifiedAccepted,
                            ...list.accepted.map((c) => c.id),
                        ]),
                    ],
                    pendingAcceptedNotices: [],
                    knownOutgoing: outgoingIds,
                };
            } else {
                const pendingAccepted = new Set(state.pendingAcceptedNotices);
                for (const contact of list.accepted) {
                    if (
                        state.knownOutgoing.includes(contact.id) &&
                        !state.notifiedAccepted.includes(contact.id)
                    ) {
                        pendingAccepted.add(contact.id);
                    }
                }
                // Amis retirés : plus de notice.
                for (const id of [...pendingAccepted]) {
                    if (!acceptedById.has(id)) pendingAccepted.delete(id);
                }
                state = {
                    ...state,
                    pendingAcceptedNotices: [...pendingAccepted],
                    knownOutgoing: outgoingIds,
                };
            }

            saveContactWatchState(userId, state);

            const next: ToastItem[] = [];

            for (const contact of list.pendingIncoming) {
                if (state.dismissedIncoming.includes(contact.id)) continue;
                next.push({
                    id: `incoming:${contact.id}`,
                    kind: 'incoming',
                    contact,
                });
            }

            for (const id of state.pendingAcceptedNotices) {
                if (state.notifiedAccepted.includes(id)) continue;
                const contact = acceptedById.get(id);
                if (!contact) continue;
                next.push({
                    id: `accepted:${contact.id}`,
                    kind: 'accepted',
                    contact,
                });
            }

            setToasts(next);
        };

        void pollOnce();
        const timer = window.setInterval(() => {
            void pollOnce();
        }, POLL_MS);
        const onFocus = () => {
            void pollOnce();
        };
        window.addEventListener('focus', onFocus);

        return () => {
            cancelled = true;
            window.clearInterval(timer);
            window.removeEventListener('focus', onFocus);
        };
    }, [account.user, account.loading]);

    if (toasts.length === 0) return null;

    return (
        <Stack role="region" aria-label={copy.title}>
            {toasts.map((toast) => {
                const name = contactName(toast.contact, copy.unnamed);
                const message =
                    toast.kind === 'incoming'
                        ? copy.inviteReceived.replace('{name}', name)
                        : copy.inviteAccepted.replace('{name}', name);
                return (
                    <Card key={toast.id}>
                        <Avatar
                            src={`/${avatarPathForId(toast.contact.avatarId)}`}
                            alt=""
                        />
                        <Body>{message}</Body>
                        <Close
                            type="button"
                            aria-label={copy.dismissAria}
                            onClick={() => dismiss(toast)}
                        >
                            ×
                        </Close>
                    </Card>
                );
            })}
        </Stack>
    );
};

const Stack = styled.div`
    position: fixed;
    z-index: 12000;
    right: 18px;
    bottom: 18px;
    display: flex;
    flex-direction: column-reverse;
    gap: 10px;
    max-width: min(92vw, 380px);
    pointer-events: none;
`;

const Card = styled.div`
    pointer-events: auto;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 10px;
    border: 1px solid rgba(226, 192, 68, 0.45);
    background: rgba(18, 20, 26, 0.94);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
    color: #e8e6e1;
    backdrop-filter: blur(6px);
`;

const Avatar = styled.img`
    width: 36px;
    height: 36px;
    border-radius: 50%;
    object-fit: cover;
    flex: 0 0 auto;
    border: 1px solid rgba(226, 192, 68, 0.4);
`;

const Body = styled.p`
    margin: 0;
    flex: 1;
    min-width: 0;
    font-size: 14px;
    line-height: 1.4;
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
`;

const Close = styled.button`
    appearance: none;
    flex: 0 0 auto;
    margin: -4px -4px 0 0;
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: rgba(232, 230, 225, 0.7);
    font-size: 22px;
    line-height: 1;
    cursor: pointer;

    &:hover {
        color: #fff;
        background: rgba(255, 255, 255, 0.08);
    }
`;
