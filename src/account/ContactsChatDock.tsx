import React, { useCallback, useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import {
    listContacts,
    listMessages,
    markMessagesRead,
    sendMessage,
    type ContactPublic,
    type DirectMessage,
} from './api';
import {
    appendMockMessage,
    CONTACTS_CHAT_MOCK_EVENT,
    getMockContacts,
    getMockMessages,
    getMockTotalUnread,
    isContactsChatMockEnabled,
    markMockThreadRead,
    MOCK_SELF_ID,
    resetMockContactsState,
} from './contactsChatMock';
import { useAccountSession } from './useAccountSession';
import { avatarPathForId } from '../session/playerProfile';
import { useUiMessages } from '../i18n/ui/useUiMessages';

const POLL_MS = 8_000;

function contactLabel(contact: ContactPublic, unnamed: string): string {
    return contact.displayName.trim() || unnamed;
}

/** FAB contacts + liste + fenêtre de discussion (comptes connectés, ou mock DEV). */
export const ContactsChatDock: React.FC = () => {
    const account = useAccountSession();
    const { contactsChat: copy, options } = useUiMessages();
    const unnamed = options.account.contactsPanel.unnamed;

    const [mockOn, setMockOn] = useState(() => isContactsChatMockEnabled());
    const [contacts, setContacts] = useState<ContactPublic[]>([]);
    const [totalUnread, setTotalUnread] = useState(0);
    const [listOpen, setListOpen] = useState(false);
    const [chatContact, setChatContact] = useState<ContactPublic | null>(null);
    const [messages, setMessages] = useState<DirectMessage[]>([]);
    const [draft, setDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const feedRef = useRef<HTMLDivElement>(null);
    const selfId = mockOn ? MOCK_SELF_ID : account.user?.id;

    useEffect(() => {
        if (!import.meta.env.DEV) return;
        const sync = () => setMockOn(isContactsChatMockEnabled());
        window.addEventListener(CONTACTS_CHAT_MOCK_EVENT, sync);
        return () => window.removeEventListener(CONTACTS_CHAT_MOCK_EVENT, sync);
    }, []);

    const refreshMockContacts = useCallback(() => {
        const list = getMockContacts();
        setContacts(list);
        setTotalUnread(getMockTotalUnread(list));
        setChatContact((prev) => {
            if (!prev) return null;
            return list.find((c) => c.id === prev.id) ?? prev;
        });
        return list;
    }, []);

    const refreshContacts = useCallback(async () => {
        const list = await listContacts();
        setContacts(list.accepted);
        setTotalUnread(list.totalUnread);
        setChatContact((prev) => {
            if (!prev) return null;
            return list.accepted.find((c) => c.id === prev.id) ?? prev;
        });
    }, []);

    const refreshMessages = useCallback(
        async (otherId: string) => {
            if (mockOn) {
                setMessages(getMockMessages(otherId));
                const list = markMockThreadRead(otherId);
                setContacts(list);
                setTotalUnread(getMockTotalUnread(list));
                return;
            }
            const msgs = await listMessages(otherId);
            setMessages(msgs);
            await markMessagesRead(otherId);
            await refreshContacts();
        },
        [mockOn, refreshContacts]
    );

    useEffect(() => {
        if (!mockOn) return;
        resetMockContactsState();
        const list = refreshMockContacts();
        setListOpen(true);
        setDraft('');
        // Garde les badges non lus pour le style ; on ne marque lu qu’au clic chat.
        const firstWithMail =
            list.find((c) => (c.unreadCount ?? 0) > 0) ?? list[0] ?? null;
        if (firstWithMail) {
            setChatContact(firstWithMail);
            setMessages(getMockMessages(firstWithMail.id));
        } else {
            setChatContact(null);
            setMessages([]);
        }
    }, [mockOn, refreshMockContacts]);

    useEffect(() => {
        if (mockOn) return;
        if (!account.user || account.loading) {
            setContacts([]);
            setTotalUnread(0);
            setListOpen(false);
            setChatContact(null);
            setMessages([]);
            return;
        }
        let cancelled = false;
        const tick = async () => {
            if (cancelled) return;
            await refreshContacts();
            if (cancelled) return;
            if (chatContact) {
                await refreshMessages(chatContact.id);
            }
        };
        void tick();
        const timer = window.setInterval(() => {
            void tick();
        }, POLL_MS);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [
        mockOn,
        account.user,
        account.loading,
        chatContact?.id,
        refreshContacts,
        refreshMessages,
    ]);

    useEffect(() => {
        const el = feedRef.current;
        if (!el) return;
        el.scrollTop = el.scrollHeight;
    }, [messages, chatContact?.id]);

    if (!mockOn && (!account.user || account.loading)) return null;

    const onlineCount = contacts.filter((c) => c.online).length;

    const closeList = () => {
        setListOpen(false);
        setChatContact(null);
        setMessages([]);
        setDraft('');
    };

    const openChat = async (contact: ContactPublic) => {
        setChatContact(contact);
        setListOpen(true);
        setDraft('');
        setBusy(true);
        try {
            await refreshMessages(contact.id);
        } finally {
            setBusy(false);
        }
    };

    const submit = async () => {
        if (!chatContact || busy) return;
        const text = draft.trim();
        if (!text) return;
        setBusy(true);
        try {
            if (mockOn) {
                appendMockMessage(chatContact.id, text);
                setDraft('');
                setMessages(getMockMessages(chatContact.id));
                return;
            }
            const res = await sendMessage(chatContact.id, text);
            if (res.ok) {
                setDraft('');
                await refreshMessages(chatContact.id);
            }
        } finally {
            setBusy(false);
        }
    };

    return (
        <Root>
            {listOpen && (
                <ListPanel>
                    <ListHeader>
                        <ListTitle>{copy.listTitle}</ListTitle>
                        <IconButton
                            type="button"
                            aria-label={copy.closeList}
                            onClick={closeList}
                        >
                            ×
                        </IconButton>
                    </ListHeader>
                    {contacts.length === 0 ? (
                        <Empty>{copy.listEmpty}</Empty>
                    ) : (
                        <List>
                            {contacts.map((contact) => {
                                const name = contactLabel(contact, unnamed);
                                const unread = contact.unreadCount ?? 0;
                                const offline = !contact.online;
                                return (
                                    <Row
                                        key={contact.id}
                                        $offline={offline}
                                    >
                                        <RowAvatar
                                            src={`/${avatarPathForId(contact.avatarId)}`}
                                            alt=""
                                            $offline={offline}
                                        />
                                        <RowMeta>
                                            <RowName>{name}</RowName>
                                            <RowStatus>
                                                {contact.online
                                                    ? copy.online
                                                    : copy.offline}
                                            </RowStatus>
                                        </RowMeta>
                                        <ChatIconButton
                                            type="button"
                                            aria-label={copy.openChatAria.replace(
                                                '{name}',
                                                name
                                            )}
                                            onClick={() => {
                                                void openChat(contact);
                                            }}
                                        >
                                            <ChatBubbleIcon />
                                            {unread > 0 && (
                                                <MiniBadge>{unread}</MiniBadge>
                                            )}
                                        </ChatIconButton>
                                    </Row>
                                );
                            })}
                        </List>
                    )}
                </ListPanel>
            )}

            {listOpen && chatContact && (
                <ChatPanel>
                    <ChatHeader>
                        <ChatTitle>
                            {copy.chatWith.replace(
                                '{name}',
                                contactLabel(chatContact, unnamed)
                            )}
                        </ChatTitle>
                        <IconButton
                            type="button"
                            aria-label={copy.closeChat}
                            onClick={() => {
                                setChatContact(null);
                                setMessages([]);
                                setDraft('');
                            }}
                        >
                            ×
                        </IconButton>
                    </ChatHeader>
                    <Feed ref={feedRef}>
                        {messages.map((m) => {
                            const mine = m.senderId === selfId;
                            return (
                                <Bubble key={m.id} $mine={mine}>
                                    {m.body}
                                </Bubble>
                            );
                        })}
                    </Feed>
                    <Composer
                        onSubmit={(event) => {
                            event.preventDefault();
                            void submit();
                        }}
                    >
                        <ComposerInput
                            value={draft}
                            disabled={busy}
                            placeholder={copy.placeholder}
                            maxLength={1000}
                            onChange={(event) =>
                                setDraft(event.target.value)
                            }
                        />
                        <SendButton
                            type="submit"
                            disabled={busy || !draft.trim()}
                        >
                            {copy.send}
                        </SendButton>
                    </Composer>
                </ChatPanel>
            )}

            <FabRow>
                <Fab
                    type="button"
                    aria-label={copy.fabAria}
                    aria-expanded={listOpen}
                    onClick={() => {
                        if (listOpen) closeList();
                        else setListOpen(true);
                    }}
                >
                    <CommunityIcon />
                    <OnlineDot
                        title={copy.onlineCountAria.replace(
                            '{n}',
                            String(onlineCount)
                        )}
                    >
                        {onlineCount}
                    </OnlineDot>
                    {totalUnread > 0 && (
                        <SideBadge
                            aria-label={copy.unreadBadgeAria.replace(
                                '{n}',
                                String(totalUnread)
                            )}
                        >
                            <ChatBubbleIcon />
                            <span>{totalUnread}</span>
                        </SideBadge>
                    )}
                </Fab>
            </FabRow>
        </Root>
    );
};

function CommunityIcon() {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            xmlSpace="preserve"
            viewBox="0 0 918.172 483.71"
            aria-hidden
        >
            <defs>
                <path
                    id="contactsFabSauron"
                    d="M183.188 20.107c-19.58 65.304-41.643 129.72-30.362 186.127l.352 1.766-16.03 80.148 15.366 92.19L234.17 488.36l12.03-83.46L224 416c-16-32-16-64 0-80l-48-16v-64c10.394 10.394 34.29 27.534 54.146 38.273l-15.564-54.478.69-2.072-31.51-9.002-.575-208.613zM329 22.81v205.694l-32.27 9.22.688 2.07-15.564 54.48C301.71 283.533 325.606 266.393 336 256v64l-48 16c16 16 16 48 0 80l-22.21-11.104 12.048 84.32 81.644-108.86 15.37-92.208L358.822 208l.352-1.766C370.278 150.712 348.196 87.226 329 22.81m-73 49.75-7 56v64.9l-15.582 46.745L256 319.238l22.582-79.033L263 193.46v-64.9zm25 110.89v7.09l10.03 30.09 19.97-5.704v-17.322c-12.287-6.115-21.97-10.802-30-14.153zm-50 .005c-7.888 3.29-17.36 7.866-29.324 13.815l.05 17.863 19.243 5.498L231 190.54ZM192 288v16l32 16zm128 0-32 32 32-16zM25.97 372.31c-4.88 23.452-7.363 47.226-4 72.872 10.904-5.418 22.286-8.96 33.968-10.907-12.438-17.27-22.396-38.742-29.97-61.966Zm460.01 0c-7.575 23.223-17.532 44.695-29.97 61.965 11.68 1.947 23.063 5.49 33.97 10.907 3.36-25.646.877-49.42-4-72.873zm-396.01 9.833c-3.055 14.682-5.173 29.488-5.51 44.8 5.497-4.264 11.312-8.804 18.14-12.713-4.768-10.11-8.98-20.89-12.63-32.087m332.01 0c-3.653 11.196-7.865 21.977-12.632 32.087 6.828 3.91 12.642 8.45 18.138 12.713-.336-15.312-2.453-30.118-5.507-44.8zm-290.37 41.654c-7.614.14-13.588 2.403-19.616 5.793-5.165 2.904-10.355 6.87-15.77 11.033l106.108 63.19-63.082-79.325c-2.088-.296-4.228-.656-6.094-.69q-.784-.015-1.545 0zm247.183 0c-1.866.035-4.007.394-6.096.69l-63.084 79.33 106.112-63.194c-5.415-4.163-10.607-8.13-15.772-11.033-6.43-3.616-12.796-5.95-21.16-5.793m-301.2 26.69c-21.304.15-40.785 5.3-58.886 17.447l4.56 19.586 132.567 9.953-60.994-36.627.115-.03-8.922-5.312.008.058zm356.764 0-8.45 5.077.007-.06-8.922 5.312.117.03-60.997 36.63 132.57-9.956 4.557-19.586c-18.1-12.148-37.58-17.298-58.883-17.446z"
                />
            </defs>
            <use
                fill="currentColor"
                href="#contactsFabSauron"
                xlinkHref="#contactsFabSauron"
                style={{ display: 'inline' }}
                transform="translate(206.683 -20.107)"
            />
            <path
                fill="white"
                d="M188.504 112.857C106.679 170.202 63.128 234.993 58.01 300.383l92.154 54.123-55.139-56.092c3.663-46.824 34.847-93.22 93.44-134.283 58.593 41.06 89.593 87.572 93.256 134.392l-27.184 27.582c2.243.482 4.71 2.105 7.45 5.133.496-.223.598-.286.898-.43 1.236-.51 2.435-1.116 3.707-1.529 3.262-1.06 5.219-1.675 6.642-2.113l45.5-26.633c-5.114-65.385-48.404-130.33-130.23-187.676M151.73 257.875c-7.276 0-14.468 5.39-21.097 13.498 13.207 15.957 29.008 16.098 42.191 0-6.682-8.27-13.746-13.501-21.094-13.498m70.483 0c-7.275 0-14.467 5.39-21.096 13.498 13.208 15.957 29.011 16.098 42.195 0-6.683-8.27-13.751-13.501-21.1-13.498m50.547 69.57c-.54.172-.732.27-1.233.41-.181.052.36-.112.541-.167.2-.063.414-.134.618-.2zm-205.016 3.74-1.89 1.758q-.01-.045-.02-.09l-.13.231L0 394.258c11.167 29.616 16.723 59.23 19.27 88.844 6.06-1.255 12.655-1.88 19.271-1.848.068 0 .137.005.205.006 1.66-.011 3.319.028 4.97.098-.333-5.905-.601-11.835-.712-17.801 9.11 6.8 20.806 11.918 34.937 14.744-11.63-10.79-17.805-24.947-15.8-39.158 15.38 7.1 32.653 9.093 50.66 4.611-18.75-8-34.939-23.658-43.059-43.756 26.933 14.15 55.292 18.642 79.36 9.774-36.237-8.91-74.075-37.57-82.897-75.346a196 196 0 0 1 1.541-3.24zM734.656 111.396c-81.824 57.345-125.376 122.136-130.494 187.526l50.977 29.94c1.607-4.407 3.51-8.394 5.67-11.938l-19.631-19.97c3.663-46.825 34.846-93.221 93.44-134.284 58.592 41.06 89.594 87.573 93.257 134.393l-55.15 55.957 92.162-53.948c-5.114-65.384-48.404-130.33-130.229-187.676Zm-36.773 145.018c-7.276 0-14.467 5.39-21.096 13.498 13.207 15.957 29.007 16.098 42.19 0-6.682-8.27-13.746-13.499-21.094-13.496zm70.484 0c-7.275 0-14.467 5.39-21.096 13.498 13.208 15.957 29.01 16.098 42.194 0-6.683-8.27-13.75-13.499-21.098-13.496zm82.065 73.315c.3.618.589 1.243.884 1.865l-.111-.203c-8.12 38.556-46.53 67.887-83.27 76.92 25.593 9.43 56.037 3.752 84.46-12.58-7.7 21.446-24.525 38.192-44.141 46.562 16.47 4.1 32.326 2.785 46.682-2.9 1.297 13.63-4.84 27.088-16.002 37.445 14.82-2.964 26.97-8.446 36.257-15.748-.054 3.322-.21 6.621-.336 9.928.277-.08.544-.177.823-.252 3.909-1.114 7.94-1.563 11.974-1.858 1.04-.058 2.08-.09 3.12-.119q2.139-.058 4.214-.047 2.656.014 5.205.135c2.979-25.36 8.419-50.72 17.98-76.082z"
            />
        </svg>
    );
}

function ChatBubbleIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
            <path
                fill="currentColor"
                d="M20 2H4c-1.1 0-2 .9-2 2v18l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm0 14H5.17L4 17.17V4h16v12z"
            />
        </svg>
    );
}

const DOCK_PAD = 18;
const FAB_SIZE = 52;
const LIST_WIDTH = 300;
const PANEL_GAP = 10;

const Root = styled.div`
    position: fixed;
    z-index: 11900;
    left: ${DOCK_PAD}px;
    bottom: ${DOCK_PAD}px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: ${PANEL_GAP}px;
    pointer-events: none;
`;

const FabRow = styled.div`
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: 8px;
`;

const Fab = styled.button`
    appearance: none;
    position: relative;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    border: 1px solid rgba(226, 192, 68, 0.55);
    background: rgba(18, 20, 26, 0.92);
    color: #e2c044;
    display: grid;
    place-items: center;
    cursor: pointer;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);

    &:hover {
        border-color: rgba(226, 192, 68, 0.85);
        background: rgba(30, 34, 42, 0.96);
    }

        & > svg {
            width: 75%;
            margin-block-start: -19px;
        }
`;

const OnlineDot = styled.span`
    position: absolute;
    inset-block-end: 5px;
    min-width: 18px;
    height: 18px;
    padding: 0px 4px;
    border-radius: 999px;
    background: transparent;
    color: rgb(226, 192, 68);
    font-size: 18px;
    font-weight: 700;
    line-height: 18px;
    text-align: center;
`;

const SideBadge = styled.span`
    position: absolute;
    inset-inline-start: 100%;
    inset-block-end: 100%;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: #e8e6e1;
    font-size: 12px;
    font-weight: 700;
    width: 30px;
    height: 30px;
    margin-inline-start: 2px;
    margin-block-end: -11px;

    span {
        position: absolute;
        inset-block-start: 6px;
        inset-inline-start: 50%;
        transform: translate(-50%, 0);
        margin-block-end: -10px;
    }

    svg {
        width: 100%;
        height: 100%;
    }
`;

const ListPanel = styled.div`
    pointer-events: auto;
    width: min(28vw, ${LIST_WIDTH}px);
    height: min(72vh, 720px);
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    border: 1px solid rgba(226, 192, 68, 0.4);
    background: rgba(18, 20, 26, 0.94);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5);
    overflow: hidden;
    color: #e8e6e1;
`;

const ListHeader = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
`;

const ListTitle = styled.strong`
    font-size: 13px;
`;

const IconButton = styled.button`
    appearance: none;
    width: 28px;
    height: 28px;
    border: none;
    border-radius: 6px;
    background: transparent;
    color: rgba(232, 230, 225, 0.7);
    font-size: 20px;
    line-height: 1;
    cursor: pointer;

    &:hover {
        color: #fff;
        background: rgba(255, 255, 255, 0.08);
    }
`;

const Empty = styled.p`
    margin: 0;
    padding: 14px 12px;
    font-size: 13px;
    opacity: 0.7;
`;

const List = styled.ul`
    list-style: none;
    margin: 0;
    padding: 6px;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
`;

const Row = styled.li<{ $offline: boolean }>`
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px;
    border-radius: 8px;
    opacity: ${(p) => (p.$offline ? 0.55 : 1)};

    &:hover {
        background: rgba(255, 255, 255, 0.05);
    }
`;

const RowAvatar = styled.img<{ $offline: boolean }>`
    width: 32px;
    height: 32px;
    border-radius: 50%;
    object-fit: cover;
    flex: 0 0 auto;
    filter: ${(p) => (p.$offline ? 'grayscale(0.85)' : 'none')};
    border: 1px solid rgba(226, 192, 68, 0.35);
`;

const RowMeta = styled.div`
    flex: 1;
    min-width: 0;
`;

const RowName = styled.div`
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
`;

const RowStatus = styled.div`
    font-size: 11px;
    opacity: 0.65;
`;

const ChatIconButton = styled.button`
    appearance: none;
    position: relative;
    width: 34px;
    height: 34px;
    border-radius: 50%;
    border: 1px solid rgba(226, 192, 68, 0.35);
    background: rgba(0, 0, 0, 0.25);
    color: #e2c044;
    display: grid;
    place-items: center;
    cursor: pointer;

    &:hover {
        border-color: rgba(226, 192, 68, 0.7);
    }
`;

const MiniBadge = styled.span`
    position: absolute;
    right: -4px;
    top: -4px;
    min-width: 16px;
    height: 16px;
    padding: 0 3px;
    border-radius: 999px;
    background: #e23b3b;
    color: #fff;
    font-size: 10px;
    font-weight: 700;
    line-height: 16px;
    text-align: center;
`;

const chatFont = `'Helvetica Neue', Helvetica, Arial, sans-serif`;

const ChatPanel = styled.div`
    pointer-events: auto;
    /* Liste figée au-dessus du FAB ; le chat s’ouvre à sa droite sans la déplacer. */
    position: fixed;
    z-index: 11900;
    left: calc(${DOCK_PAD}px + min(28vw, ${LIST_WIDTH}px) + ${PANEL_GAP}px);
    right: ${DOCK_PAD}px;
    bottom: ${DOCK_PAD + FAB_SIZE + PANEL_GAP}px;
    height: min(72vh, 720px);
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    border: 1px solid rgba(226, 192, 68, 0.4);
    background: rgba(18, 20, 26, 0.96);
    box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
    overflow: hidden;
    color: #e8e6e1;
    font-family: ${chatFont};
`;

const ChatHeader = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 12px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    font-family: ${chatFont};
`;

const ChatTitle = styled.strong`
    font-size: 14px;
    font-weight: 600;
    font-family: ${chatFont};
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
`;

const Feed = styled.div`
    flex: 1;
    min-height: 0;
    overflow: auto;
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-family: ${chatFont};
`;

const Bubble = styled.div<{ $mine: boolean }>`
    align-self: ${(p) => (p.$mine ? 'flex-end' : 'flex-start')};
    max-width: 75%;
    padding: 8px 12px;
    border-radius: 10px;
    font-size: 14px;
    line-height: 1.4;
    font-family: ${chatFont};
    background: ${(p) =>
        p.$mine ? 'rgba(226, 192, 68, 0.22)' : 'rgba(255, 255, 255, 0.08)'};
    border: 1px solid
        ${(p) =>
            p.$mine
                ? 'rgba(226, 192, 68, 0.35)'
                : 'rgba(255, 255, 255, 0.1)'};
    word-break: break-word;
`;

const Composer = styled.form`
    display: flex;
    gap: 8px;
    padding: 10px 12px;
    border-top: 1px solid rgba(255, 255, 255, 0.08);
    font-family: ${chatFont};
`;

const ComposerInput = styled.input`
    appearance: none;
    flex: 1;
    min-width: 0;
    padding: 10px 12px;
    border-radius: 8px;
    border: 1px solid rgba(255, 255, 255, 0.18);
    background: rgba(0, 0, 0, 0.35);
    color: #e8e6e1;
    font-family: ${chatFont};
    font-size: 14px;

    &:focus {
        outline: none;
        border-color: rgba(226, 192, 68, 0.55);
    }
`;

const SendButton = styled.button`
    appearance: none;
    padding: 10px 14px;
    border-radius: 8px;
    border: 1px solid rgba(226, 192, 68, 0.45);
    background: rgba(226, 192, 68, 0.15);
    color: #e2c044;
    font-family: ${chatFont};
    font-size: 14px;
    font-weight: 700;
    cursor: pointer;

    &:disabled {
        opacity: 0.45;
        cursor: default;
    }
`;
