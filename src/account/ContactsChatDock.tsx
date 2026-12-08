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
                    {onlineCount > 0 && (
                        <OnlineDot
                            title={copy.onlineCountAria.replace(
                                '{n}',
                                String(onlineCount)
                            )}
                        >
                            {onlineCount}
                        </OnlineDot>
                    )}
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
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
            <path
                fill="currentColor"
                d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5s-3 1.34-3 3 1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5C15 14.17 10.33 13 8 13zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"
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
