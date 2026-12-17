import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
    changePasswordAccount,
    fetchAuthProviders,
    fetchMe,
    forgotPasswordAccount,
    loginAccount,
    logoutAccount,
    registerAccount,
    resendVerificationEmail,
    resetPasswordAccount,
    verifyEmailAccount,
    type AccountUser,
    type AuthProviders,
} from './api';
import { applyAccountToLocalProfile } from './syncLocalProfile';
import { homePath } from '../app/paths';

/** Sync soft entre plusieurs instances du hook (Welcome + Options). */
export const ACCOUNT_LOGOUT_EVENT = 'lotr:account-logout';

export type AccountSession = {
    user: AccountUser | null;
    providers: AuthProviders;
    loading: boolean;
    refresh: () => Promise<AccountUser | null>;
    login: (email: string, password: string) => Promise<
        { ok: true } | { ok: false; error: string }
    >;
    register: (
        email: string,
        password: string,
        displayName?: string
    ) => Promise<
        | { ok: true; needsVerification?: false }
        | {
              ok: true;
              needsVerification: true;
              email: string;
              devCode?: string;
          }
        | { ok: false; error: string }
    >;
    verifyEmail: (
        email: string,
        code: string
    ) => Promise<{ ok: true } | { ok: false; error: string }>;
    resendVerification: (
        email: string
    ) => Promise<
        | { ok: true; email: string; devCode?: string }
        | { ok: false; error: string }
    >;
    forgotPassword: (
        email: string
    ) => Promise<
        | { ok: true; email: string; devCode?: string }
        | { ok: false; error: string }
    >;
    resetPassword: (
        email: string,
        code: string,
        password: string
    ) => Promise<{ ok: true } | { ok: false; error: string }>;
    changePassword: (
        currentPassword: string,
        newPassword: string
    ) => Promise<{ ok: true } | { ok: false; error: string }>;
    logout: () => Promise<void>;
};

function consumeAuthQuery(): 'ok' | 'error' | null {
    const url = new URL(window.location.href);
    const auth = url.searchParams.get('auth');
    if (auth !== 'ok' && auth !== 'error') return null;
    url.searchParams.delete('auth');
    const err = url.searchParams.get('error');
    if (err) url.searchParams.delete('error');
    window.history.replaceState({}, '', url.toString());
    return auth;
}

export function useAccountSession(): AccountSession {
    const navigate = useNavigate();
    const [user, setUser] = useState<AccountUser | null>(null);
    const [providers, setProviders] = useState<AuthProviders>({
        google: false,
    });
    const [loading, setLoading] = useState(true);

    const refresh = useCallback(async () => {
        const [me, prov] = await Promise.all([
            fetchMe(),
            fetchAuthProviders(),
        ]);
        setProviders(prov);
        if (me) applyAccountToLocalProfile(me);
        setUser(me);
        setLoading(false);
        return me;
    }, []);

    useEffect(() => {
        const oauth = consumeAuthQuery();
        void refresh().then((me) => {
            if (oauth === 'ok' && me) applyAccountToLocalProfile(me);
        });
    }, [refresh]);

    useEffect(() => {
        const onLogout = () => setUser(null);
        window.addEventListener(ACCOUNT_LOGOUT_EVENT, onLogout);
        return () =>
            window.removeEventListener(ACCOUNT_LOGOUT_EVENT, onLogout);
    }, []);

    const login = useCallback(
        async (email: string, password: string) => {
            const res = await loginAccount({ email, password });
            if (!res.ok) return res;
            applyAccountToLocalProfile(res.user);
            setUser(res.user);
            return { ok: true as const };
        },
        []
    );

    const register = useCallback(
        async (email: string, password: string, displayName?: string) => {
            const res = await registerAccount({
                email,
                password,
                displayName,
            });
            if (!res.ok) return res;
            if (res.needsVerification) {
                return {
                    ok: true as const,
                    needsVerification: true as const,
                    email: res.email,
                    ...(res.devCode ? { devCode: res.devCode } : {}),
                };
            }
            applyAccountToLocalProfile(res.user);
            setUser(res.user);
            return { ok: true as const, needsVerification: false as const };
        },
        []
    );

    const verifyEmail = useCallback(async (email: string, code: string) => {
        const res = await verifyEmailAccount({ email, code });
        if (!res.ok) return res;
        applyAccountToLocalProfile(res.user);
        setUser(res.user);
        return { ok: true as const };
    }, []);

    const resendVerification = useCallback(async (email: string) => {
        return resendVerificationEmail({ email });
    }, []);

    const forgotPassword = useCallback(async (email: string) => {
        return forgotPasswordAccount({ email });
    }, []);

    const resetPassword = useCallback(
        async (email: string, code: string, password: string) => {
            const res = await resetPasswordAccount({ email, code, password });
            if (!res.ok) return res;
            applyAccountToLocalProfile(res.user);
            setUser(res.user);
            return { ok: true as const };
        },
        []
    );

    const changePassword = useCallback(
        async (currentPassword: string, newPassword: string) => {
            const res = await changePasswordAccount({
                currentPassword,
                newPassword,
            });
            if (!res.ok) return res;
            // Serveur invalide les sessions : ne pas garder l’utilisateur local.
            setUser(null);
            return { ok: true as const };
        },
        []
    );

    const logout = useCallback(async () => {
        await logoutAccount();
        setUser(null);
        // Welcome et Options ont chacun leur hook : événement + soft nav.
        window.dispatchEvent(new Event(ACCOUNT_LOGOUT_EVENT));
        navigate(homePath());
    }, [navigate]);

    return {
        user,
        providers,
        loading,
        refresh,
        login,
        register,
        verifyEmail,
        resendVerification,
        forgotPassword,
        resetPassword,
        changePassword,
        logout,
    };
}
