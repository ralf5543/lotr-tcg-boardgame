import React, { useEffect, useRef, useState } from 'react';
import {
    AccountAuthForm,
    type AuthFormMode,
} from '../../account/AccountAuthForm';
import { googleAuthStartUrl } from '../../account/api';
import { GoogleButtonLabel } from '../../account/GoogleMark';
import { useAccountSession } from '../../account/useAccountSession';
import {
    avatarPathForId,
    loadSessionProfile,
    SESSION_PROFILE_UPDATED_EVENT,
} from '../../session/playerProfile';
import { OptionsModal } from '../GameBoard/components/OptionsModal';
import { usePreferencesOptional } from '../../contexts/PreferencesContext';
import { useUiMessages } from '../../i18n/ui/useUiMessages';
import {
    createDevHotseatMatch,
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
import { validateDeck } from '../../decks/validateDeck';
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
import { stashPendingDevPreset } from '../../game/dev/pendingPreset';
import * as DevS from '../../utils/DevPanel/styles';
import * as S from './styles';

type Panel = 'menu' | 'play' | 'playOnline' | 'playBot' | 'host' | 'join' | 'auth';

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
    const [copied, setCopied] = useState(false);
    const [decks, setDecks] = useState<DeckConfig[]>([]);
    /** Deck actif (siège 0) — utilisé pour créer / rejoindre / BOT. */
    const [activeDeckId, setActiveDeckId] = useState('');
    /** Deck choisi pour le BOT (siège 1) dans l’étape playBot. */
    const [botDeckId, setBotDeckId] = useState('');
    const [botDeckPickerOpen, setBotDeckPickerOpen] = useState(false);
    const [devOpen, setDevOpen] = useState(false);
    const [welcomeProfile, setWelcomeProfile] = useState(() =>
        loadSessionProfile()
    );

    const hostMatchRef = useRef<JoinedMatch | null>(null);
    const guestReadyRef = useRef(false);
    const enteringMatchRef = useRef(false);

    const openPlay = () => {
        if (!account.user) return;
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
                const active =
                    (seats['0'] && list.some((d) => d.id === seats['0'])
                        ? seats['0']
                        : list[0]?.id) || '';
                setActiveDeckId(active);
                if (active) assignDeckToPlayer('0', active);
                const botPreferred =
                    (seats['1'] && list.some((d) => d.id === seats['1'])
                        ? seats['1']
                        : list.find((d) => d.id !== active)?.id) ||
                    list[0]?.id ||
                    '';
                setBotDeckId(botPreferred);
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
    const botDeck = decks.find((d) => d.id === botDeckId);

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

    const createMatch = async () => {
        if (busy) return;
        if (!account.user) {
            openAuth('login');
            return;
        }
        const deck = requireActiveDeck();
        if (!deck) return;
        setBusy(true);
        setError(null);
        try {
            assignDeckToPlayer('0', deck.id);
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
        if (!account.user) {
            openAuth('login');
            return;
        }
        const code = normalizeMatchCode(joinCode);
        if (!isPlausibleMatchCode(code)) {
            setError(mt.invalidCode);
            return;
        }
        const deck = requireActiveDeck();
        if (!deck) return;
        setBusy(true);
        setError(null);
        try {
            assignDeckToPlayer('0', deck.id);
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
        const you = requireActiveDeck();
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
            assignDeckToPlayer('0', you.id);
            assignDeckToPlayer('1', botDeck.id);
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

    const welcomeName =
        welcomeProfile.name ||
        account.user?.displayName?.trim() ||
        account.user?.email?.split('@')[0] ||
        '';
    const [welcomePre = '', welcomePost = ''] =
        welcome.welcomeBack.split('{name}');
    const [activeDeckPre = '', activeDeckPost = ''] =
        welcome.activeDeck.split('{name}');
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
                        {account.user ? (
                            <>
                                <S.MenuButton
                                    type="button"
                                    disabled={account.loading}
                                    onClick={openPlay}
                                >
                                    {welcome.play}
                                </S.MenuButton>
                                <S.MenuButton
                                    type="button"
                                    disabled={busy}
                                    onClick={openMyDecks}
                                >
                                    {welcome.myDecks}
                                </S.MenuButton>
                            </>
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
                            onClick={() => setOptionsOpen(true)}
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
                                </DevS.ButtonGroup>
                            </DevS.Section>
                            <DevS.Section>
                                <DevS.Label>Preset playtest</DevS.Label>
                                <DevS.ButtonGroup>
                                    <DevS.ActionButton
                                        type="button"
                                        disabled={busy}
                                        title="Vague 1 Shadows — Madril / Rôdeur / Gobelin inflexible (2 onglets, pas de BOT)"
                                        onClick={() => {
                                            void launchDevPresetMatch(
                                                'DECK_SHADOWS_WAVE1'
                                            );
                                        }}
                                    >
                                        Shadows vague 1
                                    </DevS.ActionButton>
                                    <DevS.ActionButton
                                        type="button"
                                        disabled={busy}
                                        title="1C20 Laissez-les Venir ! — soutien + main (2 onglets)"
                                        onClick={() => {
                                            void launchDevPresetMatch(
                                                'CARD_1C20'
                                            );
                                        }}
                                    >
                                        1C20 rendu
                                    </DevS.ActionButton>
                                    <DevS.ActionButton
                                        type="button"
                                        disabled={busy}
                                        title="Calques artefact par culture (2 onglets)"
                                        onClick={() => {
                                            void launchDevPresetMatch(
                                                'ARTIFACT_OVERLAYS'
                                            );
                                        }}
                                    >
                                        Calques artefacts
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
                    <S.PanelTitle>{welcome.play}</S.PanelTitle>
                    {decks.length === 0 ? (
                        <S.PanelHint>{welcome.noDecksHint}</S.PanelHint>
                    ) : null}
                    <S.ButtonRow>
                        <S.MenuButton
                            type="button"
                            disabled={busy || !activeDeck}
                            onClick={() => {
                                setError(null);
                                setPanel('playOnline');
                            }}
                        >
                            {welcome.playWithDeck}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled
                            title={welcome.soon}
                        >
                            {welcome.quickMatch}
                        </S.MenuButton>
                        <S.MenuButton
                            type="button"
                            disabled={busy || decks.length === 0}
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
                    {!activeDeck && (
                        <S.PanelHint>{welcome.needActiveDeck}</S.PanelHint>
                    )}
                    {decks.length === 0 ? (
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
                            disabled={busy || !activeDeck || !botDeck}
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
                            {decks.map((deck) => (
                                <li key={deck.id}>
                                    <S.ModalListItem
                                        type="button"
                                        $active={deck.id === botDeckId}
                                        onClick={() => {
                                            setBotDeckId(deck.id);
                                            assignDeckToPlayer('1', deck.id);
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
                    {!activeDeck && (
                        <S.PanelHint>{welcome.needActiveDeck}</S.PanelHint>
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
                            disabled={busy || !activeDeck}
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
                    showQuitToHome={false}
                    onClose={() => setOptionsOpen(false)}
                />
            )}
        </S.Root>
    );
};
