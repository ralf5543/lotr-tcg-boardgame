import { useEffect, useState } from 'react';
import { useAccountSession } from '../../../../account/useAccountSession';
import { requestOpenOptions } from '../../../../account/openOptions';
import { listDecks } from '../../../../decks/deckStorage';
import { getGameFormatLabel } from '../../../../decks/formatRules';
import { rememberUsedDeck } from '../../../../decks/playMemory';
import { getStarterDecks } from '../../../../decks/starters';
import type { DeckConfig } from '../../../../decks/types';
import { isDeckCompatibleWithFormat } from '../../../../decks/validateDeck';
import { useUiMessages } from '../../../../i18n/ui/useUiMessages';
import { peekPendingLoadout, stashPendingLoadout } from '../../../../match/pendingLoadout';
import { submitLobbyLoadout } from '../../../../match/submitLobbyLoadout';
import { DeckPickerModal } from '../../../../ui/DeckPickerModal';
import * as S from './styles';

export function LobbyLoadoutActions({
    readyWithLoadout,
    matchFormat,
    lobbyError,
    onError,
}: {
    readyWithLoadout:
        | ((
              deck: DeckConfig,
              profile?: { name?: string; avatar?: string }
          ) => void)
        | undefined;
    matchFormat?: string;
    lobbyError: string | null;
    onError: (error: string | null) => void;
}) {
    const { chrome: c } = useUiMessages();
    const account = useAccountSession();
    const [pickerOpen, setPickerOpen] = useState(false);
    const [customDecks, setCustomDecks] = useState<DeckConfig[]>([]);
    const starters = getStarterDecks();
    const pending = peekPendingLoadout();
    const formatLabel = getGameFormatLabel(matchFormat);
    const incompatible = Boolean(
        matchFormat &&
            pending &&
            !isDeckCompatibleWithFormat(pending, matchFormat)
    );

    useEffect(() => {
        if (!account.user) return;
        let cancelled = false;
        void listDecks()
            .then((list) => {
                if (!cancelled) setCustomDecks(list);
            })
            .catch(() => {
                if (!cancelled) setCustomDecks([]);
            });
        return () => {
            cancelled = true;
        };
    }, [account.user]);

    const visibleCustomDecks = account.user ? customDecks : [];

    const confirm = async () => {
        const result = await submitLobbyLoadout(
            readyWithLoadout,
            matchFormat
        );
        if (!result.ok) {
            onError(
                result.code === 'FORMAT'
                    ? c.toast.lobbyFormatMismatch(formatLabel)
                    : result.error
            );
            return;
        }
        onError(null);
    };

    return (
        <>
            {(incompatible || lobbyError) && (
                <p style={{ color: '#ff8f8f', margin: '8px 0 0' }}>
                    {incompatible
                        ? c.toast.lobbyFormatMismatch(formatLabel)
                        : lobbyError}
                </p>
            )}
            <div
                style={{
                    display: 'flex',
                    gap: '8px',
                    marginTop: '12px',
                    flexWrap: 'wrap',
                }}
            >
                <S.ActionButton
                    $variant="choice"
                    onClick={() => setPickerOpen(true)}
                >
                    {c.toast.lobbySelectDeck}
                </S.ActionButton>
                {!incompatible && (
                    <S.ActionButton
                        $variant="choice"
                        onClick={() => {
                            void confirm();
                        }}
                    >
                        {c.toast.lobbyConfirmDeck}
                    </S.ActionButton>
                )}
            </div>
            <DeckPickerModal
                key={pickerOpen ? 'open' : 'closed'}
                open={pickerOpen}
                title={c.toast.lobbySelectDeck}
                tableFormat={
                    (matchFormat as DeckConfig['format']) || 'expanded'
                }
                customDecks={visibleCustomDecks}
                starterDecks={starters}
                selectedId={pending?.id}
                loggedIn={Boolean(account.user)}
                onSelect={(deck) => {
                    stashPendingLoadout(deck);
                    rememberUsedDeck(deck.id);
                    setPickerOpen(false);
                    void submitLobbyLoadout(
                        readyWithLoadout,
                        matchFormat
                    ).then((result) => {
                        if (!result.ok) {
                            onError(
                                result.code === 'FORMAT'
                                    ? c.toast.lobbyFormatMismatch(
                                          formatLabel
                                      )
                                    : result.error
                            );
                            return;
                        }
                        onError(null);
                    });
                }}
                onClose={() => setPickerOpen(false)}
                onLogin={() => {
                    setPickerOpen(false);
                    requestOpenOptions({ tab: 'account' });
                }}
            />
        </>
    );
}
