import type { UiMessages } from '../i18n/ui/messages';

type AuthErrors = UiMessages['options']['account']['errors'];

const KNOWN: (keyof AuthErrors)[] = [
    'INVALID_EMAIL',
    'WEAK_PASSWORD',
    'EMAIL_TAKEN',
    'INVALID_CREDENTIALS',
    'EMAIL_NOT_VERIFIED',
    'INVALID_CODE',
    'CODE_EXPIRED',
    'RATE_LIMITED',
    'PENDING_NOT_FOUND',
    'MAIL_NOT_CONFIGURED',
    'MAIL_SEND_FAILED',
    'WRONG_PASSWORD',
    'NO_PASSWORD',
    'GOOGLE_AUTH_FAILED',
    'NETWORK',
    'API_UNAVAILABLE',
    'UNKNOWN',
];

export function formatAuthError(
    code: string | undefined,
    errors: AuthErrors
): string {
    if (!code) return errors.UNKNOWN;
    if (code.startsWith('GOOGLE_')) return errors.GOOGLE_AUTH_FAILED;
    if (code === 'Failed to fetch') return errors.NETWORK;

    const http = /^HTTP_(\d+)$/.exec(code);
    if (http) {
        const status = Number(http[1]);
        if (status === 405 || status === 502 || status === 503 || status === 504) {
            return errors.API_UNAVAILABLE;
        }
        if (status >= 500) return errors.API_UNAVAILABLE;
        if (status === 0) return errors.NETWORK;
        return errors.UNKNOWN;
    }

    if ((KNOWN as string[]).includes(code)) {
        return errors[code as keyof AuthErrors];
    }
    return errors.UNKNOWN;
}
