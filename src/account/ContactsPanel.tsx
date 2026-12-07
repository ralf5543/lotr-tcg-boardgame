import React, { useCallback, useEffect, useState } from 'react';
import {
    acceptContact,
    declineContact,
    listContacts,
    removeContact,
    requestContact,
    type ContactPublic,
    type ContactsList,
} from './api';
import {
    loadContactWatchState,
    saveContactWatchState,
} from './contactWatchStorage';
import { useAccountSession } from './useAccountSession';
import { avatarPathForId } from '../session/playerProfile';
import type { UiMessages } from '../i18n/ui/messages';

type PanelCopy = UiMessages['options']['account']['contactsPanel'];

export type ContactsPanelChrome = {
    FieldGroup: React.ElementType;
    Field: React.ElementType;
    Label: React.ElementType;
    TextInput: React.ElementType;
    Hint: React.ElementType;
    GhostButton: React.ElementType;
    SectionTitle: React.ElementType;
};

type ContactsPanelProps = {
    copy: PanelCopy;
    chrome: ContactsPanelChrome;
    onBack: () => void;
};

function formatContactError(code: string | undefined, errors: PanelCopy['errors']): string {
    if (!code) return errors.UNKNOWN;
    if (code in errors) {
        return errors[code as keyof PanelCopy['errors']];
    }
    return errors.UNKNOWN;
}

function contactLabel(contact: ContactPublic, unnamed: string): string {
    const name = contact.displayName.trim();
    return name || unnamed;
}

export const ContactsPanel: React.FC<ContactsPanelProps> = ({
    copy,
    chrome,
    onBack,
}) => {
    const {
        FieldGroup,
        Field,
        Label,
        TextInput,
        Hint,
        GhostButton,
        SectionTitle,
    } = chrome;
    const account = useAccountSession();

    const [list, setList] = useState<ContactsList>({
        accepted: [],
        pendingIncoming: [],
        pendingOutgoing: [],
    });
    const [email, setEmail] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
        const next = await listContacts();
        setList(next);
        setLoading(false);
    }, []);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    const run = async (action: () => Promise<void>) => {
        if (busy) return;
        setBusy(true);
        setError(null);
        try {
            await action();
            await refresh();
        } finally {
            setBusy(false);
        }
    };

    const submitAdd = () => {
        void run(async () => {
            const result = await requestContact(email);
            if (!result.ok) {
                setError(formatContactError(result.error, copy.errors));
                return;
            }
            // Pour le toaster d’acceptation : mémoriser la demande tout de suite
            // (évite de rater l’acceptation avant le prochain poll).
            const userId = account.user?.id;
            if (userId) {
                const watch = loadContactWatchState(userId);
                if (!watch.knownOutgoing.includes(result.contact.id)) {
                    watch.knownOutgoing = [
                        ...watch.knownOutgoing,
                        result.contact.id,
                    ];
                    watch.seeded = true;
                    saveContactWatchState(userId, watch);
                }
            }
            setEmail('');
        });
    };

    const isEmpty =
        !loading &&
        list.accepted.length === 0 &&
        list.pendingIncoming.length === 0 &&
        list.pendingOutgoing.length === 0;

    return (
        <FieldGroup>
            <GhostButton type="button" onClick={onBack} disabled={busy}>
                ← {copy.back}
            </GhostButton>
            <SectionTitle>{copy.title}</SectionTitle>

            <Field>
                <Label htmlFor="contacts-add-email">{copy.addLabel}</Label>
                <TextInput
                    id="contacts-add-email"
                    type="email"
                    value={email}
                    autoComplete="email"
                    placeholder={copy.addPlaceholder}
                    disabled={busy}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                        setError(null);
                        setEmail(event.target.value);
                    }}
                    onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
                        if (event.key === 'Enter') {
                            event.preventDefault();
                            submitAdd();
                        }
                    }}
                />
            </Field>
            <GhostButton
                type="button"
                disabled={busy || !email.trim()}
                onClick={submitAdd}
            >
                {copy.addSubmit}
            </GhostButton>
            {error && (
                <Hint style={{ color: '#ff8f8f' }}>{error}</Hint>
            )}

            {isEmpty && <Hint>{copy.empty}</Hint>}

            {list.pendingIncoming.length > 0 && (
                <>
                    <SectionTitle>{copy.incomingTitle}</SectionTitle>
                    <ContactRows
                        contacts={list.pendingIncoming}
                        unnamed={copy.unnamed}
                        actions={(contact) => (
                            <>
                                <GhostButton
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                        void run(async () => {
                                            const result = await acceptContact(
                                                contact.id
                                            );
                                            if (!result.ok) {
                                                setError(
                                                    formatContactError(
                                                        result.error,
                                                        copy.errors
                                                    )
                                                );
                                            }
                                        });
                                    }}
                                >
                                    {copy.accept}
                                </GhostButton>
                                <GhostButton
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                        void run(async () => {
                                            const result = await declineContact(
                                                contact.id
                                            );
                                            if (!result.ok) {
                                                setError(
                                                    formatContactError(
                                                        result.error,
                                                        copy.errors
                                                    )
                                                );
                                            }
                                        });
                                    }}
                                >
                                    {copy.decline}
                                </GhostButton>
                            </>
                        )}
                    />
                </>
            )}

            {list.pendingOutgoing.length > 0 && (
                <>
                    <SectionTitle>{copy.outgoingTitle}</SectionTitle>
                    <ContactRows
                        contacts={list.pendingOutgoing}
                        unnamed={copy.unnamed}
                        actions={(contact) => (
                            <GhostButton
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                    void run(async () => {
                                        const result = await declineContact(
                                            contact.id
                                        );
                                        if (!result.ok) {
                                            setError(
                                                formatContactError(
                                                    result.error,
                                                    copy.errors
                                                )
                                            );
                                        }
                                    });
                                }}
                            >
                                {copy.cancelRequest}
                            </GhostButton>
                        )}
                    />
                </>
            )}

            {list.accepted.length > 0 && (
                <>
                    <SectionTitle>{copy.acceptedTitle}</SectionTitle>
                    <ContactRows
                        contacts={list.accepted}
                        unnamed={copy.unnamed}
                        actions={(contact) => (
                            <GhostButton
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                    void run(async () => {
                                        const result = await removeContact(
                                            contact.id
                                        );
                                        if (!result.ok) {
                                            setError(
                                                formatContactError(
                                                    result.error,
                                                    copy.errors
                                                )
                                            );
                                        }
                                    });
                                }}
                            >
                                {copy.remove}
                            </GhostButton>
                        )}
                    />
                </>
            )}
        </FieldGroup>
    );
};

function ContactRows({
    contacts,
    unnamed,
    actions,
}: {
    contacts: ContactPublic[];
    unnamed: string;
    actions: (contact: ContactPublic) => React.ReactNode;
}) {
    return (
        <ul
            style={{
                listStyle: 'none',
                margin: 0,
                padding: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
            }}
        >
            {contacts.map((contact) => (
                <li
                    key={contact.id}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 8,
                        border: '1px solid #444',
                        background: '#21262d',
                    }}
                >
                    <img
                        src={`/${avatarPathForId(contact.avatarId)}`}
                        alt=""
                        width={36}
                        height={36}
                        style={{
                            borderRadius: '50%',
                            objectFit: 'cover',
                            flexShrink: 0,
                        }}
                    />
                    <span
                        style={{
                            flex: 1,
                            fontSize: 14,
                            fontWeight: 600,
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {contactLabel(contact, unnamed)}
                    </span>
                    <span
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 6,
                            justifyContent: 'flex-end',
                        }}
                    >
                        {actions(contact)}
                    </span>
                </li>
            ))}
        </ul>
    );
}
