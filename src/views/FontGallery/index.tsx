import React, { useEffect, useMemo, useState } from 'react';
import { homePath } from '../../app/paths';
import { isLetterOrDigit, parseTtfCmap } from '../../dev/parseTtfCmap';
import { useUiMessages } from '../../i18n/ui/useUiMessages';
import * as S from './styles';

type FontSpec = {
    file: string;
    family: string;
    label: string;
    usedAs?: string;
};

const FONTS: FontSpec[] = [
    {
        file: 'LOTRSymbols.ttf',
        family: 'GallerySymbols',
        label: 'LOTRSymbols',
        usedAs: 'LOTRSymbols',
    },
    {
        file: 'LOTR_TCG_Icons-Bold.ttf',
        family: 'GalleryIcons',
        label: 'LOTR_TCG_Icons-Bold',
        usedAs: 'LOTRIcons',
    },
    {
        file: 'LOTR_TCG-Regular.ttf',
        family: 'GalleryRegular',
        label: 'LOTR_TCG-Regular',
        usedAs: 'DecipherRegular',
    },
    {
        file: 'LOTR_TCG-Lore.ttf',
        family: 'GalleryLore',
        label: 'LOTR_TCG-Lore',
        usedAs: 'DecipherLore',
    },
    {
        file: 'LOTR_TCG_Title.ttf',
        family: 'GalleryTitle',
        label: 'LOTR_TCG_Title',
        usedAs: 'DecipherTitle',
    },
    {
        file: 'LOTR_TCG-Bold.ttf',
        family: 'GalleryBold',
        label: 'LOTR_TCG-Bold',
    },
    {
        file: 'LOTR_TCG-Italic.ttf',
        family: 'GalleryItalic',
        label: 'LOTR_TCG-Italic',
    },
    {
        file: 'LOTR_TCG-BoldItalic.ttf',
        family: 'GalleryBoldItalic',
        label: 'LOTR_TCG-BoldItalic',
    },
    {
        file: 'LOTR_TCG_Promo.ttf',
        family: 'GalleryPromo',
        label: 'LOTR_TCG_Promo',
    },
    {
        file: 'LOTR_TCG-Space-Regular.ttf',
        family: 'GallerySpace',
        label: 'LOTR_TCG-Space-Regular',
    },
    {
        file: 'LOTR_TCG-Space-Bold.ttf',
        family: 'GallerySpaceBold',
        label: 'LOTR_TCG-Space-Bold',
    },
    {
        file: 'LOTR_TCG-Space-Italic.ttf',
        family: 'GallerySpaceItalic',
        label: 'LOTR_TCG-Space-Italic',
    },
];

/** Correspondances FormattedText → LOTRSymbols. */
const GAME_SYMBOL_HINTS: Record<string, string> = {
    '*': 'Elven',
    '@': 'Dwarven',
    '#': 'Shire',
    $: 'Gandalf',
    '%': 'Gondor',
    '[': 'Rohan',
    '¢': 'Gollum',
    '{': 'Moria',
    '^': 'Isengard',
    ']': 'Wraith',
    _: 'Uruk-hai',
    '|': 'Sauron',
    '~': 'Dunland',
    '}': 'Raider',
    '`': 'Orc',
    '&': 'Men',
    '=': 'One Ring',
    '¤': 'Twilight 1',
    '¥': 'Twilight 2',
    '¦': 'Twilight 3',
    '§': 'Twilight 4',
    '¨': 'Twilight 5',
    ª: 'Twilight 6',
    '\u00ad': 'Twilight 7',
    '¯': 'Twilight 8',
    '°': 'Twilight 9',
    '£': 'Twilight X',
};

/** Dingbats Regular (instructions police TelTura). */
const REGULAR_HINTS: Record<string, string> = {
    '!': 'Twilight 1',
    '"': 'Twilight 2',
    '@': 'Twilight 2',
    '#': 'Twilight 3',
    $: 'Twilight 4',
    '£': 'Twilight 4',
    '%': 'Twilight 5',
    '&': 'Twilight 6',
    '^': 'Twilight 6',
    "'": 'Twilight 7',
    '(': 'Twilight 8',
    '*': 'Twilight 8',
    _: 'Twilight 9',
    '=': 'Twilight X',
    '`': 'Towers',
    '~': 'King',
    '[': 'Elven',
    '¤': 'Unique',
    '°': 'Unique',
    '☻': 'Dwarven',
    '☺': 'Elven',
    '♥': 'Gandalf',
    '♦': 'Shire',
    '♣': 'Rohan',
    '♠': 'Gondor',
    '•': 'Unique',
    '◘': 'Gollum',
    '○': 'Ring',
    '♂': 'Dunland',
    '♀': 'Raider',
    '♪': 'Isengard',
    '♫': 'Uruk-hai',
    '☼': 'Moria',
    '►': 'Orc',
    '◄': 'Sauron',
    '↕': 'Wraith',
    '‼': 'Men',
};

type LoadedFont = FontSpec & { codes: number[] };

function hintFor(font: FontSpec, code: number): string {
    const ch = String.fromCodePoint(code);
    if (font.family === 'GallerySymbols') return GAME_SYMBOL_HINTS[ch] || '';
    if (font.family === 'GalleryRegular') return REGULAR_HINTS[ch] || '';
    return '';
}

export const FontGallery: React.FC = () => {
    const { welcome } = useUiMessages();
    const [fonts, setFonts] = useState<LoadedFont[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [onlySymbols, setOnlySymbols] = useState(true);
    const [active, setActive] = useState<string>('all');
    const [copied, setCopied] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const loaded = await Promise.all(
                    FONTS.map(async (spec) => {
                        const res = await fetch(`/fonts/${spec.file}`);
                        if (!res.ok) {
                            throw new Error(`${spec.file} (${res.status})`);
                        }
                        const codes = parseTtfCmap(await res.arrayBuffer());
                        return { ...spec, codes };
                    })
                );
                if (!cancelled) setFonts(loaded);
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error ? err.message : String(err)
                    );
                }
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const visible = useMemo(() => {
        const list =
            active === 'all'
                ? fonts
                : fonts.filter((f) => f.family === active);
        return list.map((font) => ({
            ...font,
            shown: onlySymbols
                ? font.codes.filter((c) => !isLetterOrDigit(c))
                : font.codes,
        }));
    }, [fonts, active, onlySymbols]);

    const copyGlyph = async (ch: string) => {
        try {
            await navigator.clipboard.writeText(ch);
            setCopied(ch);
            window.setTimeout(() => setCopied(null), 1200);
        } catch {
            setCopied(null);
        }
    };

    return (
        <S.Page>
            <S.GalleryFonts />
            <S.Top>
                <S.Title>{welcome.devFontGallery}</S.Title>
                <S.Back href={homePath()}>{welcome.devFontGalleryBack}</S.Back>
            </S.Top>
            <S.Toolbar>
                <S.Chip
                    type="button"
                    $on={onlySymbols}
                    onClick={() => setOnlySymbols(true)}
                >
                    {welcome.devFontGallerySymbols}
                </S.Chip>
                <S.Chip
                    type="button"
                    $on={!onlySymbols}
                    onClick={() => setOnlySymbols(false)}
                >
                    {welcome.devFontGalleryAll}
                </S.Chip>
                <S.Chip
                    type="button"
                    $on={active === 'all'}
                    onClick={() => setActive('all')}
                >
                    {welcome.devFontGalleryEveryFont}
                </S.Chip>
                {fonts.map((font) => (
                    <S.Chip
                        key={font.family}
                        type="button"
                        $on={active === font.family}
                        onClick={() => setActive(font.family)}
                    >
                        {font.label}
                    </S.Chip>
                ))}
            </S.Toolbar>
            {error ? <S.Status>{error}</S.Status> : null}
            {!error && fonts.length === 0 ? (
                <S.Status>{welcome.devFontGalleryLoading}</S.Status>
            ) : null}
            {copied ? (
                <S.Status>
                    {welcome.devFontGalleryCopied} {copied}
                </S.Status>
            ) : null}
            {visible.map((font) => (
                <S.FontBlock key={font.family}>
                    <S.FontHead>
                        <S.FontName>{font.label}</S.FontName>
                        <S.FontMeta>
                            {font.usedAs
                                ? `${font.usedAs} · `
                                : ''}
                            {font.shown.length} / {font.codes.length}
                        </S.FontMeta>
                    </S.FontHead>
                    <S.Sample $family={font.family}>
                        {font.shown
                            .slice(0, 48)
                            .map((c) => String.fromCodePoint(c))
                            .join('')}
                    </S.Sample>
                    <S.Grid>
                        {font.shown.map((code) => {
                            const ch = String.fromCodePoint(code);
                            const hint = hintFor(font, code);
                            return (
                                <S.Cell
                                    key={`${font.family}-${code}`}
                                    type="button"
                                    title={`U+${code
                                        .toString(16)
                                        .toUpperCase()
                                        .padStart(4, '0')}`}
                                    onClick={() => {
                                        void copyGlyph(ch);
                                    }}
                                >
                                    <S.Glyph $family={font.family}>
                                        {ch}
                                    </S.Glyph>
                                    {hint ? <S.Hint>{hint}</S.Hint> : null}
                                    <S.Code>
                                        U+
                                        {code
                                            .toString(16)
                                            .toUpperCase()
                                            .padStart(4, '0')}
                                    </S.Code>
                                </S.Cell>
                            );
                        })}
                    </S.Grid>
                </S.FontBlock>
            ))}
        </S.Page>
    );
};
