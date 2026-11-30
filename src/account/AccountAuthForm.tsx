import React, { useEffect, useState } from 'react';
import styled from 'styled-components';
import type { UiMessages } from '../i18n/ui/messages';
import { googleAuthStartUrl } from './api';
import { formatAuthError } from './formatAuthError';
import { GoogleButtonLabel } from './GoogleMark';
import type { AccountSession } from './useAccountSession';

type AccountCopy = UiMessages['options']['account'];

export type AuthFormMode = 'login' | 'register';

type FieldSlotProps = {
    label: string;
    children: React.ReactNode;
};

type AccountAuthFormProps = {
    copy: AccountCopy;
    session: AccountSession;
    initialMode?: AuthFormMode;
    /** Lien pour basculer connexion ↔ inscription (Options). Menu accueil = false. */
    showModeSwitch?: boolean;
    /** Affiche le bouton Google sous le formulaire (défaut : true si provider actif). */
    showGoogle?: boolean;
    /** Libellé du bouton principal (sinon login / register selon le mode). */
    submitLabel?: string;
    /** Affiché au-dessus du formulaire (ex. « connexion requise »). */
    notice?: string | null;
    /** Après login / inscription / reset réussis. */
    onSignedIn?: () => void;
    /** true pendant code / reset (pour masquer un Retour parent en double). */
    onVerificationPendingChange?: (pending: boolean) => void;
    Field: React.ComponentType<FieldSlotProps>;
    TextInput: React.ComponentType<
        React.InputHTMLAttributes<HTMLInputElement> & {
            style?: React.CSSProperties;
        }
    >;
    PrimaryButton: React.ComponentType<
        React.ButtonHTMLAttributes<HTMLButtonElement>
    >;
    SecondaryButton: React.ComponentType<
        React.ButtonHTMLAttributes<HTMLButtonElement>
    >;
    ErrorText: React.ComponentType<{ children: React.ReactNode }>;
    Hint?: React.ComponentType<{ children: React.ReactNode }>;
};

const PasswordWrap = styled.div`
    position: relative;
    width: 100%;
`;

const EyeButton = styled.button`
    appearance: none;
    position: absolute;
    top: 50%;
    right: 8px;
    transform: translateY(-50%);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: rgba(232, 230, 225, 0.7);
    cursor: pointer;

    &:hover:not(:disabled),
    &:focus-visible:not(:disabled) {
        color: #e8e6e1;
        background: rgba(255, 255, 255, 0.06);
        outline: none;
    }

    &:disabled {
        opacity: 0.45;
        cursor: default;
    }

    svg {
        width: 20px;
        height: 20px;
        display: block;
    }
`;

const Linkish = styled.button`
    appearance: none;
    border: none;
    background: transparent;
    color: rgba(232, 230, 225, 0.78);
    font: inherit;
    font-size: 0.92em;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
    padding: 0;
    align-self: flex-start;

    &:hover:not(:disabled),
    &:focus-visible:not(:disabled) {
        color: #e8e6e1;
        outline: none;
    }

    &:disabled {
        opacity: 0.45;
        cursor: default;
    }
`;

/** Aligné sur `assertPasswordPolicy` serveur. */
const REGISTER_PASSWORD_OK =
    /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,200}$/;

function EyeIcon({ open }: { open: boolean }) {
    if (open) {
        return (
            <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.75">
                <path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" />
                <circle cx="12" cy="12" r="2.75" />
            </svg>
        );
    }
    return (
        <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.75">
            <path d="M3 3l18 18" />
            <path d="M10.6 10.65a2.75 2.75 0 0 0 3.7 3.7" />
            <path d="M9.4 5.5A10.4 10.4 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.7 16.7 0 0 1-2.2 2.85" />
            <path d="M6.6 6.7A16.3 16.3 0 0 0 2.5 12S6 18.5 12 18.5c1.4 0 2.7-.3 3.85-.8" />
        </svg>
    );
}

function PasswordHint({
    Hint,
    text,
}: {
    Hint?: React.ComponentType<{ children: React.ReactNode }>;
    text: string;
}) {
    if (Hint) return <Hint>{text}</Hint>;
    return (
        <p
            style={{
                margin: 0,
                opacity: 0.75,
                fontSize: '0.92em',
                lineHeight: 1.35,
            }}
        >
            {text}
        </p>
    );
}

export const AccountAuthForm: React.FC<AccountAuthFormProps> = ({
    copy,
    session,
    initialMode = 'login',
    showModeSwitch = true,
    showGoogle = true,
    submitLabel,
    notice,
    onSignedIn,
    onVerificationPendingChange,
    Field,
    TextInput,
    PrimaryButton,
    SecondaryButton,
    ErrorText,
    Hint,
}) => {
    const [mode, setMode] = useState<AuthFormMode>(initialMode);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [pendingEmail, setPendingEmail] = useState<string | null>(null);
    const [verifyCode, setVerifyCode] = useState('');
    const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
    const [resendNotice, setResendNotice] = useState<string | null>(null);
    const [forgotStep, setForgotStep] = useState<null | 'email' | 'reset'>(
        null
    );
    const [resetPassword, setResetPassword] = useState('');
    const [resetConfirm, setResetConfirm] = useState('');
    const [showResetPassword, setShowResetPassword] = useState(false);

    const inSubflow = Boolean(pendingEmail) || forgotStep !== null;

    useEffect(() => {
        setMode(initialMode);
        setError(null);
        setPendingEmail(null);
        setVerifyCode('');
        setDevCodeHint(null);
        setResendNotice(null);
        setForgotStep(null);
        setResetPassword('');
        setResetConfirm('');
    }, [initialMode]);

    useEffect(() => {
        onVerificationPendingChange?.(inSubflow);
        return () => onVerificationPendingChange?.(false);
    }, [inSubflow, onVerificationPendingChange]);

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        setResendNotice(null);
        try {
            if (forgotStep === 'email') {
                const res = await session.forgotPassword(email.trim());
                if (!res.ok) {
                    setError(formatAuthError(res.error, copy.errors));
                    return;
                }
                setForgotStep('reset');
                setVerifyCode('');
                setDevCodeHint(res.devCode ?? null);
                setResendNotice(
                    copy.forgotSentHint.replace('{email}', res.email)
                );
                return;
            }

            if (forgotStep === 'reset') {
                if (!REGISTER_PASSWORD_OK.test(resetPassword)) {
                    setError(copy.errors.WEAK_PASSWORD);
                    return;
                }
                if (resetPassword !== resetConfirm) {
                    setError(copy.passwordMismatch);
                    return;
                }
                const res = await session.resetPassword(
                    email.trim(),
                    verifyCode.trim(),
                    resetPassword
                );
                if (!res.ok) {
                    setError(formatAuthError(res.error, copy.errors));
                    return;
                }
                onSignedIn?.();
                return;
            }

            if (pendingEmail) {
                const res = await session.verifyEmail(
                    pendingEmail,
                    verifyCode.trim()
                );
                if (!res.ok) {
                    setError(formatAuthError(res.error, copy.errors));
                    return;
                }
                onSignedIn?.();
                return;
            }

            if (mode === 'login') {
                const res = await session.login(email.trim(), password);
                if (!res.ok) {
                    setError(formatAuthError(res.error, copy.errors));
                    return;
                }
                onSignedIn?.();
                return;
            }

            if (!REGISTER_PASSWORD_OK.test(password)) {
                setError(copy.errors.WEAK_PASSWORD);
                return;
            }

            const res = await session.register(
                email.trim(),
                password,
                displayName.trim() || undefined
            );
            if (!res.ok) {
                setError(formatAuthError(res.error, copy.errors));
                return;
            }
            if (res.needsVerification) {
                setPendingEmail(res.email);
                setVerifyCode('');
                setDevCodeHint(res.devCode ?? null);
                return;
            }
            onSignedIn?.();
        } catch {
            setError(copy.errors.NETWORK);
        } finally {
            setBusy(false);
        }
    };

    const resend = async () => {
        setBusy(true);
        setError(null);
        setResendNotice(null);
        try {
            if (forgotStep === 'reset') {
                const res = await session.forgotPassword(email.trim());
                if (!res.ok) {
                    setError(formatAuthError(res.error, copy.errors));
                    return;
                }
                setDevCodeHint(res.devCode ?? null);
                setResendNotice(copy.resendSent);
                return;
            }
            if (!pendingEmail) return;
            const res = await session.resendVerification(pendingEmail);
            if (!res.ok) {
                setError(formatAuthError(res.error, copy.errors));
                return;
            }
            setDevCodeHint(res.devCode ?? null);
            setResendNotice(copy.resendSent);
        } catch {
            setError(copy.errors.NETWORK);
        } finally {
            setBusy(false);
        }
    };

    const formStyle: React.CSSProperties = {
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        width: '100%',
    };

    if (forgotStep === 'email') {
        return (
            <form
                onSubmit={(event) => {
                    void submit(event);
                }}
                style={formStyle}
            >
                {Hint ? <Hint>{copy.forgotHint}</Hint> : null}
                <Field label={copy.email}>
                    <TextInput
                        type="email"
                        value={email}
                        autoComplete="email"
                        required
                        disabled={busy}
                        onChange={(event) => setEmail(event.target.value)}
                    />
                </Field>
                {error && <ErrorText>{error}</ErrorText>}
                <PrimaryButton type="submit" disabled={busy}>
                    {copy.forgotSubmit}
                </PrimaryButton>
                <SecondaryButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        setForgotStep(null);
                        setError(null);
                        setResendNotice(null);
                        setDevCodeHint(null);
                    }}
                >
                    {copy.verifyBack}
                </SecondaryButton>
            </form>
        );
    }

    if (forgotStep === 'reset') {
        return (
            <form
                onSubmit={(event) => {
                    void submit(event);
                }}
                style={formStyle}
            >
                {Hint ? <Hint>{copy.resetHint}</Hint> : null}
                {Hint && resendNotice ? <Hint>{resendNotice}</Hint> : null}
                {Hint && import.meta.env.DEV && devCodeHint ? (
                    <Hint>{`DEV: ${devCodeHint}`}</Hint>
                ) : null}
                <Field label={copy.verifyCode}>
                    <TextInput
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        autoComplete="one-time-code"
                        value={verifyCode}
                        required
                        disabled={busy}
                        onChange={(event) =>
                            setVerifyCode(
                                event.target.value.replace(/\D/g, '').slice(0, 6)
                            )
                        }
                    />
                </Field>
                <Field label={copy.resetPassword}>
                    <PasswordWrap>
                        <TextInput
                            type={showResetPassword ? 'text' : 'password'}
                            value={resetPassword}
                            autoComplete="new-password"
                            required
                            minLength={8}
                            pattern="(?=.*[A-Za-z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}"
                            title={copy.errors.WEAK_PASSWORD}
                            disabled={busy}
                            style={{ paddingRight: 44 }}
                            onChange={(event) =>
                                setResetPassword(event.target.value)
                            }
                        />
                        <EyeButton
                            type="button"
                            disabled={busy}
                            aria-label={
                                showResetPassword
                                    ? copy.hidePassword
                                    : copy.showPassword
                            }
                            aria-pressed={showResetPassword}
                            onClick={() => setShowResetPassword((v) => !v)}
                        >
                            <EyeIcon open={showResetPassword} />
                        </EyeButton>
                    </PasswordWrap>
                </Field>
                <PasswordHint Hint={Hint} text={copy.passwordHint} />
                <Field label={copy.resetPasswordConfirm}>
                    <TextInput
                        type={showResetPassword ? 'text' : 'password'}
                        value={resetConfirm}
                        autoComplete="new-password"
                        required
                        minLength={8}
                        disabled={busy}
                        onChange={(event) =>
                            setResetConfirm(event.target.value)
                        }
                    />
                </Field>
                {error && <ErrorText>{error}</ErrorText>}
                <PrimaryButton type="submit" disabled={busy}>
                    {copy.resetSubmit}
                </PrimaryButton>
                <SecondaryButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        void resend();
                    }}
                >
                    {copy.resendCode}
                </SecondaryButton>
                <SecondaryButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        setForgotStep('email');
                        setVerifyCode('');
                        setResetPassword('');
                        setResetConfirm('');
                        setError(null);
                        setResendNotice(null);
                        setDevCodeHint(null);
                    }}
                >
                    {copy.verifyBack}
                </SecondaryButton>
            </form>
        );
    }

    if (pendingEmail) {
        return (
            <form
                onSubmit={(event) => {
                    void submit(event);
                }}
                style={formStyle}
            >
                {Hint ? (
                    <Hint>
                        {copy.verifyHint.replace('{email}', pendingEmail)}
                    </Hint>
                ) : null}
                {Hint && import.meta.env.DEV && devCodeHint ? (
                    <Hint>{`DEV: ${devCodeHint}`}</Hint>
                ) : null}
                {Hint && resendNotice ? <Hint>{resendNotice}</Hint> : null}
                <Field label={copy.verifyCode}>
                    <TextInput
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        autoComplete="one-time-code"
                        value={verifyCode}
                        required
                        disabled={busy}
                        onChange={(event) =>
                            setVerifyCode(
                                event.target.value.replace(/\D/g, '').slice(0, 6)
                            )
                        }
                    />
                </Field>
                {error && <ErrorText>{error}</ErrorText>}
                <PrimaryButton type="submit" disabled={busy}>
                    {copy.verifySubmit}
                </PrimaryButton>
                <SecondaryButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        void resend();
                    }}
                >
                    {copy.resendCode}
                </SecondaryButton>
                <SecondaryButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        setPendingEmail(null);
                        setVerifyCode('');
                        setDevCodeHint(null);
                        setResendNotice(null);
                        setError(null);
                    }}
                >
                    {copy.verifyBack}
                </SecondaryButton>
            </form>
        );
    }

    return (
        <form
            onSubmit={(event) => {
                void submit(event);
            }}
            style={formStyle}
        >
            {Hint && notice ? <Hint>{notice}</Hint> : null}
            {Hint && !notice ? <Hint>{copy.hint}</Hint> : null}
            {mode === 'register' && (
                <Field label={copy.displayName}>
                    <TextInput
                        type="text"
                        value={displayName}
                        maxLength={24}
                        autoComplete="nickname"
                        placeholder={copy.displayNamePlaceholder}
                        disabled={busy}
                        onChange={(event) =>
                            setDisplayName(event.target.value)
                        }
                    />
                </Field>
            )}
            <Field label={copy.email}>
                <TextInput
                    type="email"
                    value={email}
                    autoComplete="email"
                    required
                    disabled={busy}
                    onChange={(event) => setEmail(event.target.value)}
                />
            </Field>
            <Field label={copy.password}>
                <PasswordWrap>
                    <TextInput
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        autoComplete={
                            mode === 'login'
                                ? 'current-password'
                                : 'new-password'
                        }
                        required
                        minLength={8}
                        pattern={
                            mode === 'register'
                                ? '(?=.*[A-Za-z])(?=.*\\d)(?=.*[^A-Za-z0-9]).{8,}'
                                : undefined
                        }
                        title={
                            mode === 'register'
                                ? copy.errors.WEAK_PASSWORD
                                : undefined
                        }
                        disabled={busy}
                        style={{ paddingRight: 44 }}
                        onChange={(event) => {
                            const next = event.target.value;
                            setPassword(next);
                            if (
                                mode === 'register' &&
                                error === copy.errors.WEAK_PASSWORD &&
                                REGISTER_PASSWORD_OK.test(next)
                            ) {
                                setError(null);
                            }
                        }}
                    />
                    <EyeButton
                        type="button"
                        disabled={busy}
                        aria-label={
                            showPassword
                                ? copy.hidePassword
                                : copy.showPassword
                        }
                        aria-pressed={showPassword}
                        onClick={() => setShowPassword((v) => !v)}
                    >
                        <EyeIcon open={showPassword} />
                    </EyeButton>
                </PasswordWrap>
            </Field>
            {mode === 'register' ? (
                <PasswordHint Hint={Hint} text={copy.passwordHint} />
            ) : null}
            {mode === 'login' ? (
                <Linkish
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        setForgotStep('email');
                        setError(null);
                        setPassword('');
                    }}
                >
                    {copy.forgotPassword}
                </Linkish>
            ) : null}
            {error && <ErrorText>{error}</ErrorText>}
            <PrimaryButton type="submit" disabled={busy}>
                {submitLabel ??
                    (mode === 'login' ? copy.login : copy.register)}
            </PrimaryButton>
            {showGoogle && session.providers.google && (
                <SecondaryButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        window.location.href = googleAuthStartUrl();
                    }}
                >
                    <GoogleButtonLabel>
                        {copy.continueGoogle}
                    </GoogleButtonLabel>
                </SecondaryButton>
            )}
            {showModeSwitch && (
                <SecondaryButton
                    type="button"
                    disabled={busy}
                    onClick={() => {
                        setError(null);
                        setForgotStep(null);
                        setMode((m) =>
                            m === 'login' ? 'register' : 'login'
                        );
                    }}
                >
                    {mode === 'login'
                        ? copy.switchToRegister
                        : copy.switchToLogin}
                </SecondaryButton>
            )}
        </form>
    );
};
