import React, { useEffect, useState } from 'react';
import { updateAccountProfile } from '../../../../account/api';
import { AccountAuthForm } from '../../../../account/AccountAuthForm';
import { ContactsPanel } from '../../../../account/ContactsPanel';
import { formatAuthError } from '../../../../account/formatAuthError';
import {
    PasswordEyeToggle,
    PasswordWrap,
} from '../../../../account/PasswordVisibility';
import { applyAccountToLocalProfile } from '../../../../account/syncLocalProfile';
import { useAccountSession } from '../../../../account/useAccountSession';
import {
    enterFullscreen,
    exitFullscreen,
    isFullscreen,
} from '../../../../utils/fullscreen';
import { usePreferences } from '../../../../contexts/PreferencesContext';
import {
    LANGUAGE_NATIVE_LABELS,
    SUPPORTED_LANGUAGES,
    type SupportedLanguage,
    isSupportedLanguage,
} from '../../../../i18n/languages';
import { getUiMessages } from '../../../../i18n/ui';
import {
    loadSessionProfile,
    MAX_DISPLAY_NAME_LENGTH,
    normalizeDisplayName,
    saveSessionProfile,
    SESSION_AVATARS,
    type SessionAvatarId,
    type SessionProfile,
} from '../../../../session/playerProfile';
import * as S from './styles';

/** Aligné sur `assertPasswordPolicy` serveur. */
const PASSWORD_OK =
    /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,200}$/;

export type OptionsTabId = 'display' | 'audio' | 'language' | 'account';

export interface OptionsModalProps {
    onClose: () => void;
    /** Affiche « retour à l’accueil » (masqué sur l’écran d’accueil lui‑même). */
    showQuitToHome?: boolean;
    /** Onglet initial (ex. deep-link depuis un toaster contacts). */
    initialTab?: OptionsTabId;
    /** Sous-vue compte initiale. */
    initialAccountSubView?: 'main' | 'contacts';
}

const TAB_IDS: OptionsTabId[] = [
    'display',
    'audio',
    'language',
    'account',
];

function goToWelcome() {
    const url = new URL(window.location.href);
    url.search = '';
    window.location.href = url.toString();
}

export const OptionsModal: React.FC<OptionsModalProps> = ({
    onClose,
    showQuitToHome = true,
    initialTab = 'display',
    initialAccountSubView = 'main',
}) => {
    const {
        uiLanguage,
        cardLanguage,
        setUiLanguage,
        setCardLanguage,
    } = usePreferences();
    const t = getUiMessages(uiLanguage);
    const account = useAccountSession();

    const [tab, setTab] = useState<OptionsTabId>(initialTab);
    const [fullscreen, setFullscreen] = useState(() => isFullscreen());
    const [musicEnabled, setMusicEnabled] = useState(true);
    const [masterVolume, setMasterVolume] = useState(70);
    const [musicVolume, setMusicVolume] = useState(50);
    const [sfxVolume, setSfxVolume] = useState(80);
    const [quitConfirm, setQuitConfirm] = useState(false);
    const [sessionProfile, setSessionProfile] = useState<SessionProfile>(() =>
        loadSessionProfile()
    );
    const [displayNameDraft, setDisplayNameDraft] = useState(
        () => loadSessionProfile().name
    );
    const [avatarDraft, setAvatarDraft] = useState(
        () => loadSessionProfile().avatarId
    );
    const [profileBusy, setProfileBusy] = useState(false);
    const [profileNotice, setProfileNotice] = useState<string | null>(null);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [passwordBusy, setPasswordBusy] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [showCurrentPassword, setShowCurrentPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [accountSubView, setAccountSubView] = useState<'main' | 'contacts'>(
        initialAccountSubView
    );

    const syncDraftsFromSaved = (profile: SessionProfile) => {
        setSessionProfile(profile);
        setDisplayNameDraft(profile.name);
        setAvatarDraft(profile.avatarId);
        setProfileNotice(null);
    };

    useEffect(() => {
        if (!account.user) return;
        applyAccountToLocalProfile(account.user);
        syncDraftsFromSaved(loadSessionProfile());
    }, [account.user]);

    const profileDirty =
        normalizeDisplayName(displayNameDraft) !== sessionProfile.name ||
        avatarDraft !== sessionProfile.avatarId;

    const closeOptions = () => {
        // Fermer sans enregistrer les brouillons.
        syncDraftsFromSaved(loadSessionProfile());
        onClose();
    };

    const saveProfile = async () => {
        const next: SessionProfile = {
            name: normalizeDisplayName(displayNameDraft),
            avatarId: avatarDraft,
        };
        setProfileBusy(true);
        setProfileNotice(null);
        try {
            if (account.user) {
                const res = await updateAccountProfile({
                    displayName: next.name,
                    avatarId: String(next.avatarId),
                });
                if (!res.ok) {
                    setProfileNotice(t.options.account.profileSaveFailed);
                    return;
                }
                applyAccountToLocalProfile(res.user);
                await account.refresh();
            } else {
                saveSessionProfile(next);
            }
            syncDraftsFromSaved(loadSessionProfile());
            setProfileNotice(t.options.account.profileSaved);
        } catch {
            setProfileNotice(t.options.account.profileSaveFailed);
        } finally {
            setProfileBusy(false);
        }
    };

    const savePassword = async () => {
        setPasswordBusy(true);
        setPasswordError(null);
        try {
            if (!PASSWORD_OK.test(newPassword)) {
                setPasswordError(t.options.account.errors.WEAK_PASSWORD);
                return;
            }
            if (newPassword !== confirmPassword) {
                setPasswordError(t.options.account.passwordMismatch);
                return;
            }
            const res = await account.changePassword(
                currentPassword,
                newPassword
            );
            if (!res.ok) {
                setPasswordError(
                    formatAuthError(res.error, t.options.account.errors)
                );
                return;
            }
            // Sécurité : déconnexion après changement (sessions déjà invalidées serveur).
            await account.logout();
        } catch {
            setPasswordError(t.options.account.errors.NETWORK);
        } finally {
            setPasswordBusy(false);
        }
    };

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.preventDefault();
            event.stopPropagation();
            closeOptions();
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [onClose]);

    useEffect(() => {
        const syncFullscreen = () => {
            setFullscreen(isFullscreen());
        };
        document.addEventListener('fullscreenchange', syncFullscreen);
        return () =>
            document.removeEventListener('fullscreenchange', syncFullscreen);
    }, []);

    const handleFullscreenChange = async (
        event: React.ChangeEvent<HTMLInputElement>
    ) => {
        const wantFullscreen = event.target.checked;
        try {
            if (wantFullscreen) {
                await enterFullscreen();
            } else {
                await exitFullscreen();
            }
        } catch {
            setFullscreen(isFullscreen());
        }
    };

    const onSelectLanguage = (
        which: 'ui' | 'cards',
        value: string
    ) => {
        if (!isSupportedLanguage(value)) return;
        if (which === 'ui') setUiLanguage(value);
        else setCardLanguage(value);
    };

    return (
        <S.Backdrop
            role="dialog"
            aria-modal="true"
            aria-label={t.options.title}
            onClick={closeOptions}
        >
            <S.Panel onClick={(event) => event.stopPropagation()}>
                <S.Header>
                    <S.Title>{t.options.title}</S.Title>
                    <S.CloseButton
                        type="button"
                        aria-label={t.options.closeAria}
                        onClick={closeOptions}
                    >
                        ×
                    </S.CloseButton>
                </S.Header>

                <S.Body>
                    <S.TabList aria-label={t.options.categoriesAria}>
                        {TAB_IDS.map((id) => (
                            <S.TabButton
                                key={id}
                                type="button"
                                $active={tab === id}
                                onClick={() => {
                                    setTab(id);
                                    if (id !== 'account') {
                                        setAccountSubView('main');
                                    }
                                    setQuitConfirm(false);
                                }}
                            >
                                {t.options.tabs[id]}
                            </S.TabButton>
                        ))}
                    </S.TabList>

                    <S.Content>
                        {tab === 'display' && (
                            <>
                                <S.SectionTitle>
                                    {t.options.display.title}
                                </S.SectionTitle>
                                <S.SectionHint>
                                    {t.options.display.hint}
                                </S.SectionHint>
                                <S.FieldGroup>
                                    <S.ToggleRow>
                                        <div>
                                            <S.Label htmlFor="options-fullscreen">
                                                {t.options.display.fullscreen}
                                            </S.Label>
                                            <div>
                                                <S.Hint>
                                                    {
                                                        t.options.display
                                                            .fullscreenHint
                                                    }
                                                </S.Hint>
                                            </div>
                                        </div>
                                        <S.Checkbox
                                            id="options-fullscreen"
                                            checked={fullscreen}
                                            onChange={handleFullscreenChange}
                                        />
                                    </S.ToggleRow>
                                </S.FieldGroup>
                                <S.PlaceholderNote>
                                    {t.options.display.laterNote}
                                </S.PlaceholderNote>
                            </>
                        )}

                        {tab === 'audio' && (
                            <>
                                <S.SectionTitle>
                                    {t.options.audio.title}
                                </S.SectionTitle>
                                <S.SectionHint>
                                    {t.options.audio.hint}
                                </S.SectionHint>
                                <S.FieldGroup>
                                    <S.ToggleRow>
                                        <div>
                                            <S.Label htmlFor="options-music">
                                                {t.options.audio.music}
                                            </S.Label>
                                            <div>
                                                <S.Hint>
                                                    {t.options.audio.musicHint}
                                                </S.Hint>
                                            </div>
                                        </div>
                                        <S.Checkbox
                                            id="options-music"
                                            checked={musicEnabled}
                                            onChange={(event) =>
                                                setMusicEnabled(
                                                    event.target.checked
                                                )
                                            }
                                        />
                                    </S.ToggleRow>

                                    <S.Field>
                                        <S.SliderRow>
                                            <S.Label htmlFor="options-master">
                                                {t.options.audio.master}
                                            </S.Label>
                                            <S.Slider
                                                id="options-master"
                                                value={masterVolume}
                                                onChange={(event) =>
                                                    setMasterVolume(
                                                        Number(
                                                            event.target.value
                                                        )
                                                    )
                                                }
                                            />
                                            <S.SliderValue>
                                                {masterVolume}%
                                            </S.SliderValue>
                                        </S.SliderRow>
                                    </S.Field>

                                    <S.Field>
                                        <S.SliderRow>
                                            <S.Label htmlFor="options-music-vol">
                                                {t.options.audio.musicVolume}
                                            </S.Label>
                                            <S.Slider
                                                id="options-music-vol"
                                                value={musicVolume}
                                                disabled={!musicEnabled}
                                                onChange={(event) =>
                                                    setMusicVolume(
                                                        Number(
                                                            event.target.value
                                                        )
                                                    )
                                                }
                                            />
                                            <S.SliderValue>
                                                {musicVolume}%
                                            </S.SliderValue>
                                        </S.SliderRow>
                                    </S.Field>

                                    <S.Field>
                                        <S.SliderRow>
                                            <S.Label htmlFor="options-sfx">
                                                {t.options.audio.sfx}
                                            </S.Label>
                                            <S.Slider
                                                id="options-sfx"
                                                value={sfxVolume}
                                                onChange={(event) =>
                                                    setSfxVolume(
                                                        Number(
                                                            event.target.value
                                                        )
                                                    )
                                                }
                                            />
                                            <S.SliderValue>
                                                {sfxVolume}%
                                            </S.SliderValue>
                                        </S.SliderRow>
                                    </S.Field>
                                </S.FieldGroup>
                            </>
                        )}

                        {tab === 'language' && (
                            <>
                                <S.SectionTitle>
                                    {t.options.language.title}
                                </S.SectionTitle>
                                <S.SectionHint>
                                    {t.options.language.hint}
                                </S.SectionHint>
                                <S.FieldGroup>
                                    <S.Field>
                                        <S.Label htmlFor="options-ui-lang">
                                            {t.options.language.ui}
                                        </S.Label>
                                        <S.Select
                                            id="options-ui-lang"
                                            value={uiLanguage}
                                            onChange={(event) =>
                                                onSelectLanguage(
                                                    'ui',
                                                    event.target.value
                                                )
                                            }
                                        >
                                            {SUPPORTED_LANGUAGES.map(
                                                (lang: SupportedLanguage) => (
                                                    <option
                                                        key={lang}
                                                        value={lang}
                                                    >
                                                        {
                                                            LANGUAGE_NATIVE_LABELS[
                                                                lang
                                                            ]
                                                        }
                                                    </option>
                                                )
                                            )}
                                        </S.Select>
                                    </S.Field>
                                    <S.Field>
                                        <S.Label htmlFor="options-card-lang">
                                            {t.options.language.cards}
                                        </S.Label>
                                        <S.Hint>
                                            {t.options.language.cardsHint}
                                        </S.Hint>
                                        <S.Select
                                            id="options-card-lang"
                                            value={cardLanguage}
                                            onChange={(event) =>
                                                onSelectLanguage(
                                                    'cards',
                                                    event.target.value
                                                )
                                            }
                                        >
                                            {SUPPORTED_LANGUAGES.map(
                                                (lang: SupportedLanguage) => (
                                                    <option
                                                        key={lang}
                                                        value={lang}
                                                    >
                                                        {
                                                            LANGUAGE_NATIVE_LABELS[
                                                                lang
                                                            ]
                                                        }
                                                    </option>
                                                )
                                            )}
                                        </S.Select>
                                    </S.Field>
                                </S.FieldGroup>
                            </>
                        )}

                        {tab === 'account' && (
                            <>
                                {account.user &&
                                accountSubView === 'contacts' ? (
                                    <ContactsPanel
                                        copy={t.options.account.contactsPanel}
                                        onBack={() =>
                                            setAccountSubView('main')
                                        }
                                        chrome={{
                                            FieldGroup: S.FieldGroup,
                                            Field: S.Field,
                                            Label: S.Label,
                                            TextInput: S.TextInput,
                                            Hint: S.Hint,
                                            GhostButton: S.GhostButton,
                                            SectionTitle: S.SectionTitle,
                                        }}
                                    />
                                ) : (
                                    <>
                                <S.SectionTitle>
                                    {t.options.account.title}
                                </S.SectionTitle>
                                {account.user ? (
                                    <S.SectionHint>
                                        {t.options.account.signedInAs.replace(
                                            '{email}',
                                            account.user.email
                                        )}
                                    </S.SectionHint>
                                ) : (
                                    <AccountAuthForm
                                        copy={t.options.account}
                                        session={account}
                                        Field={({ label, children }) => (
                                            <S.Field>
                                                <S.Label>{label}</S.Label>
                                                {children}
                                            </S.Field>
                                        )}
                                        TextInput={S.TextInput}
                                        PrimaryButton={S.GhostButton}
                                        SecondaryButton={S.GhostButton}
                                        ErrorText={({ children }) => (
                                            <S.Hint
                                                style={{ color: '#ff8f8f' }}
                                            >
                                                {children}
                                            </S.Hint>
                                        )}
                                        Hint={({ children }) => (
                                            <S.SectionHint>
                                                {children}
                                            </S.SectionHint>
                                        )}
                                    />
                                )}
                                <S.FieldGroup>
                                    <S.Field>
                                        <S.Label htmlFor="session-display-name">
                                            {t.options.account.displayName}
                                        </S.Label>
                                        <S.Hint>
                                            {t.options.account.displayNameHint}
                                        </S.Hint>
                                        <S.TextInput
                                            id="session-display-name"
                                            type="text"
                                            value={displayNameDraft}
                                            maxLength={MAX_DISPLAY_NAME_LENGTH}
                                            placeholder={
                                                t.options.account
                                                    .displayNamePlaceholder
                                            }
                                            autoComplete="nickname"
                                            onChange={(event) => {
                                                setProfileNotice(null);
                                                setDisplayNameDraft(
                                                    event.target.value.slice(
                                                        0,
                                                        MAX_DISPLAY_NAME_LENGTH
                                                    )
                                                );
                                            }}
                                        />
                                    </S.Field>
                                    <S.Field>
                                        <S.Label>
                                            {t.options.account.avatar}
                                        </S.Label>
                                        <S.AvatarGrid
                                            role="listbox"
                                            aria-label={
                                                t.options.account.avatar
                                            }
                                        >
                                            {SESSION_AVATARS.map((avatar) => {
                                                const selected =
                                                    avatarDraft === avatar.id;
                                                return (
                                                    <S.AvatarOption
                                                        key={avatar.id}
                                                        type="button"
                                                        role="option"
                                                        aria-selected={
                                                            selected
                                                        }
                                                        $selected={selected}
                                                        title={avatar.id}
                                                        onClick={() => {
                                                            setProfileNotice(
                                                                null
                                                            );
                                                            setAvatarDraft(
                                                                avatar.id as SessionAvatarId
                                                            );
                                                        }}
                                                    >
                                                        <S.AvatarImage
                                                            src={`/${avatar.path}`}
                                                            alt=""
                                                            loading="lazy"
                                                        />
                                                    </S.AvatarOption>
                                                );
                                            })}
                                        </S.AvatarGrid>
                                    </S.Field>
                                    {profileDirty && (
                                        <S.Hint>
                                            {
                                                t.options.account
                                                    .profileUnsavedHint
                                            }
                                        </S.Hint>
                                    )}
                                    {profileNotice && (
                                        <S.Hint>{profileNotice}</S.Hint>
                                    )}
                                    <S.GhostButton
                                        type="button"
                                        disabled={
                                            profileBusy || !profileDirty
                                        }
                                        onClick={() => {
                                            void saveProfile();
                                        }}
                                    >
                                        {t.options.account.saveProfile}
                                    </S.GhostButton>
                                </S.FieldGroup>
                                {account.user?.hasPassword ? (
                                    <S.FieldGroup>
                                        <S.SectionTitle>
                                            {
                                                t.options.account
                                                    .changePasswordTitle
                                            }
                                        </S.SectionTitle>
                                        <S.Field>
                                            <S.Label>
                                                {
                                                    t.options.account
                                                        .currentPassword
                                                }
                                            </S.Label>
                                            <PasswordWrap
                                                style={{ maxWidth: 320 }}
                                            >
                                                <S.TextInput
                                                    type={
                                                        showCurrentPassword
                                                            ? 'text'
                                                            : 'password'
                                                    }
                                                    value={currentPassword}
                                                    autoComplete="current-password"
                                                    disabled={passwordBusy}
                                                    style={{
                                                        maxWidth: 'none',
                                                        paddingRight: 44,
                                                    }}
                                                    onChange={(event) => {
                                                        setPasswordError(null);
                                                        setCurrentPassword(
                                                            event.target.value
                                                        );
                                                    }}
                                                />
                                                <PasswordEyeToggle
                                                    open={showCurrentPassword}
                                                    disabled={passwordBusy}
                                                    showLabel={
                                                        t.options.account
                                                            .showPassword
                                                    }
                                                    hideLabel={
                                                        t.options.account
                                                            .hidePassword
                                                    }
                                                    onToggle={() =>
                                                        setShowCurrentPassword(
                                                            (v) => !v
                                                        )
                                                    }
                                                />
                                            </PasswordWrap>
                                        </S.Field>
                                        <S.Field>
                                            <S.Label>
                                                {t.options.account.newPassword}
                                            </S.Label>
                                            <PasswordWrap
                                                style={{ maxWidth: 320 }}
                                            >
                                                <S.TextInput
                                                    type={
                                                        showNewPassword
                                                            ? 'text'
                                                            : 'password'
                                                    }
                                                    value={newPassword}
                                                    autoComplete="new-password"
                                                    minLength={8}
                                                    disabled={passwordBusy}
                                                    style={{
                                                        maxWidth: 'none',
                                                        paddingRight: 44,
                                                    }}
                                                    onChange={(event) => {
                                                        setPasswordError(null);
                                                        setNewPassword(
                                                            event.target.value
                                                        );
                                                    }}
                                                />
                                                <PasswordEyeToggle
                                                    open={showNewPassword}
                                                    disabled={passwordBusy}
                                                    showLabel={
                                                        t.options.account
                                                            .showPassword
                                                    }
                                                    hideLabel={
                                                        t.options.account
                                                            .hidePassword
                                                    }
                                                    onToggle={() =>
                                                        setShowNewPassword(
                                                            (v) => !v
                                                        )
                                                    }
                                                />
                                            </PasswordWrap>
                                        </S.Field>
                                        <S.Hint>
                                            {t.options.account.passwordHint}
                                        </S.Hint>
                                        <S.Field>
                                            <S.Label>
                                                {
                                                    t.options.account
                                                        .confirmPassword
                                                }
                                            </S.Label>
                                            <S.TextInput
                                                type={
                                                    showNewPassword
                                                        ? 'text'
                                                        : 'password'
                                                }
                                                value={confirmPassword}
                                                autoComplete="new-password"
                                                minLength={8}
                                                disabled={passwordBusy}
                                                onChange={(event) => {
                                                    setPasswordError(null);
                                                    setConfirmPassword(
                                                        event.target.value
                                                    );
                                                }}
                                            />
                                        </S.Field>
                                        {passwordError && (
                                            <S.Hint
                                                style={{ color: '#ff8f8f' }}
                                            >
                                                {passwordError}
                                            </S.Hint>
                                        )}
                                        <S.GhostButton
                                            type="button"
                                            disabled={
                                                passwordBusy ||
                                                !currentPassword ||
                                                !newPassword ||
                                                !confirmPassword
                                            }
                                            onClick={() => {
                                                void savePassword();
                                            }}
                                        >
                                            {
                                                t.options.account
                                                    .changePasswordSubmit
                                            }
                                        </S.GhostButton>
                                    </S.FieldGroup>
                                ) : null}
                                <S.AccountList>
                                    {account.user && (
                                        <S.AccountItem
                                            type="button"
                                            onClick={() =>
                                                setAccountSubView('contacts')
                                            }
                                        >
                                            <S.AccountItemTitle>
                                                {t.options.account.contacts}
                                            </S.AccountItemTitle>
                                            <S.AccountItemHint>
                                                {
                                                    t.options.account
                                                        .contactsHint
                                                }
                                            </S.AccountItemHint>
                                        </S.AccountItem>
                                    )}
                                    <S.AccountItem
                                        type="button"
                                        onClick={() => {
                                            const url = new URL(
                                                window.location.href
                                            );
                                            url.searchParams.set(
                                                'view',
                                                'decks'
                                            );
                                            url.searchParams.delete('local');
                                            window.location.href =
                                                url.toString();
                                        }}
                                    >
                                        <S.AccountItemTitle>
                                            {t.options.account.decks}
                                        </S.AccountItemTitle>
                                        <S.AccountItemHint>
                                            {t.options.account.decksHint}
                                        </S.AccountItemHint>
                                    </S.AccountItem>
                                    {account.user && (
                                        <S.AccountItem
                                            type="button"
                                            onClick={() => {
                                                void account.logout();
                                            }}
                                        >
                                            <S.AccountItemTitle>
                                                {t.options.account.logout}
                                            </S.AccountItemTitle>
                                            <S.AccountItemHint>
                                                {account.user.email}
                                            </S.AccountItemHint>
                                        </S.AccountItem>
                                    )}
                                </S.AccountList>
                                    </>
                                )}
                            </>
                        )}
                    </S.Content>
                </S.Body>

                <S.Footer>
                    {!quitConfirm ? (
                        <>
                            <S.GhostButton
                                type="button"
                                onClick={closeOptions}
                            >
                                {t.options.close}
                            </S.GhostButton>
                            {showQuitToHome && (
                                <S.DangerButton
                                    type="button"
                                    onClick={() => setQuitConfirm(true)}
                                >
                                    {t.options.quit}
                                </S.DangerButton>
                            )}
                        </>
                    ) : (
                        <S.QuitConfirm>
                            <S.QuitPrompt>
                                {t.options.quitPrompt}
                            </S.QuitPrompt>
                            <S.GhostButton
                                type="button"
                                onClick={() => setQuitConfirm(false)}
                            >
                                {t.options.cancel}
                            </S.GhostButton>
                            <S.DangerButton
                                type="button"
                                onClick={() => {
                                    goToWelcome();
                                }}
                            >
                                {t.options.confirm}
                            </S.DangerButton>
                        </S.QuitConfirm>
                    )}
                </S.Footer>
            </S.Panel>
        </S.Backdrop>
    );
};
