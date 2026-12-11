import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    isSupportedLanguage,
    type SupportedLanguage,
} from '../i18n/languages';
import { audioService } from '../services/audioService';
import { PreferencesContext } from './PreferencesContext';

const STORAGE_KEY = 'lotr.preferences';

export const DEFAULT_MASTER_VOLUME = 70;
export const DEFAULT_SFX_VOLUME = 80;

type StoredPreferences = {
    uiLanguage?: SupportedLanguage;
    cardLanguage?: SupportedLanguage;
    masterVolume?: number;
    sfxVolume?: number;
};

function clampPercent(value: unknown, fallback: number): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
    return Math.max(0, Math.min(100, Math.round(value)));
}

const DEFAULT_MASTER = DEFAULT_MASTER_VOLUME;
const DEFAULT_SFX = DEFAULT_SFX_VOLUME;

function readStored(): StoredPreferences {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as StoredPreferences;
        return {
            uiLanguage: isSupportedLanguage(parsed.uiLanguage)
                ? parsed.uiLanguage
                : undefined,
            cardLanguage: isSupportedLanguage(parsed.cardLanguage)
                ? parsed.cardLanguage
                : undefined,
            masterVolume:
                parsed.masterVolume !== undefined
                    ? clampPercent(parsed.masterVolume, DEFAULT_MASTER)
                    : undefined,
            sfxVolume:
                parsed.sfxVolume !== undefined
                    ? clampPercent(parsed.sfxVolume, DEFAULT_SFX)
                    : undefined,
        };
    } catch {
        return {};
    }
}

function writeStored(prefs: {
    uiLanguage: SupportedLanguage;
    cardLanguage: SupportedLanguage;
    masterVolume: number;
    sfxVolume: number;
}): void {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
        /* quota / mode privé */
    }
}

function syncAudioService(masterVolume: number, sfxVolume: number) {
    audioService.setMasterVolume(masterVolume / 100);
    audioService.setSfxVolume(sfxVolume / 100);
}

export const PreferencesProvider: React.FC<{ children: React.ReactNode }> = ({
    children,
}) => {
    const stored = readStored();
    const [uiLanguage, setUiLanguageState] = useState<SupportedLanguage>(
        stored.uiLanguage ?? 'fr'
    );
    const [cardLanguage, setCardLanguageState] = useState<SupportedLanguage>(
        stored.cardLanguage ?? 'fr'
    );
    const [masterVolume, setMasterVolumeState] = useState(
        stored.masterVolume ?? DEFAULT_MASTER
    );
    const [sfxVolume, setSfxVolumeState] = useState(
        stored.sfxVolume ?? DEFAULT_SFX
    );

    useEffect(() => {
        writeStored({ uiLanguage, cardLanguage, masterVolume, sfxVolume });
        document.documentElement.lang = uiLanguage;
        syncAudioService(masterVolume, sfxVolume);
    }, [uiLanguage, cardLanguage, masterVolume, sfxVolume]);

    const setUiLanguage = useCallback((lang: SupportedLanguage) => {
        setUiLanguageState(lang);
    }, []);

    const setCardLanguage = useCallback((lang: SupportedLanguage) => {
        setCardLanguageState(lang);
    }, []);

    const setMasterVolume = useCallback((value: number) => {
        setMasterVolumeState(clampPercent(value, DEFAULT_MASTER));
    }, []);

    const setSfxVolume = useCallback((value: number) => {
        setSfxVolumeState(clampPercent(value, DEFAULT_SFX));
    }, []);

    const resetAudioDefaults = useCallback(() => {
        setMasterVolumeState(DEFAULT_MASTER);
        setSfxVolumeState(DEFAULT_SFX);
    }, []);

    const value = useMemo(
        () => ({
            uiLanguage,
            cardLanguage,
            setUiLanguage,
            setCardLanguage,
            masterVolume,
            sfxVolume,
            setMasterVolume,
            setSfxVolume,
            resetAudioDefaults,
        }),
        [
            uiLanguage,
            cardLanguage,
            setUiLanguage,
            setCardLanguage,
            masterVolume,
            sfxVolume,
            setMasterVolume,
            setSfxVolume,
            resetAudioDefaults,
        ]
    );

    return (
        <PreferencesContext.Provider value={value}>
            {children}
        </PreferencesContext.Provider>
    );
};
