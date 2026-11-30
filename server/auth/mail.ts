/** Envoi des codes de vérif via Resend (API HTTP). */

export function isMailConfigured(): boolean {
    return Boolean(process.env.RESEND_API_KEY?.trim());
}

/** Sans clé API : mode DEV (log + `devCode` côté route). Prod → erreur. */
export function isMailDevFallback(): boolean {
    return !isMailConfigured() && process.env.NODE_ENV !== 'production';
}

function fromAddress(): string {
    const from = process.env.RESEND_FROM?.trim();
    return from || 'LOTR TCG <onboarding@resend.dev>';
}

export async function sendVerificationEmail(
    to: string,
    code: string
): Promise<void> {
    const key = process.env.RESEND_API_KEY?.trim();
    if (!key) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('MAIL_NOT_CONFIGURED');
        }
        console.info(`[mail:dev] code de vérification pour ${to} : ${code}`);
        return;
    }

    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            from: fromAddress(),
            to: [to],
            subject: 'LOTR TCG — code de vérification',
            text: [
                'Votre code de vérification pour créer un compte LOTR TCG :',
                '',
                code,
                '',
                'Ce code expire dans 15 minutes.',
                'Si vous n’êtes pas à l\'origine de cette demande, ignorez ce message.',
            ].join('\n'),
        }),
    });

    if (!res.ok) {
        const detail = await res.text().catch(() => '');
        console.warn('[mail:resend]', res.status, detail);
        throw new Error('MAIL_SEND_FAILED');
    }
}
