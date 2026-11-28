import type { UiMessages } from '../i18n/ui/messages';

type AuthErrors = UiMessages['options']['account']['errors'];

const KNOWN: (keyof AuthErrors)[] = [
    'INVALID_EMAIL',
    'WEAK_PASSWORD',
    'EMAIL_TAKEN',
    'INVALID_CREDENTIALS',
    'GOOGLE_AUTH_FAILED',
    'NETWORK',
    'UNKNOWN',
];

export function formatAuthError(
    code: string | undefined,
    errors: AuthErrors
): string {
    if (!code) return errors.UNKNOWN;
    if (code.startsWith('GOOGLE_')) return errors.GOOGLE_AUTH_FAILED;
    if (code.startsWith('HTTP_') || code === 'Failed to fetch') {
        return errors.NETWORK;
    }
    if ((KNOWN as string[]).includes(code)) {
        return errors[code as keyof AuthErrors];
    }
    return errors.UNKNOWN;
}
