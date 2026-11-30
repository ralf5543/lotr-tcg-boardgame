import bcrypt from 'bcryptjs';

const ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, ROUNDS);
}

export async function verifyPassword(
    password: string,
    passwordHash: string
): Promise<boolean> {
    return bcrypt.compare(password, passwordHash);
}

/**
 * Au moins 8 car., une lettre, un chiffre et un caractère spécial
 * (refuse 12345678, password1, etc.).
 */
const PASSWORD_PATTERN =
    /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,200}$/;

export function assertPasswordPolicy(password: string): string | null {
    if (typeof password !== 'string' || password.length < 8) {
        return 'Le mot de passe doit faire au moins 8 caractères.';
    }
    if (password.length > 200) {
        return 'Mot de passe trop long.';
    }
    if (!PASSWORD_PATTERN.test(password)) {
        return 'Le mot de passe doit contenir au moins une lettre, un chiffre et un caractère spécial.';
    }
    return null;
}
