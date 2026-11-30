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

async function sendCodeEmail(input: {
    to: string;
    code: string;
    subject: string;
    intro: string;
    logLabel: string;
}): Promise<void> {
    const key = process.env.RESEND_API_KEY?.trim();
    if (!key) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('MAIL_NOT_CONFIGURED');
        }
        console.info(`[mail:dev] ${input.logLabel} pour ${input.to} : ${input.code}`);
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
            to: [input.to],
            subject: input.subject,
            text: [
                input.intro,
                '',
                input.code,
                '',
                'Ce code expire dans 15 minutes.',
                "Si vous n’êtes pas à l'origine de cette demande, ignorez ce message.",
            ].join('\n'),
        }),
    });

    if (!res.ok) {
        const detail = await res.text().catch(() => '');
        console.warn('[mail:resend]', res.status, detail);
        throw new Error('MAIL_SEND_FAILED');
    }
}

export async function sendVerificationEmail(
    to: string,
    code: string
): Promise<void> {
    await sendCodeEmail({
        to,
        code,
        subject: 'LOTR TCG — code de vérification',
        intro: 'Votre code de vérification pour créer un compte LOTR TCG :',
        logLabel: 'code de vérification',
    });
}

export async function sendPasswordResetEmail(
    to: string,
    code: string
): Promise<void> {
    await sendCodeEmail({
        to,
        code,
        subject: 'LOTR TCG — réinitialisation du mot de passe',
        intro: 'Votre code pour réinitialiser le mot de passe LOTR TCG :',
        logLabel: 'code de réinitialisation',
    });
}
