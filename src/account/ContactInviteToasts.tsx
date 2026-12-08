import React, { useCallback, useEffect, useRef, useState } from 'react';
import styled, { css } from 'styled-components';
import { listContacts, type ContactPublic } from './api';
import {
    loadContactWatchState,
    saveContactWatchState,
} from './contactWatchStorage';
import { requestOpenContactsOptions } from './openOptions';
import { useAccountSession } from './useAccountSession';
import { avatarPathForId } from '../session/playerProfile';
import { useUiMessages } from '../i18n/ui/useUiMessages';

const POLL_MS = 10_000;
const EXIT_MS = 280;

/** Classe CSS pour styler le nom du contact dans le toaster. */
export const CONTACT_TOAST_NAME_CLASS = 'contact-toast-name';

type ToastItem = {
    id: string;
    kind: 'incoming' | 'accepted';
    contact: ContactPublic;
};

type VisibleToast = ToastItem & {
    phase: 'enter' | 'shown' | 'exit';
};

function contactName(contact: ContactPublic, unnamed: string): string {
    return contact.displayName.trim() || unnamed;
}

/** Remplace `{name}` par un `<span class="contact-toast-name">`. */
function withContactName(template: string, name: string): React.ReactNode {
    const parts = template.split('{name}');
    if (parts.length < 2) return template;
    return (
        <>
            {parts.map((part, index) => (
                <React.Fragment key={index}>
                    {part}
                    {index < parts.length - 1 ? (
                        <span className={CONTACT_TOAST_NAME_CLASS}>{name}</span>
                    ) : null}
                </React.Fragment>
            ))}
        </>
    );
}

/**
 * Toasters persistants (sans auto-fermeture) pour demandes d’ami reçues
 * et acceptations — visibles dès qu’un compte est connecté.
 */
export const ContactInviteToasts: React.FC = () => {
    const account = useAccountSession();
    const { options } = useUiMessages();
    const copy = options.account.contactsPanel;
    const [toasts, setToasts] = useState<VisibleToast[]>([]);
    const exitTimers = useRef<Map<string, number>>(new Map());

    const persistDismiss = useCallback(
        (toast: ToastItem) => {
            const userId = account.user?.id;
            if (!userId) return;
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
        },
        [account.user?.id]
    );

    const dismiss = useCallback(
        (toast: ToastItem) => {
            persistDismiss(toast);
            setToasts((prev) =>
                prev.map((t) =>
                    t.id === toast.id ? { ...t, phase: 'exit' } : t
                )
            );
            const existing = exitTimers.current.get(toast.id);
            if (existing) window.clearTimeout(existing);
            const timer = window.setTimeout(() => {
                exitTimers.current.delete(toast.id);
                setToasts((prev) => prev.filter((t) => t.id !== toast.id));
            }, EXIT_MS);
            exitTimers.current.set(toast.id, timer);
        },
        [persistDismiss]
    );

    useEffect(() => {
        return () => {
            for (const timer of exitTimers.current.values()) {
                window.clearTimeout(timer);
            }
            exitTimers.current.clear();
        };
    }, []);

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

            const desired: ToastItem[] = [];

            for (const contact of list.pendingIncoming) {
                if (state.dismissedIncoming.includes(contact.id)) continue;
                desired.push({
                    id: `incoming:${contact.id}`,
                    kind: 'incoming',
                    contact,
                });
            }

            for (const id of state.pendingAcceptedNotices) {
                if (state.notifiedAccepted.includes(id)) continue;
                const contact = acceptedById.get(id);
                if (!contact) continue;
                desired.push({
                    id: `accepted:${contact.id}`,
                    kind: 'accepted',
                    contact,
                });
            }

            const desiredIds = new Set(desired.map((t) => t.id));

            setToasts((prev) => {
                const next: VisibleToast[] = [];
                const prevById = new Map(prev.map((t) => [t.id, t]));

                for (const item of desired) {
                    const existing = prevById.get(item.id);
                    if (existing) {
                        // Ne pas réanimer un toast en cours de sortie.
                        if (existing.phase === 'exit') {
                            next.push(existing);
                        } else {
                            next.push({
                                ...existing,
                                contact: item.contact,
                                phase:
                                    existing.phase === 'enter'
                                        ? 'enter'
                                        : 'shown',
                            });
                        }
                    } else {
                        next.push({ ...item, phase: 'enter' });
                    }
                }

                // Garder les sorties en cours même si le poll ne les veut plus.
                for (const t of prev) {
                    if (t.phase === 'exit' && !desiredIds.has(t.id)) {
                        next.push(t);
                    }
                }

                return next;
            });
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

    // enter → shown après le premier frame (pour déclencher la transition CSS).
    useEffect(() => {
        const entering = toasts.filter((t) => t.phase === 'enter');
        if (entering.length === 0) return;
        const raf = window.requestAnimationFrame(() => {
            setToasts((prev) =>
                prev.map((t) =>
                    t.phase === 'enter' ? { ...t, phase: 'shown' } : t
                )
            );
        });
        return () => window.cancelAnimationFrame(raf);
    }, [toasts]);

    if (toasts.length === 0) return null;

    return (
        <Stack role="region" aria-label={copy.title}>
            {toasts.map((toast) => {
                const name = contactName(toast.contact, copy.unnamed);
                const template =
                    toast.kind === 'incoming'
                        ? copy.inviteReceived
                        : copy.inviteAccepted;
                return (
                    <Card key={toast.id} $phase={toast.phase}>
                        <Avatar
                            src={`/${avatarPathForId(toast.contact.avatarId)}`}
                            alt=""
                        />
                        <TextCol>
                            <Body>{withContactName(template, name)}</Body>
                            <ManageLink
                                type="button"
                                onClick={() => {
                                    dismiss(toast);
                                    requestOpenContactsOptions();
                                }}
                            >
                                {copy.manageListLink}
                            </ManageLink>
                        </TextCol>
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
    overflow: visible;
`;

const Card = styled.div<{ $phase: VisibleToast['phase'] }>`
    pointer-events: ${(p) => (p.$phase === 'exit' ? 'none' : 'auto')};
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 14px;
    border-radius: 10px;
    border: 1px solid rgba(226, 192, 68, 0.45);
    background: rgba(18, 20, 26, 0.3);
    box-shadow: rgba(0, 0, 0, 1) 0px 10px 28px;
    color: rgb(232, 230, 225);
    backdrop-filter: blur(6px);
    transition:
        transform ${EXIT_MS}ms ease,
        opacity ${EXIT_MS}ms ease;
    ${(p) =>
        p.$phase === 'enter' || p.$phase === 'exit'
            ? css`
                  transform: translateX(120%);
                  opacity: 0;
              `
            : css`
                  transform: translateX(0);
                  opacity: 1;
              `}
`;

const Avatar = styled.img`
    width: 36px;
    height: 36px;
    border-radius: 50%;
    object-fit: cover;
    flex: 0 0 auto;
    border: 1px solid rgba(226, 192, 68, 0.4);
`;

const TextCol = styled.div`
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    min-width: 0;
`;

const Body = styled.p`
    margin: 0;
    font-size: 14px;
    line-height: 1.4;

    span {
        font-family: 'DecipherTitle';
    }
`;

const ManageLink = styled.button`
    appearance: none;
    align-self: flex-start;
    margin: 0;
    padding: 0;
    border: none;
    background: none;
    color: rgba(226, 192, 68, 0.95);
    font: inherit;
    font-size: 12px;
    line-height: 1.35;
    text-decoration: underline;
    text-underline-offset: 2px;
    cursor: pointer;
    text-align: left;

    &:hover {
        color: #e2c044;
    }
`;

const Close = styled.button`
    align-self: flex-start;
    appearance: none;
    flex: 0 0 auto;
    margin: -10px -10px 0 0;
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
