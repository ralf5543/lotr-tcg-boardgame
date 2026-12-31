import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
    AccountAuthForm,
    type AuthFormMode,
} from '../../account/AccountAuthForm';
import { googleAuthStartUrl } from '../../account/api';
import {
    CONTACTS_CHAT_MOCK_EVENT,
    isContactsChatMockEnabled,
    setContactsChatMockEnabled,
} from '../../account/contactsChatMock';
import { GoogleButtonLabel } from '../../account/GoogleMark';
import {
    OPEN_OPTIONS_EVENT,
    type OpenOptionsDetail,
} from '../../account/openOptions';
import { useAccountSession } from '../../account/useAccountSession';
import {
    avatarPathForId,
    loadSessionProfile,
    SESSION_PROFILE_UPDATED_EVENT,
} from '../../session/playerProfile';
import {
    OptionsModal,
    type OptionsTabId,
} from '../GameBoard/components/OptionsModal';
import { usePreferencesOptional } from '../../contexts/PreferencesContext';
import { useUiMessages } from '../../i18n/ui/useUiMessages';
import {
    createMatchWithSelectedDecks,
    MatchCreateError,
    prepareGuestLoadout,
} from '../../decks/startMatch';
import { prepareBotMatch } from '../../decks/startBotMatch';
import {
    assignDeckToPlayer,
    getSelectedDeckIds,
    listDecks,
} from '../../decks/deckStorage';
import {
    getStarterDecks,
    loadPreconDeckId,
} from '../../decks/starters';
import {
    getGameFormatLabel,
    type GameFormatId,
} from '../../decks/formatRules';
import {
    loadPlayMemory,
    rememberBotDeck,
    rememberUsedDeck,
    resolveBotDeck,
    resolvePlayerDeck,
    saveTableFormat,
} from '../../decks/playMemory';
import { DeckNameWithFormat } from '../../ui/DeckNameWithFormat';
import { StarterDeckName } from '../../ui/StarterDeckName';
import { DeckPickerModal } from '../../ui/DeckPickerModal';
import { FormatMark } from '../../ui/FormatMark';
import { FormatPickerModal } from '../../ui/FormatPickerModal';
import {
    isDeckCompatibleWithFormat,
    validateDeck,
} from '../../decks/validateDeck';
import type { DeckConfig } from '../../decks/types';
import {
    joinMatchSeat,
    MatchJoinError,
    type JoinedMatch,
} from '../../match/joinMatch';
import { cancelHostWaitingMatch } from '../../match/leaveMatch';
import {
    isPlausibleMatchCode,
    normalizeMatchCode,
} from '../../match/matchCode';
import { fetchMatchMeta, matchHasGuest } from '../../match/fetchMatch';
import { decksPath, fontGalleryPath, playPath } from '../../app/paths';
import * as DevS from '../../utils/DevPanel/styles';
import * as S from './styles';

type Panel =
    | 'menu'
    | 'play'
    | 'playOnline'
    | 'playBot'
    | 'host'
    | 'join'
    | 'auth';

type DeckPickerTarget = 'player' | 'bot';

function seedPlayMemoryFromLegacy(): void {
    const mem = loadPlayMemory();
    if (mem.lastUsedDeckId) return;
    const fallback =
        getSelectedDeckIds()['0'] || loadPreconDeckId() || '';
    if (fallback) rememberUsedDeck(fallback);
}

export const Welcome: React.FC = () => {
    const navigate = useNavigate();
    const { welcome, options: opt, deckBuilder: db, match: mt } =
        useUiMessages();
    const uiLanguage = usePreferencesOptional()?.uiLanguage ?? 'fr';
    const account = useAccountSession();

    const goToMatch = (joined: JoinedMatch) => {
        navigate(
            playPath({ match: joined.matchID, player: joined.playerID })
        );
    };
    const logoSrc =
        uiLanguage === 'fr'
            ? 'interface/home_composition/logo_lotr_FR.png'
            : 'interface/home_composition/logo_lotr.png';
    const [optionsOpen, setOptionsOpen] = useState(false);
    const [optionsInitialTab, setOptionsInitialTab] =
        useState<OptionsTabId>('display');
    const [optionsAccountSubView, setOptionsAccountSubView] = useState<
        'main' | 'contacts'
    >('main');
    const [optionsInstance, setOptionsInstance] = useState(0);
    const [panel, setPanel] = useState<Panel>('menu');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [authMode, setAuthMode] = useState<AuthFormMode>('login');
    const [registerStep, setRegisterStep] = useState<'chooser' | 'email'>(
        'chooser'
    );
    const [authVerifying, setAuthVerifying] = useState(false);
    const [hostMatch, setHostMatch] = useState<JoinedMatch | null>(null);
    const [guestReady, setGuestReady] = useState(false);
    const [joinCode, setJoinCode] = useState('');
    const [copied, setCopied] = useState(false);
    const [decks, setDecks] = useState<DeckConfig[]>([]);
    const [tableFormat, setTableFormat] = useState<GameFormatId>(
        () => loadPlayMemory().tableFormat
    );
    const [memoryTick, setMemoryTick] = useState(() => {
        seedPlayMemoryFromLegacy();
        return 0;
    });
    const [formatPickerOpen, setFormatPickerOpen] = useState(false);
    const [deckPickerTarget, setDeckPickerTarget] =
        useState<DeckPickerTarget | null>(null);
    const [devOpen, setDevOpen] = useState(false);
    const [contactsMockOn, setContactsMockOn] = useState(() =>
        isContactsChatMockEnabled()
    );
    const starterDecks = getStarterDecks();
    const [welcomeProfile, setWelcomeProfile] = useState(() =>
        loadSessionProfile()
    );

    const hostMatchRef = useRef<JoinedMatch | null>(null);
    const guestReadyRef = useRef(false);
    const enteringMatchRef = useRef(false);

    const bumpMemory = () => setMemoryTick((n) => n + 1);

    const openPlay = () => {
        setError(null);
        setPanel('play');
    };

    const openAuth = (mode: AuthFormMode) => {
        setError(null);
        setAuthMode(mode);
        setRegisterStep('chooser');
        setPanel('auth');
    };

    useEffect(() => {
        const onOpenOptions = (event: Event) => {
            const detail = (event as CustomEvent<OpenOptionsDetail>).detail;
            setOptionsInitialTab(detail?.tab ?? 'display');
            setOptionsAccountSubView(detail?.accountSubView ?? 'main');
            setOptionsInstance((n) => n + 1);
            setOptionsOpen(true);
        };
        window.addEventListener(OPEN_OPTIONS_EVENT, onOpenOptions);
        return () =>
            window.removeEventListener(OPEN_OPTIONS_EVENT, onOpenOptions);
    }, []);

    useEffect(() => {
        const syncWelcomeProfile = () => {
            setWelcomeProfile(loadSessionProfile());
        };
        window.addEventListener(
            SESSION_PROFILE_UPDATED_EVENT,
            syncWelcomeProfile
        );
        return () =>
            window.removeEventListener(
                SESSION_PROFILE_UPDATED_EVENT,
                syncWelcomeProfile
            );
    }, []);

    useEffect(() => {
        if (!import.meta.env.DEV) return;
        const sync = () => setContactsMockOn(isContactsChatMockEnabled());
        window.addEventListener(CONTACTS_CHAT_MOCK_EVENT, sync);
        return () =>
            window.removeEventListener(CONTACTS_CHAT_MOCK_EVENT, sync);
    }, []);

    useEffect(() => {
        hostMatchRef.current = hostMatch;
    }, [hostMatch]);

    useEffect(() => {
        guestReadyRef.current = guestReady;
    }, [guestReady]);

    useEffect(() => {
        if (!account.user) return;
        let cancelled = false;
        void listDecks()
            .then((list) => {
                if (cancelled) return;
                setDecks(list);
            })
            .catch(() => {
                if (cancelled) return;
                setDecks([]);
            });
        return () => {
            cancelled = true;
        };
    }, [account.user]);

    useEffect(() => {
        if (panel !== 'host' || !hostMatch || guestReady) return;

        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;

        const poll = async () => {
            try {
                const meta = await fetchMatchMeta(hostMatch.matchID);
                if (cancelled) return;
                if (matchHasGuest(meta)) {
                    enteringMatchRef.current = true;
                    setGuestReady(true);
                    goToMatch(hostMatch);
                    return;
                }
            } catch {
                /* retry — match wipe → 404, on réessaie jusqu’à Retour */
            }
            if (!cancelled) {
                timer = setTimeout(() => {
                    void poll();
                }, 2000);
            }
        };

        void poll();

        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
        };
    }, [panel, hostMatch, guestReady]);

    useEffect(() => {
        if (panel !== 'host') return;

        const onPageHide = () => {
            const host = hostMatchRef.current;
            if (!host || guestReadyRef.current || enteringMatchRef.current) {
                return;
            }
            void cancelHostWaitingMatch(host, { keepalive: true });
        };

        window.addEventListener('pagehide', onPageHide);
        return () => window.removeEventListener('pagehide', onPageHide);
    }, [panel]);

    const customDecks = useMemo(
        () => (account.user ? decks : []),
        [account.user, decks]
    );
    const playerPool = useMemo(
        () => [...customDecks, ...starterDecks],
        [customDecks, starterDecks]
    );
    const playerDeck = useMemo(() => {
        void memoryTick;
        return resolvePlayerDeck(playerPool, tableFormat);
    }, [playerPool, tableFormat, memoryTick]);
    const botPool = useMemo(
        () => [...customDecks, ...starterDecks],
        [customDecks, starterDecks]
    );
    const botDeck = useMemo(() => {
        void memoryTick;
        return resolveBotDeck(botPool, tableFormat);
    }, [botPool, tableFormat, memoryTick]);

    const requirePlayerDeck = (): DeckConfig | null => {
        if (!playerDeck) {
            setError(welcome.needDeck);
            return null;
        }
        if (!isDeckCompatibleWithFormat(playerDeck, tableFormat)) {
            setError(
                welcome.formatMismatch(getGameFormatLabel(tableFormat))
            );
            return null;
        }
        const deckCheck = validateDeck(playerDeck, tableFormat);
        if (!deckCheck.ok) {
            setError(
                deckCheck.errors[0]?.message || db.errors.startMatch
            );
            return null;
        }
        return playerDeck;
    };

    const hostCreatedMatch = async (deck: DeckConfig) => {
        setBusy(true);
        setError(null);
        try {
            const joined = await createMatchWithSelectedDecks(
                deck,
                tableFormat
            );
            enteringMatchRef.current = false;
            setHostMatch(joined);
            setGuestReady(false);
            setCopied(false);
            setPanel('host');
        } catch (err) {
            console.error(err);
            const message =
                err instanceof MatchCreateError && err.code === 'SERVER_FULL'
                    ? db.errors.serverFull
                    : err instanceof Error
                      ? err.message
                      : db.errors.startMatch;
            setError(message);
        } finally {
            setBusy(false);
        }
    };

    const createMatch = async () => {
        if (busy) return;
        const deck = requirePlayerDeck();
        if (!deck) return;
        rememberUsedDeck(deck.id);
        bumpMemory();
        if (deck.kind !== 'starter') {
            assignDeckToPlayer('0', deck.id);
        }
        await hostCreatedMatch(deck);
    };

    const copyCode = async () => {
        if (!hostMatch) return;
        try {
            await navigator.clipboard.writeText(hostMatch.matchID);
            setCopied(true);
        } catch {
            /* sélection manuelle possible via user-select */
        }
    };

    const submitJoin = async () => {
        if (busy) return;
        const code = normalizeMatchCode(joinCode);
        if (!isPlausibleMatchCode(code)) {
            setError(mt.invalidCode);
            return;
        }
        const deck = requirePlayerDeck();
        if (!deck) return;
        setBusy(true);
        setError(null);
        try {
            rememberUsedDeck(deck.id);
            bumpMemory();
            if (deck.kind !== 'starter') {
                assignDeckToPlayer('0', deck.id);
            }
            await prepareGuestLoadout(deck);
            const joined = await joinMatchSeat(code);
            goToMatch(joined);
        } catch (err) {
            console.error(err);
            let message = mt.joinFailed;
            if (err instanceof MatchJoinError) {
                if (err.code === 'SEAT_TAKEN') message = mt.seatTaken;
                else if (err.code === 'MATCH_FULL') message = mt.matchFull;
                else if (err.code === 'NOT_FOUND') message = mt.notFound;
            }
            setError(message);
            setBusy(false);
        }
    };

    const resetLocalLobbyState = () => {
        setPanel('menu');
        setError(null);
        setJoinCode('');
        setCopied(false);
        setHostMatch(null);
        setGuestReady(false);
        enteringMatchRef.current = false;
    };

    const cancelHostAndLeave = async () => {
        if (!hostMatch) {
            resetLocalLobbyState();
            return;
        }
        if (!window.confirm(mt.cancelHostPrompt)) return;
        setBusy(true);
        try {
            await cancelHostWaitingMatch(hostMatch);
        } finally {
            setBusy(false);
            resetLocalLobbyState();
        }
    };

    const backToMenu = () => {
        setPanel('menu');
        setError(null);
        setJoinCode('');
        setCopied(false);
    };

    const backToPlay = () => {
        setPanel('play');
        setError(null);
        setJoinCode('');
    };

    const backToPlayOnline = () => {
        setPanel('playOnline');
        setError(null);
        setJoinCode('');
    };

    const openMyDecks = () => {
        navigate(decksPath());
    };

    const openDevDeckBuilder = () => {
        navigate(decksPath({ local: true }));
    };

    const launchDevBotMatch = async () => {
        if (busy) return;
        const seats = getSelectedDeckIds();
        const preferred =
            decks.find((d) => d.id === seats['0']) || playerDeck;
        if (preferred) {
            const deckCheck = validateDeck(preferred);
            if (!deckCheck.ok) {
                setError(deckCheck.errors[0]?.message || db.errors.startBot);
                return;
            }
            assignDeckToPlayer('0', preferred.id);
        }
        setBusy(true);
        setError(null);
        try {
            const matchID = await prepareBotMatch();
            navigate(playPath({ match: matchID, bot: true }));
        } catch (err) {
            console.error(err);
            setError(
                err instanceof Error ? err.message : db.errors.startBot
            );
            setBusy(false);
        }
    };

    const launchBotMatch = async () => {
        if (busy) return;
        const you = requirePlayerDeck();
        if (!you) return;
        if (!botDeck) {
            setError(
                botPool.filter((d) =>
                    isDeckCompatibleWithFormat(d, tableFormat)
                ).length === 0
                    ? welcome.noBotDeckSameFormat
                    : welcome.needBotDeck
            );
            return;
        }
        if (!isDeckCompatibleWithFormat(botDeck, tableFormat)) {
            setError(
                welcome.formatMismatch(getGameFormatLabel(tableFormat))
            );
            return;
        }
        const botCheck = validateDeck(botDeck, tableFormat);
        if (!botCheck.ok) {
            setError(botCheck.errors[0]?.message || db.errors.startBot);
            return;
        }
        setBusy(true);
        setError(null);
        try {
            rememberUsedDeck(you.id);
            rememberBotDeck(botDeck.id);
            bumpMemory();
            if (you.kind !== 'starter') {
                assignDeckToPlayer('0', you.id);
            }
            if (botDeck.kind !== 'starter') {
                assignDeckToPlayer('1', botDeck.id);
            }
            const matchID = await prepareBotMatch(
                {
                    '0': you,
                    '1': botDeck,
                },
                tableFormat
            );
            navigate(playPath({ match: matchID, bot: true }));
        } catch (err) {
            console.error(err);
            setError(
                err instanceof Error ? err.message : db.errors.startBot
            );
            setBusy(false);
        }
    };

    const selectFormat = (format: GameFormatId) => {
        saveTableFormat(format);
        setTableFormat(format);
        setFormatPickerOpen(false);
        setError(null);
        bumpMemory();
    };

    const selectPickedDeck = (deck: DeckConfig) => {
        if (deckPickerTarget === 'bot') {
            rememberBotDeck(deck.id);
        } else {
            rememberUsedDeck(deck.id);
        }
        bumpMemory();
        setDeckPickerTarget(null);
        setError(null);
    };

    const welcomeName =
        welcomeProfile.name ||
        account.user?.displayName?.trim() ||
        account.user?.email?.split('@')[0] ||
        '';
    const [welcomePre = '', welcomePost = ''] =
        welcome.welcomeBack.split('{name}');
    const [selectedDeckPre = '', selectedDeckPost = ''] =
        welcome.selectedDeck.split('{name}');
    const welcomeAvatar = account.user
        ? `/${avatarPathForId(String(welcomeProfile.avatarId || account.user.avatarId))}`
        : null;

    const renderDeckName = (deck: DeckConfig, compact = false) =>
        deck.kind === 'starter' ? (
            <StarterDeckName
                id={deck.id}
                name={deck.name}
                format={deck.format}
                compact={compact}
            />
        ) : (
            <DeckNameWithFormat name={deck.name} format={deck.format} />
        );

    const playerDeckRecall = (
        <>
            {playerDeck ? (
                <S.PreconSelected>
                    <span>{selectedDeckPre.trim()}</span>
                    <S.AccountBannerDeckName>
                        {renderDeckName(playerDeck, true)}
                    </S.AccountBannerDeckName>
                    {selectedDeckPost ? (
                        <span>{selectedDeckPost}</span>
                    ) : null}
                </S.PreconSelected>
            ) : (
                <S.PanelHint>{welcome.noSelectedDeck}</S.PanelHint>
            )}
            <S.MenuButton
                type="button"
                disabled={busy}
                onClick={() => {
                    setError(null);
                    setDeckPickerTarget('player');
                }}
            >
                {welcome.selectYourDeck}
            </S.MenuButton>
        </>
    );

    return (
        <S.Root>
            <S.Scene>
                <S.Foliage aria-hidden />
                <S.Banner aria-hidden>
                    <S.BannerSwing>
                        <S.BannerStrip $tone="soft" />
                        <S.BannerStrip $tone="mid" />
                        <S.BannerStrip $tone="hard" />
                    </S.BannerSwing>
                </S.Banner>
                <S.EyeAura aria-hidden>
                    <S.EyeGlow />
                    <S.EyeGlow $lag />
                    <S.EyeSpark />
                </S.EyeAura>
            </S.Scene>
            <S.TitleLogo>
                <img src={logoSrc} alt="The Lord of The Rings - TCG" />
                <span>Trading card game</span>
            </S.TitleLogo>
            {account.user && welcomeAvatar && (
                <S.AccountBanner>
                    <S.AccountBannerAvatar
                        src={welcomeAvatar}
                        alt=""
                        loading="lazy"
                    />

                    <S.AccountBannerTextContainer>
                    <S.AccountBannerText>
                        {welcomePre}
                        <S.AccountBannerName>{welcomeName}</S.AccountBannerName>
                        {welcomePost}
                    </S.AccountBannerText>
                    </S.AccountBannerTextContainer>
                </S.AccountBanner>
            )}
            {panel === 'menu' && (
                <S.MenuStack>
                    <S.Menu aria-label={welcome.menuAria}>
                        <S.MenuButton
                            type="button"
                            disabled={busy || account.loading}
                            onClick={openPlay}
                        >
                            {welcome.play}
                        </S.MenuButton>
                        {account.user ? (
                            <S.MenuButton
                                type="button"
                                disabled={busy}
                                onClick={openMyDecks}
                            >
                                {welcome.myDecks}
                            </S.MenuButton>
                        ) : (
                            <>
                                <S.MenuButton
                                    type="button"
                                    disabled={account.loading}
                                    onClick={() => openAuth('login')}
                                >
                                    {welcome.login}
                                </S.MenuButton>
                                <S.MenuButton
                                    type="button"
                                    disabled={account.loading}
                                    onClick={() => openAuth('register')}
                                >
                                    {welcome.register}
                                </S.MenuButton>
                            </>
                        )}
                        <S.MenuButton
                            type="button"
                            onClick={() => {
                                setOptionsInitialTab('display');
                                setOptionsAccountSubView('main');
                                setOptionsInstance((n) => n + 1);
                                setOptionsOpen(true);
                            }}
                        >
                            {opt.title}
                        </S.MenuButton>
                        <S.MenuButton type="button" disabled title={welcome.soon}>
                            {welcome.tutorial}
                        </S.MenuButton>
                    </S.Menu>
                </S.MenuStack>
            )}

            {import.meta.env.DEV && (
                <DevS.PanelContainer>
                    <DevS.ToggleButton
                        type="button"
                        onClick={() => setDevOpen((open) => !open)}
                    >
                        {devOpen ? '✕ Fermer Dev Tools' : '🛠️ Dev Tools'}
                    </DevS.ToggleButton>
                    {devOpen && (
                        <DevS.PanelContent>
                            <DevS.Title>{welcome.devTools}</DevS.Title>
                            <DevS.Section>
                                <DevS.Label>Outils</DevS.Label>
                                <DevS.ButtonGroup>
                                    <DevS.ActionButton
                                        type="button"
                                        disabled={busy}
                                        onClick={openDevDeckBuilder}
                                    >
                                        {welcome.devDeckBuilder}
                                    </DevS.ActionButton>
                                    <DevS.ActionButton
                                        type="button"
                                        disabled={busy}
                                        onClick={() => {
                                            void launchDevBotMatch();
                                        }}
                                    >
                                        {welcome.devBotMatch}
                                    </DevS.ActionButton>
                                    <DevS.ActionButton
                                        type="button"
                                        onClick={() => {
                                            setContactsChatMockEnabled(
                                                !contactsMockOn
                                            );
                                        }}
                                    >
                                        {contactsMockOn
                                            ? 'Quitter mock contacts'
                                            : 'Mock contacts / chat'}
                                    </DevS.ActionButton>
                                    <DevS.ActionButton
                                        type="button"
                                        onClick={() => {
                                            navigate(fontGalleryPath());
                                        }}
                                    >
                                        {welcome.devFontGallery}
                                    </DevS.ActionButton>
                                </DevS.ButtonGroup>
                            </DevS.Section>
                            {error && panel === 'menu' ? (
                                <S.ErrorText>{error}</S.ErrorText>
                            ) : null}
                        </DevS.PanelContent>
                    )}
                </DevS.PanelContainer>
            )}

            {panel === 'auth' && !account.user && (
                <S.Panel>
                    <S.PanelTitle>
                        {authMode === 'login'
                            ? welcome.login
                            : welcome.register}
                    </S.PanelTitle>
                    {authMode === 'register' &&
                    registerStep === 'chooser' ? (
                        <S.ButtonRow>
                            <S.MenuButton
                                type="button"
                                onClick={() => setRegisterStep('email')}
                            >
                                {opt.account.useEmail}
                            </S.MenuButton>
                            {account.providers.google && (
                                <S.MenuButton
                                    type="button"
                                    onClick={() => {
                                        window.location.href =
                                            googleAuthStartUrl();
                                    }}
                                >
                                    <GoogleButtonLabel>
                                        {opt.account.registerGoogle}
                                    </GoogleButtonLabel>
                                </S.MenuButton>
                            )}
                            <S.MenuButton
                                type="button"
                                onClick={backToMenu}
                            >
                                {mt.cancel}
                            </S.MenuButton>
                        </S.ButtonRow>
                    ) : (
                        <>
                            <AccountAuthForm
                                copy={opt.account}
                                session={account}
                                initialMode={authMode}
                                showModeSwitch={false}
                                showGoogle={authMode === 'login'}
                                submitLabel={
                                    authMode === 'register'
                                        ? opt.account.validate
                                        : undefined
                                }
                                onSignedIn={() => {
                                    setAuthVerifying(false);
                                    setWelcomeProfile(loadSessionProfile());
                                    setPanel('menu');
                                }}
                                onVerificationPendingChange={setAuthVerifying}
                                Field={({ label, children }) => (
                                    <S.Field>
                                        {label}
                                        {children}
                                    </S.Field>
                                )}
                                TextInput={S.TextInput}
                                PrimaryButton={S.MenuButton}
                                SecondaryButton={S.MenuButton}
                                ErrorText={({ children }) => (
                                    <S.ErrorText>{children}</S.ErrorText>
                                )}
                                Hint={({ children }) => (
                                    <S.PanelHint>{children}</S.PanelHint>
                                )}
                            />
                            {!authVerifying && (
                                <S.ButtonRow>
                                    <S.MenuButton
                                        type="button"
                                        onClick={() => {
                                            if (
                                                authMode === 'register' &&
                                                registerStep === 'email'
                                            ) {
                                                setRegisterStep('chooser');
                                                return;
                                            }
                                            backToMenu();
                                        }}
                                    >
                                        {mt.cancel}
                                    </S.MenuButton>
                                </S.ButtonRow>
                            )}
                        </>
                    )}
                </S.Panel>
            )}

            {panel === 'play' && (
                <S.Panel>
                    <S.PanelTitle>{welcome.playMode}</S.PanelTitle>
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                setError(null);
                                setFormatPickerOpen(true);
                            }}
                        >
                            <S.FormatMenuLabel>
                                {welcome.formatButton(
                                    getGameFormatLabel(tableFormat)
                                )}
                                <FormatMark format={tableFormat} />
                            </S.FormatMenuLabel>
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                setError(null);
                                setPanel('playOnline');
                            }}
                        >
                            {welcome.playVsOpponent}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                setError(null);
                                setPanel('playBot');
                            }}
                        >
                            {welcome.playVsBot}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={backToMenu}
                        >
                            {mt.cancel}
                        </S.MenuButton>
                    </S.ButtonRow>
                    {error && <S.ErrorText>{error}</S.ErrorText>}
                </S.Panel>
            )}

            {panel === 'playOnline' && (
                <S.Panel>
                    <S.PanelTitle>{welcome.playVsOpponent}</S.PanelTitle>
                    {playerDeckRecall}
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !playerDeck}
                            onClick={() => {
                                void createMatch();
                            }}
                        >
                            {busy ? mt.creating : welcome.create}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !playerDeck}
                            onClick={() => {
                                setError(null);
                                setPanel('join');
                            }}
                        >
                            {welcome.join}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={backToPlay}
                        >
                            {mt.cancel}
                        </S.MenuButton>
                    </S.ButtonRow>
                    {error && <S.ErrorText>{error}</S.ErrorText>}
                </S.Panel>
            )}

            {panel === 'playBot' && (
                <S.Panel>
                    <S.PanelTitle>{welcome.playVsBot}</S.PanelTitle>
                    <S.Field>
                        {welcome.yourDeckLabel}
                        <S.ChoiceButton
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                setError(null);
                                setDeckPickerTarget('player');
                            }}
                        >
                            {playerDeck
                                ? renderDeckName(playerDeck, true)
                                : welcome.selectYourDeck}
                        </S.ChoiceButton>
                    </S.Field>
                    <S.Field>
                        {welcome.botOpponentLabel}
                        <S.ChoiceButton
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                setError(null);
                                setDeckPickerTarget('bot');
                            }}
                        >
                            {botDeck
                                ? renderDeckName(botDeck, true)
                                : welcome.chooseBotDeck}
                        </S.ChoiceButton>
                    </S.Field>
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !playerDeck || !botDeck}
                            onClick={() => {
                                void launchBotMatch();
                            }}
                        >
                            {busy ? mt.creating : welcome.launchBotMatch}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={backToPlay}
                        >
                            {mt.cancel}
                        </S.MenuButton>
                    </S.ButtonRow>
                    {error && <S.ErrorText>{error}</S.ErrorText>}
                </S.Panel>
            )}

            <FormatPickerModal
                open={formatPickerOpen}
                selected={tableFormat}
                onSelect={selectFormat}
                onClose={() => setFormatPickerOpen(false)}
            />
            <DeckPickerModal
                key={deckPickerTarget ?? 'closed'}
                open={deckPickerTarget !== null}
                title={
                    deckPickerTarget === 'bot'
                        ? welcome.chooseBotDeck
                        : welcome.selectYourDeck
                }
                tableFormat={tableFormat}
                customDecks={customDecks}
                starterDecks={starterDecks}
                selectedId={
                    deckPickerTarget === 'bot'
                        ? botDeck?.id
                        : playerDeck?.id
                }
                loggedIn={Boolean(account.user)}
                onSelect={selectPickedDeck}
                onClose={() => setDeckPickerTarget(null)}
                onLogin={() => {
                    setDeckPickerTarget(null);
                    openAuth('login');
                }}
            />

            {panel === 'host' && hostMatch && (
                <S.Panel>
                    <S.PanelTitle>{mt.codeLabel}</S.PanelTitle>
                    <S.CodeBox>{hostMatch.matchID}</S.CodeBox>
                    <S.PanelHint>{mt.codeHint}</S.PanelHint>
                    <S.PanelHint>
                        {guestReady
                            ? mt.opponentJoined
                            : mt.waitingOpponent}
                    </S.PanelHint>
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            onClick={() => void copyCode()}
                        >
                            {copied ? mt.copied : mt.copyCode}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                void cancelHostAndLeave();
                            }}
                        >
                            {mt.cancel}
                        </S.MenuButton>
                    </S.ButtonRow>
                </S.Panel>
            )}

            {panel === 'join' && (
                <S.PanelForm
                    onSubmit={(event) => {
                        event.preventDefault();
                        void submitJoin();
                    }}
                >
                    <S.PanelTitle>{welcome.join}</S.PanelTitle>
                    {!playerDeck && (
                        <S.PanelHint>{welcome.needDeck}</S.PanelHint>
                    )}
                    <S.Field>
                        {mt.joinCodeLabel}
                        <S.TextInput
                            $mono
                            value={joinCode}
                            autoComplete="off"
                            autoCapitalize="off"
                            spellCheck={false}
                            placeholder={mt.joinCodePlaceholder}
                            disabled={busy}
                            onChange={(event) =>
                                setJoinCode(event.target.value)
                            }
                        />
                    </S.Field>
                    {error && <S.ErrorText>{error}</S.ErrorText>}
                    <S.ButtonRow>
                        <S.MenuButton
                            type="submit"
                            disabled={busy || !playerDeck}
                        >
                            {busy ? mt.joining : mt.joinSubmit}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={backToPlayOnline}
                        >
                            {mt.cancel}
                        </S.MenuButton>
                    </S.ButtonRow>
                </S.PanelForm>
            )}

            {optionsOpen && (
                <OptionsModal
                    key={optionsInstance}
                    showQuitToHome={false}
                    initialTab={optionsInitialTab}
                    initialAccountSubView={optionsAccountSubView}
                    onClose={() => setOptionsOpen(false)}
                />
            )}
        </S.Root>
    );
};
