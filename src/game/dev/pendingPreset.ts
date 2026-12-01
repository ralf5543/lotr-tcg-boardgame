import type { DevPresetType } from '../types';

const PENDING_PRESET_KEY = 'lotr.devPendingPreset';

function canUseSessionStorage(): boolean {
    return typeof sessionStorage !== 'undefined';
}

export function stashPendingDevPreset(preset: DevPresetType): void {
    if (!canUseSessionStorage()) return;
    sessionStorage.setItem(PENDING_PRESET_KEY, preset);
}

/** Lit sans consommer — pour attendre que le move serveur soit prêt. */
export function peekPendingDevPreset(): DevPresetType | null {
    if (!canUseSessionStorage()) return null;
    return sessionStorage.getItem(PENDING_PRESET_KEY);
}

export function consumePendingDevPreset(): DevPresetType | null {
    if (!canUseSessionStorage()) return null;
    const preset = sessionStorage.getItem(PENDING_PRESET_KEY);
    if (!preset) return null;
    sessionStorage.removeItem(PENDING_PRESET_KEY);
    return preset;
}
