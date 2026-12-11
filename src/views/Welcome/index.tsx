import React, { useEffect, useRef, useState } from 'react';
import {
    AccountAuthForm,
    type AuthFormMode,
} from '../../account/AccountAuthForm';
import {
    googleAuthStartUrl,
    listContacts,
    type ContactPublic,
} from '../../account/api';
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
    createDevHotseatMatch,
    createMatchWithSelectedDecks,
    MatchCreateError,
    prepareGuestLoadout,
} from '../../decks/startMatch';
import { prepareBotMatch } from '../../decks/startBotMatch';
import { stashPendingDevPreset } from '../../game/dev/pendingPreset';
import {
    assignDeckToPlayer,
    getSelectedDeckIds,
    listDecks,
} from '../../decks/deckStorage';
import {
    getStarterDecks,
    getStarterDeckById,
    loadPreconDeckId,
    savePreconDeckId,
} from '../../decks/starters';
import {
    pickPlayableDeckId,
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
import { audioService } from '../../services/audioService';
import { CustomSelect } from '../../ui/CustomSelect';
import * as DevS from '../../utils/DevPanel/styles';
import * as S from './styles';

type Panel =
    | 'menu'
    | 'play'
    | 'playOnline'
    | 'playPrecon'
    | 'playBot'
    | 'host'
    | 'join'
    | 'auth';

type JoinSource = 'active' | 'precon';

function goTo(search: string) {
    const url = new URL(window.location.href);
    url.search = search.startsWith('?') ? search.slice(1) : search;
    window.location.href = url.toString();
}

function goToMatch(joined: JoinedMatch) {
    goTo(
        `?view=play&player=${encodeURIComponent(joined.playerID)}&match=${encodeURIComponent(joined.matchID)}`
    );
}

export const Welcome: React.FC = () => {
    const { welcome, options: opt, deckBuilder: db, match: mt } =
        useUiMessages();
    const uiLanguage = usePreferencesOptional()?.uiLanguage ?? 'fr';
    const account = useAccountSession();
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
    /** Inscription : choix e-mail / Google avant le formulaire. */
    const [registerStep, setRegisterStep] = useState<'chooser' | 'email'>(
        'chooser'
    );
    /** Étape code e-mail : masquer le Retour du panneau (déjà dans le formulaire). */
    const [authVerifying, setAuthVerifying] = useState(false);
    const [hostMatch, setHostMatch] = useState<JoinedMatch | null>(null);
    const [guestReady, setGuestReady] = useState(false);
    const [joinCode, setJoinCode] = useState('');
    /** D’où on a ouvert Rejoindre — pour le Retour et le deck utilisé. */
    const [joinSource, setJoinSource] = useState<JoinSource>('active');
    const [copied, setCopied] = useState(false);
    const [hostContacts, setHostContacts] = useState<ContactPublic[]>([]);
    const [hostContactId, setHostContactId] = useState('');
    const [copiedForName, setCopiedForName] = useState<string | null>(null);
    const [decks, setDecks] = useState<DeckConfig[]>([]);
    /** Deck actif (siège 0) — utilisé pour créer / rejoindre / BOT. */
    const [activeDeckId, setActiveDeckId] = useState('');
    /** Starter choisi pour le flux préconstruit (indépendant du deck actif). */
    const [preconDeckId, setPreconDeckId] = useState(() => loadPreconDeckId());
    const [preconDeckPickerOpen, setPreconDeckPickerOpen] = useState(false);
    /** Deck choisi pour le BOT (siège 1) dans l’étape playBot. */
    const [botDeckId, setBotDeckId] = useState('');
    const [botDeckPickerOpen, setBotDeckPickerOpen] = useState(false);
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

    const openPlay = () => {
        setError(null);
        setPanel('play');
    };

    const openPrecon = () => {
        setError(null);
        setPanel('playPrecon');
    };

    const openAuth = (mode: AuthFormMode) => {
        setError(null);
        setAuthMode(mode);
        setRegisterStep('chooser');
        setPanel('auth');
    };

    const selectPreconDeck = (id: string) => {
        setPreconDeckId(id);
        savePreconDeckId(id);
        setPreconDeckPickerOpen(false);
        setError(null);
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
        if (!account.user) {
            setDecks([]);
            setActiveDeckId('');
            setBotDeckId('');
            return;
        }
        let cancelled = false;
        void listDecks()
            .then((list) => {
                if (cancelled) return;
                setDecks(list);
                const seats = getSelectedDeckIds();
                const active = pickPlayableDeckId(seats['0'], list);
                setActiveDeckId(active);
                if (active) assignDeckToPlayer('0', active);
                const others = list.filter((d) => d.id !== active);
                const botPreferred =
                    pickPlayableDeckId(seats['1'], others) ||
                    pickPlayableDeckId(undefined, others);
                setBotDeckId(botPreferred);
                if (botPreferred) assignDeckToPlayer('1', botPreferred);
            })
            .catch(() => {
                if (cancelled) return;
                setDecks([]);
                setActiveDeckId('');
                setBotDeckId('');
            });
        return () => {
            cancelled = true;
        };
    }, [account.user]);

    /** Hôte connecté : charger les amis acceptés pour « Copier pour un contact ». */
    useEffect(() => {
        if (panel !== 'host' || !account.user) {
            setHostContacts([]);
            setHostContactId('');
            return;
        }
        let cancelled = false;
        void listContacts().then((list) => {
            if (cancelled) return;
            setHostContacts(list.accepted);
            setHostContactId((prev) =>
                list.accepted.some((c) => c.id === prev)
                    ? prev
                    : (list.accepted[0]?.id ?? '')
            );
        });
        return () => {
            cancelled = true;
        };
    }, [panel, account.user]);

    /** Hôte : poll jusqu’à ce que le siège 1 ait un nom (lobby), puis entrée. */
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

    /**
     * Fermeture / navigation hors page pendant l’attente hôte
     * → leave + wipe (code inutilisable). Pas si on entre en partie.
     */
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

    const activeDeck = decks.find((d) => d.id === activeDeckId);
    const preconDeck = getStarterDeckById(preconDeckId);
    /** Hors connexion : BOT et joueur piochent dans les starters. */
    const botDeckPool = account.user ? decks : starterDecks;
    const botDeck =
        botDeckPool.find((d) => d.id === botDeckId) ||
        (!account.user ? getStarterDeckById(botDeckId) : undefined);
    /** Deck du joueur pour le BOT : compte = actif ; invité = starter préconstruit. */
    const botPlayerDeck = account.user ? activeDeck : preconDeck;

    const requireActiveDeck = (): DeckConfig | null => {
        if (!activeDeck) {
            setError(welcome.needActiveDeck);
            return null;
        }
        const deckCheck = validateDeck(activeDeck);
        if (!deckCheck.ok) {
            setError(
                deckCheck.errors[0]?.message || db.errors.startMatch
            );
            return null;
        }
        return activeDeck;
    };

    const requirePreconDeck = (): DeckConfig | null => {
        if (!preconDeck) {
            setError(welcome.needPreconDeck);
            return null;
        }
        const deckCheck = validateDeck(preconDeck);
        if (!deckCheck.ok) {
            setError(
                deckCheck.errors[0]?.message || db.errors.startMatch
            );
            return null;
        }
        return preconDeck;
    };

    const hostCreatedMatch = async (deck: DeckConfig) => {
        setBusy(true);
        setError(null);
        try {
            const joined = await createMatchWithSelectedDecks(deck);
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
        if (!account.user) {
            openAuth('login');
            return;
        }
        const deck = requireActiveDeck();
        if (!deck) return;
        assignDeckToPlayer('0', deck.id);
        await hostCreatedMatch(deck);
    };

    const createPreconMatch = async () => {
        if (busy) return;
        const deck = requirePreconDeck();
        if (!deck) return;
        // Pas d’assignDeckToPlayer : le starter ne touche pas au deck actif.
        await hostCreatedMatch(deck);
    };

    const copyCode = async () => {
        if (!hostMatch) return;
        try {
            await navigator.clipboard.writeText(hostMatch.matchID);
            setCopied(true);
            setCopiedForName(null);
        } catch {
            /* sélection manuelle possible via user-select */
        }
    };

    const copyCodeForContact = async () => {
        if (!hostMatch || !hostContactId) return;
        const contact = hostContacts.find((c) => c.id === hostContactId);
        if (!contact) return;
        const name =
            contact.displayName.trim() ||
            opt.account.contactsPanel.unnamed;
        const message = mt.copyMessageTemplate
            .replace('{name}', name)
            .replace('{code}', hostMatch.matchID);
        try {
            await navigator.clipboard.writeText(message);
            setCopied(false);
            setCopiedForName(name);
        } catch {
            /* sélection manuelle possible via user-select */
        }
    };

    const submitJoin = async () => {
        if (busy) return;
        if (joinSource === 'active' && !account.user) {
            openAuth('login');
            return;
        }
        const code = normalizeMatchCode(joinCode);
        if (!isPlausibleMatchCode(code)) {
            setError(mt.invalidCode);
            return;
        }
        const deck =
            joinSource === 'precon'
                ? requirePreconDeck()
                : requireActiveDeck();
        if (!deck) return;
        setBusy(true);
        setError(null);
        try {
            if (joinSource === 'active') {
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
        setPanel(joinSource === 'precon' ? 'playPrecon' : 'playOnline');
        setError(null);
        setJoinCode('');
    };

    const backFromPrecon = () => {
        setError(null);
        setJoinCode('');
        setPanel('play');
    };

    /** Decks du compte seulement. */
    const openMyDecks = () => {
        goTo('?view=decks');
    };

    /** Builder DEV : compte + JSON locaux. */
    const openDevDeckBuilder = () => {
        goTo('?view=decks&local=1');
    };

    /**
     * DEV : lance un BOT local. Deck actif si dispo / valide,
     * sinon repli seeds (prepareBotMatch → loadDeckForPlayer).
     */
    const launchDevBotMatch = async () => {
        if (busy) return;
        if (activeDeck) {
            const deckCheck = validateDeck(activeDeck);
            if (!deckCheck.ok) {
                setError(deckCheck.errors[0]?.message || db.errors.startBot);
                return;
            }
            assignDeckToPlayer('0', activeDeck.id);
        }
        setBusy(true);
        setError(null);
        try {
            const matchID = await prepareBotMatch();
            goTo(`?view=play&bot=1&match=${encodeURIComponent(matchID)}`);
        } catch (err) {
            console.error(err);
            setError(
                err instanceof Error ? err.message : db.errors.startBot
            );
            setBusy(false);
        }
    };

    /**
     * DEV playtest : partie SocketIO 2 humains (pas de BOT).
     * Onglet Ombre via le lien du panneau DEV.
     */
    const launchDevPresetMatch = async (preset: string) => {
        if (busy) return;
        if (activeDeck) {
            const deckCheck = validateDeck(activeDeck);
            if (!deckCheck.ok) {
                setError(
                    deckCheck.errors[0]?.message || db.errors.startMatch
                );
                return;
            }
            assignDeckToPlayer('0', activeDeck.id);
        }
        setBusy(true);
        setError(null);
        try {
            stashPendingDevPreset(preset);
            const { matchID } = await createDevHotseatMatch(
                activeDeck || undefined
            );
            goTo(
                `?view=play&player=0&match=${encodeURIComponent(matchID)}`
            );
        } catch (err) {
            console.error(err);
            const message =
                err instanceof MatchCreateError && err.code === 'SERVER_FULL'
                    ? db.errors.serverFull
                    : err instanceof Error
                      ? err.message
                      : db.errors.startMatch;
            setError(message);
            setBusy(false);
        }
    };

    const launchBotMatch = async () => {
        if (busy) return;
        const you = account.user ? requireActiveDeck() : requirePreconDeck();
        if (!you) return;
        if (!botDeck) {
            setError(welcome.needBotDeck);
            return;
        }
        const botCheck = validateDeck(botDeck);
        if (!botCheck.ok) {
            setError(botCheck.errors[0]?.message || db.errors.startBot);
            return;
        }
        setBusy(true);
        setError(null);
        try {
            if (account.user) {
                assignDeckToPlayer('0', you.id);
                assignDeckToPlayer('1', botDeck.id);
            }
            const matchID = await prepareBotMatch({
                '0': you,
                '1': botDeck,
            });
            goTo(`?view=play&bot=1&match=${encodeURIComponent(matchID)}`);
        } catch (err) {
            console.error(err);
            setError(
                err instanceof Error ? err.message : db.errors.startBot
            );
            setBusy(false);
        }
    };

    const welcomeName =
        welcomeProfile.name ||
        account.user?.displayName?.trim() ||
        account.user?.email?.split('@')[0] ||
        '';
    const [welcomePre = '', welcomePost = ''] =
        welcome.welcomeBack.split('{name}');
    const [activeDeckPre = '', activeDeckPost = ''] =
        welcome.activeDeck.split('{name}');
    const [preconDeckPre = '', preconDeckPost = ''] =
        welcome.preconDeck.split('{name}');
    const welcomeAvatar = account.user
        ? `/${avatarPathForId(String(welcomeProfile.avatarId || account.user.avatarId))}`
        : null;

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
                        <S.AccountBannerDeck>
                            {activeDeck ? (
                                <>
                                    {activeDeckPre}
                                    <S.AccountBannerDeckName>
                                        {activeDeck.name}
                                    </S.AccountBannerDeckName>
                                    {activeDeckPost}
                                </>
                            ) : (
                                welcome.noActiveDeck
                            )}
                        </S.AccountBannerDeck>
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
                                            audioService.init();
                                            void audioService.play('HEAL');
                                        }}
                                    >
                                        Test son soin
                                    </DevS.ActionButton>
                                    <DevS.ActionButton
                                        type="button"
                                        onClick={() => {
                                            setOptionsInitialTab('audio');
                                            setOptionsAccountSubView('main');
                                            setOptionsInstance((n) => n + 1);
                                            setOptionsOpen(true);
                                        }}
                                    >
                                        Options → Son
                                    </DevS.ActionButton>
                                </DevS.ButtonGroup>
                                <DevS.Hint>
                                    Test son : ajuste Options → Son, puis
                                    reclique « Test son soin ».
                                </DevS.Hint>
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
                    <S.PanelTitle>{welcome.play}</S.PanelTitle>
                    {account.user && decks.length === 0 ? (
                        <S.PanelHint>{welcome.noDecksHint}</S.PanelHint>
                    ) : null}
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !account.user || !activeDeck}
                            onClick={() => {
                                setError(null);
                                setPanel('playOnline');
                            }}
                        >
                            {welcome.playWithDeck}
                        </S.MenuButton>
                        {!account.user && (
                            <S.PanelHint>
                                {welcome.needAccountForCustomDeck}
                            </S.PanelHint>
                        )}
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={openPrecon}
                        >
                            {welcome.playWithPrecon}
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
                    <S.PanelTitle>{welcome.playWithDeck}</S.PanelTitle>
                    {!activeDeck && (
                        <S.PanelHint>{welcome.needActiveDeck}</S.PanelHint>
                    )}
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !activeDeck}
                            onClick={() => {
                                void createMatch();
                            }}
                        >
                            {busy ? mt.creating : welcome.create}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !activeDeck}
                            onClick={() => {
                                setError(null);
                                setJoinSource('active');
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

            {panel === 'playPrecon' && (
                <S.Panel>
                    <S.PanelTitle>{welcome.playWithPrecon}</S.PanelTitle>
                    <S.PanelHint>
                        {preconDeck ? (
                            <>
                                {preconDeckPre}
                                <S.AccountBannerDeckName>
                                    {preconDeck.name}
                                </S.AccountBannerDeckName>
                                {preconDeckPost}
                            </>
                        ) : (
                            welcome.noPreconDeck
                        )}
                    </S.PanelHint>
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                setError(null);
                                setPreconDeckPickerOpen(true);
                            }}
                        >
                            {welcome.selectPreconDeck}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !preconDeck}
                            onClick={() => {
                                void createPreconMatch();
                            }}
                        >
                            {busy ? mt.creating : welcome.create}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !preconDeck}
                            onClick={() => {
                                setError(null);
                                setJoinSource('precon');
                                setPanel('join');
                            }}
                        >
                            {welcome.join}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={backFromPrecon}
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
                    {account.user ? (
                        !activeDeck && (
                            <S.PanelHint>{welcome.needActiveDeck}</S.PanelHint>
                        )
                    ) : (
                        !preconDeck && (
                            <S.PanelHint>{welcome.needPreconDeck}</S.PanelHint>
                        )
                    )}
                    {!account.user && (
                        <S.Field>
                            {welcome.yourDeckLabel}
                            <S.ChoiceButton
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                    setError(null);
                                    setPreconDeckPickerOpen(true);
                                }}
                            >
                                {preconDeck?.name || welcome.selectPreconDeck}
                            </S.ChoiceButton>
                        </S.Field>
                    )}
                    {account.user && decks.length === 0 ? (
                        <S.PanelHint>{welcome.noDecksHint}</S.PanelHint>
                    ) : (
                        <S.Field>
                            {welcome.botOpponentLabel}
                            <S.ChoiceButton
                                type="button"
                                disabled={busy}
                                onClick={() => setBotDeckPickerOpen(true)}
                            >
                                {botDeck?.name || welcome.chooseBotDeck}
                            </S.ChoiceButton>
                        </S.Field>
                    )}
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            disabled={
                                busy || !botPlayerDeck || !botDeck
                            }
                            onClick={() => {
                                void launchBotMatch();
                            }}
                        >
                            {busy ? mt.creating : welcome.launchBotMatch}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy}
                            onClick={() => {
                                setBotDeckPickerOpen(false);
                                backToPlay();
                            }}
                        >
                            {mt.cancel}
                        </S.MenuButton>
                    </S.ButtonRow>
                    {error && <S.ErrorText>{error}</S.ErrorText>}
                </S.Panel>
            )}

            {botDeckPickerOpen && (
                <S.ModalBackdrop
                    role="presentation"
                    onClick={() => setBotDeckPickerOpen(false)}
                >
                    <S.ModalCard
                        role="dialog"
                        aria-modal="true"
                        aria-label={welcome.botOpponentLabel}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <S.ModalTitle>
                            {welcome.botOpponentLabel}
                        </S.ModalTitle>
                        <S.ModalList>
                            {botDeckPool
                                .filter((deck) => validateDeck(deck).ok)
                                .map((deck) => (
                                <li key={deck.id}>
                                    <S.ModalListItem
                                        type="button"
                                        $active={deck.id === botDeckId}
                                        onClick={() => {
                                            setBotDeckId(deck.id);
                                            if (account.user) {
                                                assignDeckToPlayer(
                                                    '1',
                                                    deck.id
                                                );
                                            }
                                            setBotDeckPickerOpen(false);
                                        }}
                                    >
                                        {deck.name}
                                    </S.ModalListItem>
                                </li>
                            ))}
                        </S.ModalList>
                        <S.ButtonRow>
                            <S.MenuButton
                                type="button"
                                onClick={() => setBotDeckPickerOpen(false)}
                            >
                                {mt.cancel}
                            </S.MenuButton>
                        </S.ButtonRow>
                    </S.ModalCard>
                </S.ModalBackdrop>
            )}

            {preconDeckPickerOpen && (
                <S.ModalBackdrop
                    role="presentation"
                    onClick={() => setPreconDeckPickerOpen(false)}
                >
                    <S.ModalCard
                        role="dialog"
                        aria-modal="true"
                        aria-label={welcome.selectPreconDeck}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <S.ModalTitle>
                            {welcome.selectPreconDeck}
                        </S.ModalTitle>
                        <S.ModalList>
                            {starterDecks.map((deck) => (
                                <li key={deck.id}>
                                    <S.ModalListItem
                                        type="button"
                                        $active={deck.id === preconDeckId}
                                        onClick={() => {
                                            selectPreconDeck(deck.id);
                                        }}
                                    >
                                        {deck.name}
                                    </S.ModalListItem>
                                </li>
                            ))}
                        </S.ModalList>
                        <S.ButtonRow>
                            <S.MenuButton
                                type="button"
                                onClick={() => setPreconDeckPickerOpen(false)}
                            >
                                {mt.cancel}
                            </S.MenuButton>
                        </S.ButtonRow>
                    </S.ModalCard>
                </S.ModalBackdrop>
            )}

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
                    {account.user && (
                        <>
                            <S.Field>
                                {mt.copyForContact}
                                {hostContacts.length === 0 ? (
                                    <S.PanelHint>
                                        {mt.noContactsYet}
                                    </S.PanelHint>
                                ) : (
                                    <CustomSelect
                                        variant="welcome"
                                        value={hostContactId}
                                        options={hostContacts.map(
                                            (contact) => ({
                                                value: contact.id,
                                                label:
                                                    contact.displayName.trim() ||
                                                    opt.account.contactsPanel
                                                        .unnamed,
                                            })
                                        )}
                                        onChange={(id) => {
                                            setHostContactId(id);
                                            setCopiedForName(null);
                                        }}
                                    />
                                )}
                            </S.Field>
                            {hostContacts.length > 0 && (
                                <>
                                    <S.PanelHint>
                                        {mt.copyForContactHint}
                                    </S.PanelHint>
                                    <S.MenuButton
                                        type="button"
                                        disabled={!hostContactId}
                                        onClick={() =>
                                            void copyCodeForContact()
                                        }
                                    >
                                        {copiedForName
                                            ? mt.copiedFor.replace(
                                                  '{name}',
                                                  copiedForName
                                              )
                                            : mt.copyForContact}
                                    </S.MenuButton>
                                </>
                            )}
                        </>
                    )}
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
                    {joinSource === 'precon' ? (
                        !preconDeck && (
                            <S.PanelHint>{welcome.needPreconDeck}</S.PanelHint>
                        )
                    ) : (
                        !activeDeck && (
                            <S.PanelHint>{welcome.needActiveDeck}</S.PanelHint>
                        )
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
                            disabled={
                                busy ||
                                (joinSource === 'precon'
                                    ? !preconDeck
                                    : !activeDeck)
                            }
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
