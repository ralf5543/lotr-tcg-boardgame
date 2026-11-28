import type { AccountUser } from './api';
import {
    normalizeDisplayName,
    saveSessionProfile,
} from '../session/playerProfile';

/** Aligne le profil de session local sur le compte serveur. */
export function applyAccountToLocalProfile(user: AccountUser): void {
    saveSessionProfile({
        name: normalizeDisplayName(user.displayName || user.email),
        avatarId: user.avatarId,
    });
}
