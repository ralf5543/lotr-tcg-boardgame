import React from 'react';

/** Classe CSS pour styler le nom d’un joueur dans un toaster. */
export const TOASTER_PLAYER_NAME_CLASS = 'toaster-player-name';

/**
 * Remplace le `name` interpolé par une i18n `(name) => string`
 * par un `<span class="toaster-player-name">`.
 */
export function withToasterPlayerName(
    format: (name: string) => string,
    name: string
): React.ReactNode {
    const TOKEN = '\uE000';
    const raw = format(TOKEN);
    const parts = raw.split(TOKEN);
    if (parts.length < 2) return raw;
    return (
        <>
            {parts.map((part, index) => (
                <React.Fragment key={index}>
                    {part}
                    {index < parts.length - 1 ? (
                        <span className={TOASTER_PLAYER_NAME_CLASS}>{name}</span>
                    ) : null}
                </React.Fragment>
            ))}
        </>
    );
}
