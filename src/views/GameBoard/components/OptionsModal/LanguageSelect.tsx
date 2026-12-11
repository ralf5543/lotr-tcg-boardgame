import React from 'react';
import {
    LANGUAGE_NATIVE_LABELS,
    SUPPORTED_LANGUAGES,
    type SupportedLanguage,
} from '../../../../i18n/languages';
import { CustomSelect } from '../../../../ui/CustomSelect';

export interface LanguageSelectProps {
    id: string;
    value: SupportedLanguage;
    /**
     * `native` — English / Français / Deutsch… (sélecteur interface).
     * `ui` — noms traduits dans la langue d’interface (sélecteur cartes).
     */
    labels: 'native' | 'ui';
    /** Requis si `labels === 'ui'`. */
    names?: Record<SupportedLanguage, string>;
    openKey: string;
    openSelectKey: string | null;
    onOpenChange: (key: string | null) => void;
    onChange: (lang: SupportedLanguage) => void;
}

export const LanguageSelect: React.FC<LanguageSelectProps> = ({
    id,
    value,
    labels,
    names,
    openKey,
    openSelectKey,
    onOpenChange,
    onChange,
}) => {
    const options = SUPPORTED_LANGUAGES.map((lang) => ({
        value: lang,
        label:
            labels === 'native'
                ? LANGUAGE_NATIVE_LABELS[lang]
                : (names?.[lang] ?? LANGUAGE_NATIVE_LABELS[lang]),
    }));

    return (
        <CustomSelect
            id={id}
            value={value}
            options={options}
            variant="options"
            openKey={openKey}
            openSelectKey={openSelectKey}
            onOpenChange={onOpenChange}
            onChange={onChange}
        />
    );
};
