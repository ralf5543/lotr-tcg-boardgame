import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import type { CardState, SiteCardState } from '../../game/types';
import type { DeckConfig } from '../../decks/types';
import { fetchMe } from '../../account/api';
import {
    assignDeckToPlayer,
    createEmptyDeck,
    deleteDeck,
    duplicateDeck,
    exportDeckCode,
    getSelectedDeckIds,
    importDeckFromCode,
    listDecks,
    listLocalDevDecks,
    resolveDeckSource,
    saveDeck,
    type DeckSource,
} from '../../decks/deckStorage';
import { applyFormatCardOverrides } from '../../decks/formatCardOverrides';
import { applyCreationFormatChange } from '../../decks/formatDefaults';
import {
    GAME_FORMATS,
    getGameFormatLabel,
    maxCopiesForCardId,
    normalizeDeckFormat,
} from '../../decks/formatRules';
import {
    computeStartingFellowshipTwilight,
    pickPlayableDeckId,
    validateDeck,
} from '../../decks/validateDeck';
import {
    type AddTarget,
    type CatalogFilter,
    type CatalogFilterKey,
    campForAddTarget,
    cardFitsAddTarget,
    cardOrThrow,
    catalogCards,
    collectFilterOptions,
    countIds,
    displaySubtitle,
    displayTitle,
    isSiteCard,
    isStartingFellowshipCompanion,
    labelForFilterValue,
    CATALOG_CAMP_OPTIONS,
} from '../../decks/cardMeta';
import { useHoverCard } from '../../contexts/HoverCardContext';
import { usePreferencesOptional } from '../../contexts/PreferencesContext';
import { useImageSrcFallback } from '../../utils/useImageSrcFallback';
import { Card } from '../GameBoard/components/Card';
import { SiteCard } from '../GameBoard/components/SiteCard';
import * as S from './styles';
import { useUiMessages } from '../../i18n/ui/useUiMessages';
import { formatDeckIssue } from '../../i18n/ui/deckValidation';
import { CustomSelect } from '../../ui/CustomSelect';
import { DeckNameWithFormat } from '../../ui/DeckNameWithFormat';
import { FormatMark } from '../../ui/FormatMark';
import { homePath, playPath } from '../../app/paths';

function cloneDraft(d: DeckConfig): DeckConfig {
    return {
        ...d,
        format: normalizeDeckFormat(d.format),
        startingCompanionIds: [...d.startingCompanionIds],
        freePeople: [...d.freePeople],
        shadow: [...d.shadow],
        siteIds: [...d.siteIds],
    };
}

/** Copies d’un id dans pioche + départ (plafond R-list / 4). */
function countDrawCopies(deck: DeckConfig, id: string): number {
    return (
        deck.startingCompanionIds.filter((x) => x === id).length +
        deck.freePeople.filter((x) => x === id).length +
        deck.shadow.filter((x) => x === id).length
    );
}

function canAddDrawCopy(deck: DeckConfig, id: string): boolean {
    const max = maxCopiesForCardId(id, deck.format);
    return countDrawCopies(deck, id) < max;
}

function toSiteForZoom(card: CardState): SiteCardState {
    return {
        id: card.id,
        name: displayTitle(card),
        twilightCost: Number(card.twilightCost) || 0,
        gameText:
            card.i18n?.fr?.gameText ||
            card.i18n?.en?.gameText ||
            card.gameText ||
            '',
        ownerId: '0',
        imageUrl: card.imageUrl,
        keywords: card.keywords,
        // getCardText lit i18n — présent à l’exécution.
        ...(card.i18n ? { i18n: card.i18n } : {}),
    } as SiteCardState;
}

function CardLine({
    card,
    count,
    onClick,
    onAddCopy,
    onRemoveCopy,
    canAddCopy = true,
    suffix,
    format,
}: {
    card: CardState;
    count?: number;
    onClick?: () => void;
    /** Menu : ajouter / retirer un exemplaire (listes du deck). */
    onAddCopy?: () => void;
    onRemoveCopy?: () => void;
    canAddCopy?: boolean;
    suffix?: string;
    format?: unknown;
}) {
    const db = useUiMessages().deckBuilder;
    const { setHoveredCard } = useHoverCard();
    const { src, onError } = useImageSrcFallback(
        card.imageUrl,
        'interface/lotr_cardback.webp'
    );
    const sub = displaySubtitle(card);
    const site = isSiteCard(card);
    const hasMenu = Boolean(onAddCopy || onRemoveCopy);
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuPos, setMenuPos] = useState<{
        left: number;
        top: number;
        host: Element;
    } | null>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        if (!menuOpen || !wrapRef.current) {
            setMenuPos(null);
            return;
        }
        const place = () => {
            const wrap = wrapRef.current!;
            const root = wrap.closest('[data-deck-builder-root]');
            const scaled = root?.parentElement;
            if (!root || !scaled) {
                setMenuPos(null);
                return;
            }
            // Coords dans l’espace design du ScaledView (fixed y est relatif
            // à cause du transform), pour garder la même échelle / typo.
            const wr = wrap.getBoundingClientRect();
            const sr = scaled.getBoundingClientRect();
            const scale = sr.width / scaled.offsetWidth;
            if (scale <= 0) {
                setMenuPos(null);
                return;
            }
            setMenuPos({
                left: (wr.left - sr.left) / scale + 8,
                top: (wr.top - sr.top) / scale,
                host: root,
            });
        };
        place();
        // Scroll / resize : on ferme (évite un menu orphelin).
        const dismiss = () => setMenuOpen(false);
        window.addEventListener('scroll', dismiss, true);
        window.addEventListener('resize', dismiss);
        return () => {
            window.removeEventListener('scroll', dismiss, true);
            window.removeEventListener('resize', dismiss);
        };
    }, [menuOpen]);

    useEffect(() => {
        if (!menuOpen) return;
        const onPointer = (e: MouseEvent) => {
            const t = e.target as Node;
            if (
                wrapRef.current?.contains(t) ||
                menuRef.current?.contains(t)
            ) {
                return;
            }
            setMenuOpen(false);
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setMenuOpen(false);
        };
        document.addEventListener('mousedown', onPointer);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onPointer);
            document.removeEventListener('keydown', onKey);
        };
    }, [menuOpen]);

    const label = `${displayTitle(card)}${sub ? ` — ${sub}` : ''}${suffix ? ` ${suffix}` : ''}`;

    const row = (
        <S.CardRow
            type="button"
            $open={menuOpen}
            onClick={() => {
                if (hasMenu) setMenuOpen((o) => !o);
                else onClick?.();
            }}
            onMouseEnter={() =>
                setHoveredCard(
                    applyFormatCardOverrides(card, format),
                    site ? 'landscape' : 'portrait'
                )
            }
            onMouseLeave={() => {
                if (!menuOpen) setHoveredCard(null);
            }}
            title={hasMenu ? db.manageCopies : undefined}
        >
            {src ? (
                site ? (
                    <S.ThumbSiteWrap>
                        <S.ThumbSite src={src} alt="" onError={onError} />
                    </S.ThumbSiteWrap>
                ) : (
                    <S.Thumb src={src} alt="" onError={onError} />
                )
            ) : (
                <S.Thumb as="div" />
            )}
            {typeof count === 'number' && (
                <S.CardCount>{count}×</S.CardCount>
            )}
            <S.CardText title={label}>
                {displayTitle(card)}
                {sub ? ` — ${sub}` : ''}
                {suffix ? ` ${suffix}` : ''}
            </S.CardText>
        </S.CardRow>
    );

    if (!hasMenu) return row;

    return (
        <S.CardLineWrap ref={wrapRef}>
            {row}
            {menuOpen &&
                menuPos &&
                createPortal(
                    <S.CardMenu
                        ref={menuRef}
                        role="menu"
                        $left={menuPos.left}
                        $top={menuPos.top}
                    >
                        {onAddCopy && (
                            <S.CardMenuBtn
                                type="button"
                                role="menuitem"
                                disabled={!canAddCopy}
                                onClick={() => {
                                    onAddCopy();
                                    setMenuOpen(false);
                                }}
                            >
                                {db.addCopy}
                            </S.CardMenuBtn>
                        )}
                        {onRemoveCopy && (
                            <S.CardMenuBtn
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    onRemoveCopy();
                                    setMenuOpen(false);
                                }}
                            >
                                {db.removeCopy}
                            </S.CardMenuBtn>
                        )}
                    </S.CardMenu>,
                    menuPos.host
                )}
        </S.CardLineWrap>
    );
}

const FILTER_KEYS: CatalogFilterKey[] = [
    'camp',
    'type',
    'culture',
    'race',
    'subtype',
    'keyword',
];

export const DeckBuilder: React.FC = () => {
    const navigate = useNavigate();
    const db = useUiMessages().deckBuilder;
    const uiLanguage = usePreferencesOptional()?.uiLanguage ?? 'fr';
    const makeFilter = (key: CatalogFilterKey, value: string): CatalogFilter => ({
        id: `${key}:${value}`,
        key,
        value,
        label: `${db.filterDim[key]} : ${labelForFilterValue(
            key,
            value,
            uiLanguage
        )}`,
    });
    const [accountDecks, setAccountDecks] = useState<DeckConfig[]>([]);
    const [localDecks, setLocalDecks] = useState<DeckConfig[]>([]);
    const [selectedId, setSelectedId] = useState('');
    const [draftSource, setDraftSource] = useState<DeckSource>('account');
    const [query, setQuery] = useState('');
    const [filters, setFilters] = useState<CatalogFilter[]>(() => [
        {
            id: 'camp:FREE_PEOPLE',
            key: 'camp',
            value: 'FREE_PEOPLE',
            label: '',
        },
    ]);
    const [filterDim, setFilterDim] = useState<CatalogFilterKey>('culture');
    const [filterValue, setFilterValue] = useState('');
    const [addTarget, setAddTarget] = useState<AddTarget>('freePeople');
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [draft, setDraft] = useState<DeckConfig | null>(null);
    /** Decks neufs dont porteur / Anneau suivent encore le format. */
    const creationDefaultsOpenRef = useRef(new Set<string>());
    const [issuesOpen, setIssuesOpen] = useState(false);
    const [codeModal, setCodeModal] = useState<'import' | 'export' | null>(
        null
    );
    const [importCode, setImportCode] = useState('');
    const [importError, setImportError] = useState<string | null>(null);
    const [exportCode, setExportCode] = useState('');
    const [exportCopied, setExportCopied] = useState(false);
    const [exportCopyError, setExportCopyError] = useState(false);
    const { hoveredData, setHoveredCard } = useHoverCard();

    /** JSON locaux : seulement via `?local=1` (bouton DEV « Ouvrir le builder »). */
    const showLocalDev =
        import.meta.env.DEV &&
        new URLSearchParams(window.location.search).get('local') === '1';

    const formatImportError = (code: string): string => {
        switch (code) {
            case 'EMPTY':
                return db.errors.importEmpty;
            case 'BAD_PREFIX':
                return db.errors.importBadPrefix;
            case 'BAD_ENCODING':
                return db.errors.importBadEncoding;
            case 'BAD_PAYLOAD':
                return db.errors.importBadPayload;
            default:
                return db.errors.importFailed;
        }
    };

    useEffect(() => {
        setFilters((prev) =>
            prev.map((f) => ({
                ...f,
                label: `${db.filterDim[f.key]} : ${labelForFilterValue(
                    f.key,
                    f.value,
                    uiLanguage
                )}`,
            }))
        );
    }, [db, uiLanguage]);

    const refreshLists = async (): Promise<{
        account: DeckConfig[];
        local: DeckConfig[];
    }> => {
        const account = await listDecks();
        setAccountDecks(account);
        let local: DeckConfig[] = [];
        if (showLocalDev) {
            local = await listLocalDevDecks();
            setLocalDecks(local);
        } else {
            setLocalDecks([]);
        }
        return { account, local };
    };

    const goHome = () => {
        // Deck invalide → jamais actif : voisin après / avant (brouillon live).
        const forPick = [...accountDecks, ...localDecks].map((d) =>
            d.id === selectedId && draft ? draft : d
        );
        const activeId = pickPlayableDeckId(selectedId, forPick);
        if (activeId) assignDeckToPlayer('0', activeId);
        navigate(homePath());
    };

    const goToBoard = (matchId?: string, playerId: string = '0') => {
        navigate(
            playPath({
                match: matchId || 'default',
                player: playerId,
            })
        );
    };

    const pickInitial = (
        account: DeckConfig[],
        local: DeckConfig[]
    ): { deck: DeckConfig; source: DeckSource } | null => {
        const preferred = getSelectedDeckIds()['0'];
        const combined = [...account, ...local];
        if (preferred) {
            const hit = combined.find((d) => d.id === preferred);
            if (hit) {
                const source =
                    resolveDeckSource(hit.id, account, local) || 'account';
                return { deck: hit, source };
            }
        }
        if (account[0]) return { deck: account[0], source: 'account' };
        if (local[0]) return { deck: local[0], source: 'local' };
        return null;
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const user = await fetchMe();
                if (cancelled) return;
                if (!user) {
                    setNeedsLogin(true);
                    setLoading(false);
                    return;
                }
                const { account, local } = await refreshLists();
                if (cancelled) return;
                const initial = pickInitial(account, local);
                setSelectedId(initial?.deck.id || '');
                setDraftSource(initial?.source || 'account');
                setDraft(initial ? cloneDraft(initial.deck) : null);
                setLoadError(null);
            } catch (err) {
                if (cancelled) return;
                setLoadError(
                    err instanceof Error
                        ? err.message
                        : db.errors.loadDecks
                );
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const selectDeck = (
        id: string,
        account = accountDecks,
        local = localDecks
    ) => {
        const source = resolveDeckSource(id, account, local);
        const d =
            source === 'local'
                ? local.find((x) => x.id === id)
                : account.find((x) => x.id === id);
        if (!d || !source) return;
        setSelectedId(id);
        setDraftSource(source);
        setDraft(cloneDraft(d));
        setHoveredCard(null);
    };

    const chooseAddTarget = (target: AddTarget) => {
        setAddTarget(target);
        const camp = campForAddTarget(target);
        setFilters((prev) => {
            const withoutCamp = prev.filter((f) => f.key !== 'camp');
            if (target === 'startingCompanionIds') {
                const withoutType = withoutCamp.filter((f) => f.key !== 'type');
                return [
                    makeFilter('camp', camp),
                    makeFilter('type', 'COMPANION'),
                    ...withoutType,
                ];
            }
            const withoutAutoCompanion = withoutCamp.filter(
                (f) => !(f.key === 'type' && f.value === 'COMPANION')
            );
            return [makeFilter('camp', camp), ...withoutAutoCompanion];
        });
    };

    const addFilter = (key: CatalogFilterKey, value: string) => {
        if (!value) return;
        const next = makeFilter(key, value);
        setFilters((prev) => {
            const withoutSameKey =
                key === 'camp' ? prev.filter((f) => f.key !== 'camp') : prev;
            if (withoutSameKey.some((f) => f.id === next.id)) return withoutSameKey;
            return [...withoutSameKey, next];
        });
        setFilterValue('');
    };

    const removeFilter = (id: string) => {
        setFilters((prev) => prev.filter((f) => f.id !== id));
    };

    const valueOptions = useMemo(() => {
        if (filterDim === 'camp') {
            return CATALOG_CAMP_OPTIONS.map((o) => o.value);
        }
        return collectFilterOptions(filterDim, uiLanguage);
    }, [filterDim, uiLanguage]);

    // Pas de useMemo sur `draft` entier : le Porteur change le coût Halbarad
    // et la validité ; on recalcule à chaque rendu sur les champs utiles.
    const validation = draft ? validateDeck(draft) : null;
    const draftRingBearer = draft
        ? cardOrThrow(draft.ringBearerId)
        : undefined;
    const startingCompanions = draft
        ? draft.startingCompanionIds
              .map((id) => cardOrThrow(id))
              .filter((c): c is NonNullable<typeof c> => Boolean(c))
        : [];
    const startingTwilight = draft
        ? computeStartingFellowshipTwilight(
              startingCompanions,
              draftRingBearer
          )
        : { total: 0, unitCosts: [] as number[] };
    const startingCost = startingTwilight.total;
    const startingUnitCostById = new Map<string, number>();
    if (draft) {
        draft.startingCompanionIds.forEach((id, i) => {
            if (!startingUnitCostById.has(id)) {
                startingUnitCostById.set(
                    id,
                    startingTwilight.unitCosts[i] ?? 0
                );
            }
        });
    }

    const draftFormat = draft
        ? normalizeDeckFormat(draft.format)
        : normalizeDeckFormat(undefined);
    const catalog = useMemo(() => {
        const cards = catalogCards({ query, filters, format: draftFormat });
        if (addTarget === 'startingCompanionIds') {
            return cards.filter((card) => isStartingFellowshipCompanion(card));
        }
        return cards;
    }, [query, filters, draftFormat, addTarget]);

    const closeCodeModal = () => {
        setCodeModal(null);
        setImportCode('');
        setImportError(null);
        setExportCode('');
        setExportCopied(false);
        setExportCopyError(false);
    };

    const openImportModal = () => {
        setImportCode('');
        setImportError(null);
        setCodeModal('import');
    };

    const openExportModal = async () => {
        if (!draft) return;
        const code = exportDeckCode(draft);
        setExportCode(code);
        setExportCopied(false);
        setExportCopyError(false);
        setCodeModal('export');
        try {
            await navigator.clipboard.writeText(code);
            setExportCopied(true);
        } catch {
            setExportCopyError(true);
        }
    };

    const copyExportCode = async () => {
        if (!exportCode) return;
        try {
            await navigator.clipboard.writeText(exportCode);
            setExportCopied(true);
            setExportCopyError(false);
        } catch {
            setExportCopied(false);
            setExportCopyError(true);
        }
    };

    const handleImportSubmit = async () => {
        setBusy(true);
        setImportError(null);
        const res = await importDeckFromCode(importCode);
        setBusy(false);
        if (!res.ok) {
            setImportError(formatImportError(res.error));
            return;
        }
        const { account, local } = await refreshLists();
        closeCodeModal();
        selectDeck(res.deck.id, account, local);
    };

    const codeModalNode =
        codeModal &&
        createPortal(
            <S.CodeModalBackdrop
                role="presentation"
                onClick={closeCodeModal}
            >
                <S.CodeModalCard
                    role="dialog"
                    aria-modal="true"
                    aria-label={
                        codeModal === 'export'
                            ? db.exportCodeTitle
                            : db.importCodeTitle
                    }
                    onClick={(event) => event.stopPropagation()}
                >
                    <S.CodeModalTitle>
                        {codeModal === 'export'
                            ? db.exportCodeTitle
                            : db.importCodeTitle}
                    </S.CodeModalTitle>
                    <S.CodeTextArea
                        value={
                            codeModal === 'export' ? exportCode : importCode
                        }
                        placeholder={
                            codeModal === 'import'
                                ? db.importCodePlaceholder
                                : undefined
                        }
                        readOnly={codeModal === 'export'}
                        spellCheck={false}
                        onChange={(event) => {
                            if (codeModal !== 'import') return;
                            setImportCode(event.target.value);
                        }}
                    />
                    {codeModal === 'export' && exportCopied && (
                        <S.CodeModalHint>{db.exportCopied}</S.CodeModalHint>
                    )}
                    {codeModal === 'export' && exportCopyError && (
                        <S.CodeModalHint $error>
                            {db.exportFailed}
                        </S.CodeModalHint>
                    )}
                    {codeModal === 'import' && importError && (
                        <S.CodeModalHint $error>
                            {importError}
                        </S.CodeModalHint>
                    )}
                    <S.CodeActions>
                        {codeModal === 'export' ? (
                            <>
                                <S.CodeModalButton
                                    type="button"
                                    onClick={closeCodeModal}
                                >
                                    {db.close}
                                </S.CodeModalButton>
                            </>
                        ) : (
                            <>
                                <S.CodeModalPrimaryButton
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                        void handleImportSubmit();
                                    }}
                                >
                                    {db.importCodeSubmit}
                                </S.CodeModalPrimaryButton>
                                <S.CodeModalButton
                                    type="button"
                                    disabled={busy}
                                    onClick={closeCodeModal}
                                >
                                    {db.cancel}
                                </S.CodeModalButton>
                            </>
                        )}
                    </S.CodeActions>
                </S.CodeModalCard>
            </S.CodeModalBackdrop>,
            document.body
        );

    if (loading) {
        return (
            <S.Root data-deck-builder-root>
                <S.TopBar>
                    <S.Title>{db.title}</S.Title>
                </S.TopBar>
                <S.Main>
                    <S.IssueLine>{db.loading}</S.IssueLine>
                </S.Main>
            </S.Root>
        );
    }

    if (needsLogin) {
        return (
            <S.Root data-deck-builder-root>
                <S.TopBar>
                    <S.Title>{db.title}</S.Title>
                    <S.Button type="button" onClick={goHome}>
                        {db.backHome}
                    </S.Button>
                </S.TopBar>
                <S.Main>
                    <S.IssueLine>{db.loginRequired}</S.IssueLine>
                </S.Main>
            </S.Root>
        );
    }

    if (loadError) {
        return (
            <S.Root data-deck-builder-root>
                <S.TopBar>
                    <S.Title>{db.title}</S.Title>
                    <S.Button type="button" onClick={() => goToBoard()}>
                        {db.backToGame}
                    </S.Button>
                </S.TopBar>
                <S.Main>
                    <S.IssueLine $error>{loadError}</S.IssueLine>
                </S.Main>
            </S.Root>
        );
    }

    if (!draft) {
        return (
            <S.Root data-deck-builder-root>
                <S.TopBar>
                    <S.Title>{db.title}</S.Title>
                    <S.Button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                            setBusy(true);
                            try {
                                const created = await createEmptyDeck(
                                    'Nouveau deck',
                                    'account'
                                );
                                creationDefaultsOpenRef.current.add(
                                    created.id
                                );
                                const { account, local } =
                                    await refreshLists();
                                selectDeck(created.id, account, local);
                            } catch (err) {
                                window.alert(
                                    err instanceof Error
                                        ? err.message
                                        : db.errors.create
                                );
                            } finally {
                                setBusy(false);
                            }
                        }}
                    >
                        {db.newDeck}
                    </S.Button>
                    <S.Button
                        type="button"
                        disabled={busy}
                        onClick={openImportModal}
                    >
                        {db.importCode}
                    </S.Button>
                    <S.Button type="button" onClick={goHome}>
                        {db.backHome}
                    </S.Button>
                </S.TopBar>
                {codeModalNode}
            </S.Root>
        );
    }

    const mutate = (next: DeckConfig) => setDraft(next);

    const freezeCreationDefaults = () => {
        if (draft) creationDefaultsOpenRef.current.delete(draft.id);
    };

    const addCard = (card: CardState) => {
        const id = card.id;
        if (!cardFitsAddTarget(card, addTarget)) return;
        if (addTarget === 'ringBearerId') {
            freezeCreationDefaults();
            mutate({ ...draft, ringBearerId: id });
            return;
        }
        if (addTarget === 'oneRingId') {
            freezeCreationDefaults();
            mutate({ ...draft, oneRingId: id });
            return;
        }
        if (addTarget === 'siteIds') {
            if (draft.siteIds.includes(id)) return;
            if (draft.siteIds.length >= 9) return;
            freezeCreationDefaults();
            mutate({ ...draft, siteIds: [...draft.siteIds, id] });
            return;
        }
        if (addTarget === 'startingCompanionIds') {
            if (!canAddDrawCopy(draft, id)) return;
            freezeCreationDefaults();
            mutate({
                ...draft,
                startingCompanionIds: [...draft.startingCompanionIds, id],
            });
            return;
        }
        if (addTarget === 'freePeople') {
            if (!canAddDrawCopy(draft, id)) return;
            freezeCreationDefaults();
            mutate({ ...draft, freePeople: [...draft.freePeople, id] });
            return;
        }
        if (!canAddDrawCopy(draft, id)) return;
        freezeCreationDefaults();
        mutate({ ...draft, shadow: [...draft.shadow, id] });
    };

    const removeFromList = (
        key: 'freePeople' | 'shadow' | 'siteIds' | 'startingCompanionIds',
        id: string
    ) => {
        const list = [...draft[key]];
        const index = list.lastIndexOf(id);
        if (index < 0) return;
        list.splice(index, 1);
        mutate({ ...draft, [key]: list });
    };

    const addCopyToList = (
        key: 'freePeople' | 'shadow' | 'siteIds' | 'startingCompanionIds',
        id: string
    ) => {
        if (key === 'siteIds') {
            if (draft.siteIds.includes(id) || draft.siteIds.length >= 9) return;
        } else if (
            !cardFitsAddTarget(cardOrThrow(id), key) ||
            !canAddDrawCopy(draft, id)
        ) {
            return;
        }
        freezeCreationDefaults();
        mutate({ ...draft, [key]: [...draft[key], id] });
    };

    const handleSave = async () => {
        setBusy(true);
        try {
            await saveDeck(draft, draftSource);
            freezeCreationDefaults();
            await refreshLists();
        } catch (err) {
            window.alert(
                err instanceof Error
                    ? err.message
                    : db.errors.save
            );
        } finally {
            setBusy(false);
        }
    };

    const handleNew = async () => {
        setBusy(true);
        try {
            const created = await createEmptyDeck('Nouveau deck', 'account');
            creationDefaultsOpenRef.current.add(created.id);
            const { account, local } = await refreshLists();
            selectDeck(created.id, account, local);
        } catch (err) {
            window.alert(
                err instanceof Error ? err.message : db.errors.create
            );
        } finally {
            setBusy(false);
        }
    };

    const handleDuplicate = async () => {
        setBusy(true);
        try {
            const copy = await duplicateDeck(draft.id, draftSource);
            const { account, local } = await refreshLists();
            if (copy) selectDeck(copy.id, account, local);
        } catch (err) {
            window.alert(
                err instanceof Error ? err.message : db.errors.duplicate
            );
        } finally {
            setBusy(false);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm(db.deleteConfirm(draft.name))) return;
        setBusy(true);
        try {
            await deleteDeck(draft.id, draftSource);
            const { account, local } = await refreshLists();
            const next = pickInitial(account, local);
            if (next) selectDeck(next.deck.id, account, local);
            else {
                setDraft(null);
                setSelectedId('');
            }
        } catch (err) {
            window.alert(
                err instanceof Error ? err.message : db.errors.delete
            );
        } finally {
            setBusy(false);
        }
    };

    const fpCounts = countIds(draft.freePeople);
    const shadowCounts = countIds(draft.shadow);
    const startCounts = countIds(draft.startingCompanionIds);

    const rb = cardOrThrow(draft.ringBearerId);
    const ring = cardOrThrow(draft.oneRingId);
    const fpTotal =
        draft.freePeople.length + draft.startingCompanionIds.length;

    return (
        <S.Root data-deck-builder-root>
            <S.TopBar>
                <S.Title>{db.title}</S.Title>
                <S.Button
                    type="button"
                    $compact
                    disabled={busy}
                    onClick={handleNew}
                >
                    {db.newShort}
                </S.Button>
                <S.Button
                    type="button"
                    $compact
                    disabled={busy}
                    onClick={handleDuplicate}
                >
                    {db.duplicate}
                </S.Button>
                <S.Button
                    type="button"
                    $compact
                    disabled={busy}
                    onClick={handleDelete}
                >
                    {db.delete}
                </S.Button>
                <S.Button type="button" disabled={busy} onClick={handleSave}>
                    {db.save}
                </S.Button>
                <S.Button
                    type="button"
                    $compact
                    disabled={busy || !draft}
                    onClick={() => {
                        void openExportModal();
                    }}
                >
                    {db.exportCode}
                </S.Button>
                <S.Button type="button" onClick={goHome}>
                    {db.backHome}
                </S.Button>
            </S.TopBar>

            <S.Body>
            <S.Side>
                <S.DeckList>
                    <S.SideLabelRow>
                        <S.SideLabel>{db.decksAccount}</S.SideLabel>
                        <S.Button
                            type="button"
                            $compact
                            disabled={busy}
                            onClick={openImportModal}
                        >
                            {db.importCode}
                        </S.Button>
                    </S.SideLabelRow>
                    {accountDecks.length === 0 && (
                        <S.IssueLine>{db.decksAccountEmpty}</S.IssueLine>
                    )}
                    {accountDecks.map((d) => {
                        const live =
                            d.id === selectedId && draft ? draft : d;
                        const v = validateDeck(live);
                        return (
                            <S.DeckItem
                                key={`account-${d.id}`}
                                $active={d.id === selectedId}
                                onClick={() => selectDeck(d.id)}
                            >
                                <S.DeckName>
                                    <DeckNameWithFormat
                                        name={d.name}
                                        format={live.format}
                                    />
                                </S.DeckName>
                                <S.DeckMeta>
                                    {getGameFormatLabel(live.format)} ·{' '}
                                    {v.ok ? db.playable : db.incomplete} ·{' '}
                                    {db.deckMeta(
                                        live.freePeople.length +
                                            live.startingCompanionIds.length,
                                        live.shadow.length,
                                        live.siteIds.length
                                    )}
                                </S.DeckMeta>
                            </S.DeckItem>
                        );
                    })}
                    {showLocalDev && (
                        <>
                            <S.SideLabel>{db.decksLocalDev}</S.SideLabel>
                            {localDecks.map((d) => {
                                const live =
                                    d.id === selectedId && draft ? draft : d;
                                const v = validateDeck(live);
                                return (
                                    <S.DeckItem
                                        key={`local-${d.id}`}
                                        $active={d.id === selectedId}
                                        onClick={() => selectDeck(d.id)}
                                    >
                                        <S.DeckName>
                                            <DeckNameWithFormat
                                                name={d.name}
                                                format={live.format}
                                            />
                                        </S.DeckName>
                                        <S.DeckMeta>
                                            {getGameFormatLabel(live.format)} ·{' '}
                                            {v.ok
                                                ? db.playable
                                                : db.incomplete}{' '}
                                            ·{' '}
                                            {db.deckMeta(
                                                live.freePeople.length +
                                                    live.startingCompanionIds
                                                        .length,
                                                live.shadow.length,
                                                live.siteIds.length
                                            )}
                                        </S.DeckMeta>
                                    </S.DeckItem>
                                );
                            })}
                        </>
                    )}
                </S.DeckList>
            </S.Side>

            <S.Main>
                <S.EditorHeader>
                    <S.NameInput
                        value={draft.name}
                        onChange={(e) =>
                            mutate({ ...draft, name: e.target.value })
                        }
                    />
                    <S.FormatSelect>
                        <CustomSelect
                            variant="deck"
                            value={draftFormat}
                            aria-label={db.formatLabel}
                            options={GAME_FORMATS.map((f) => ({
                                value: f.id,
                                label: (
                                    <S.FormatSelectLabel>
                                        <span>{f.label}</span>
                                        <FormatMark format={f.id} />
                                    </S.FormatSelectLabel>
                                ),
                            }))}
                            onChange={(id) => {
                                mutate(
                                    applyCreationFormatChange(
                                        draft,
                                        id,
                                        creationDefaultsOpenRef.current.has(
                                            draft.id
                                        )
                                    )
                                );
                            }}
                        />
                    </S.FormatSelect>
                    <S.Badge $ok={Boolean(validation?.ok)}>
                        {validation?.ok ? db.playable : db.notPlayable}
                    </S.Badge>
                    <S.Stats>
                        {db.stats(
                            startingCost,
                            fpTotal,
                            draft.shadow.length,
                            draft.siteIds.length
                        )}
                    </S.Stats>
                </S.EditorHeader>

                <S.TargetBanner>
                    {db.nextCardTo}{' '}
                    <S.TargetBannerStrong>
                        {db.target[addTarget]}
                    </S.TargetBannerStrong>
                </S.TargetBanner>

                <S.Columns>
                    <S.Column
                        $active={
                            addTarget === 'startingCompanionIds' ||
                            addTarget === 'ringBearerId' ||
                            addTarget === 'oneRingId'
                        }
                    >
                        <S.ColumnHeader
                            type="button"
                            $active={
                                addTarget === 'startingCompanionIds'
                            }
                            onClick={() =>
                                chooseAddTarget('startingCompanionIds')
                            }
                        >
                            <S.ColumnTitle>
                                {db.startingFellowship}
                            </S.ColumnTitle>
                            <S.ColumnAddHint
                                $active={
                                    addTarget === 'startingCompanionIds'
                                }
                            >
                                {db.addHint}
                            </S.ColumnAddHint>
                        </S.ColumnHeader>
                        <S.SlotBlock>
                            <S.SlotLabel
                                type="button"
                                $active={addTarget === 'ringBearerId'}
                                onClick={() =>
                                    chooseAddTarget('ringBearerId')
                                }
                            >
                                {db.ringBearer}
                            </S.SlotLabel>
                            {rb ? (
                                <CardLine
                                    format={draftFormat}
                                    card={rb}
                                    onClick={() =>
                                        chooseAddTarget('ringBearerId')
                                    }
                                />
                            ) : null}
                            <S.SlotLabel
                                type="button"
                                $active={addTarget === 'oneRingId'}
                                onClick={() =>
                                    chooseAddTarget('oneRingId')
                                }
                            >
                                {db.oneRing}
                            </S.SlotLabel>
                            {ring ? (
                                <CardLine
                                    format={draftFormat}
                                    card={ring}
                                    onClick={() =>
                                        chooseAddTarget('oneRingId')
                                    }
                                />
                            ) : null}
                            <S.SlotLabel
                                type="button"
                                $active={
                                    addTarget === 'startingCompanionIds'
                                }
                                onClick={() =>
                                    chooseAddTarget('startingCompanionIds')
                                }
                            >
                                {db.fellowshipCount(startingCost)}
                            </S.SlotLabel>
                            {[...startCounts.entries()].map(([id, n]) => {
                                const c = cardOrThrow(id);
                                if (!c) return null;
                                const unitCost =
                                    startingUnitCostById.get(id) ??
                                    (Number(c.twilightCost) || 0);
                                const printed = Number(c.twilightCost) || 0;
                                const costHint =
                                    unitCost !== printed
                                        ? db.printedCost(unitCost, printed)
                                        : String(unitCost);
                                return (
                                    <CardLine
                                        format={draftFormat}
                                        key={id}
                                        card={c}
                                        count={n}
                                        suffix={db.costSuffix(costHint)}
                                        canAddCopy={
                                            cardFitsAddTarget(
                                                c,
                                                'startingCompanionIds'
                                            ) && canAddDrawCopy(draft, id)
                                        }
                                        onAddCopy={() =>
                                            addCopyToList(
                                                'startingCompanionIds',
                                                id
                                            )
                                        }
                                        onRemoveCopy={() =>
                                            removeFromList(
                                                'startingCompanionIds',
                                                id
                                            )
                                        }
                                    />
                                );
                            })}
                        </S.SlotBlock>
                    </S.Column>

                    <S.Column $active={addTarget === 'freePeople'}>
                        <S.ColumnHeader
                            type="button"
                            $active={addTarget === 'freePeople'}
                            onClick={() => chooseAddTarget('freePeople')}
                        >
                            <S.ColumnTitle>
                                {db.freePeoples(draft.freePeople.length)}
                            </S.ColumnTitle>
                            <S.ColumnAddHint
                                $active={addTarget === 'freePeople'}
                            >
                                {db.addHint}
                            </S.ColumnAddHint>
                        </S.ColumnHeader>
                        <S.CardList>
                            {[...fpCounts.entries()].map(([id, n]) => {
                                const c = cardOrThrow(id);
                                if (!c) return null;
                                return (
                                    <CardLine
                                        format={draftFormat}
                                        key={id}
                                        card={c}
                                        count={n}
                                        canAddCopy={canAddDrawCopy(draft, id)}
                                        onAddCopy={() =>
                                            addCopyToList('freePeople', id)
                                        }
                                        onRemoveCopy={() =>
                                            removeFromList('freePeople', id)
                                        }
                                    />
                                );
                            })}
                        </S.CardList>
                    </S.Column>

                    <S.Column $active={addTarget === 'shadow'}>
                        <S.ColumnHeader
                            type="button"
                            $active={addTarget === 'shadow'}
                            onClick={() => chooseAddTarget('shadow')}
                        >
                            <S.ColumnTitle>
                                {db.shadow(draft.shadow.length)}
                            </S.ColumnTitle>
                            <S.ColumnAddHint
                                $active={addTarget === 'shadow'}
                            >
                                {db.addHint}
                            </S.ColumnAddHint>
                        </S.ColumnHeader>
                        <S.CardList>
                            {[...shadowCounts.entries()].map(([id, n]) => {
                                const c = cardOrThrow(id);
                                if (!c) return null;
                                return (
                                    <CardLine
                                        format={draftFormat}
                                        key={id}
                                        card={c}
                                        count={n}
                                        canAddCopy={canAddDrawCopy(draft, id)}
                                        onAddCopy={() =>
                                            addCopyToList('shadow', id)
                                        }
                                        onRemoveCopy={() =>
                                            removeFromList('shadow', id)
                                        }
                                    />
                                );
                            })}
                        </S.CardList>
                    </S.Column>

                    <S.Column $compact $active={addTarget === 'siteIds'}>
                        <S.ColumnHeader
                            type="button"
                            $active={addTarget === 'siteIds'}
                            onClick={() => chooseAddTarget('siteIds')}
                        >
                            <S.ColumnTitle>
                                {db.adventure(draft.siteIds.length)}
                            </S.ColumnTitle>
                            <S.ColumnAddHint
                                $active={addTarget === 'siteIds'}
                            >
                                {db.addHint}
                            </S.ColumnAddHint>
                        </S.ColumnHeader>
                        <S.CardList $natural>
                            {draft.siteIds.map((id) => {
                                const c = cardOrThrow(id);
                                if (!c) return null;
                                return (
                                    <CardLine
                                        format={draftFormat}
                                        key={id}
                                        card={c}
                                        suffix={`· ${c.twilightCost ?? 0}`}
                                        onRemoveCopy={() =>
                                            removeFromList('siteIds', id)
                                        }
                                    />
                                );
                            })}
                        </S.CardList>
                    </S.Column>
                </S.Columns>
            </S.Main>

            <S.Catalog>
                <S.CatalogFilters>
                    <S.SearchInput
                        placeholder={db.searchPlaceholder}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                    <S.FilterRow>
                        <CustomSelect
                            variant="deck"
                            value={filterDim}
                            aria-label={db.filterTypeAria}
                            options={FILTER_KEYS.map((key) => ({
                                value: key,
                                label: db.filterDim[key],
                            }))}
                            onChange={(key) => {
                                setFilterDim(key);
                                setFilterValue('');
                            }}
                        />
                        <CustomSelect
                            variant="deck"
                            value={filterValue}
                            aria-label={db.filterValueAria}
                            options={[
                                { value: '', label: db.addFilter },
                                ...valueOptions.map((value) => ({
                                    value,
                                    label: labelForFilterValue(
                                        filterDim,
                                        value,
                                        uiLanguage
                                    ),
                                })),
                            ]}
                            onChange={(value) => {
                                setFilterValue(value);
                                if (value) addFilter(filterDim, value);
                            }}
                        />
                    </S.FilterRow>
                    <S.ChipRow>
                        {filters.map((f) => (
                            <S.Chip
                                key={f.id}
                                type="button"
                                title={db.removeFilter}
                                onClick={() => removeFilter(f.id)}
                            >
                                {f.label} ×
                            </S.Chip>
                        ))}
                    </S.ChipRow>
                </S.CatalogFilters>
                <S.CatalogList>
                    {catalog.slice(0, 250).map((card) => (
                        <CardLine
                            format={draftFormat}
                            key={card.id}
                            card={card}
                            onClick={() => addCard(card)}
                        />
                    ))}
                    {catalog.length > 250 && (
                        <S.DeckMeta style={{ padding: 8 }}>
{db.catalogLimit}
                        </S.DeckMeta>
                    )}
                    {catalog.length === 0 && (
                        <S.DeckMeta style={{ padding: 8 }}>
                            {db.noCards}
                        </S.DeckMeta>
                    )}
                </S.CatalogList>
            </S.Catalog>
            </S.Body>

            {validation &&
                (validation.errors.length > 0 ||
                    validation.warnings.length > 0) && (
                    <>
                        <S.IssuesFab
                            type="button"
                            $error={validation.errors.length > 0}
                            onClick={() => setIssuesOpen((o) => !o)}
                        >
                            {validation.errors.length > 0
                                ? db.problems(validation.errors.length)
                                : db.warnings(validation.warnings.length)}
                            {issuesOpen ? ' ▾' : ' ▸'}
                        </S.IssuesFab>
                        {issuesOpen && (
                            <S.IssuesToaster>
                                {validation.errors.map((e) => (
                                    <S.IssueLine
                                        key={e.code + e.message}
                                        $error
                                    >
                                        {formatDeckIssue(uiLanguage, e)}
                                    </S.IssueLine>
                                ))}
                                {validation.warnings.map((w) => (
                                    <S.IssueLine key={w.code + w.message}>
                                        {formatDeckIssue(uiLanguage, w)}
                                    </S.IssueLine>
                                ))}
                            </S.IssuesToaster>
                        )}
                    </>
                )}

            {hoveredData && (
                <S.HoveredCardsZone $orientation={hoveredData.orientation}>
                    {hoveredData.orientation === 'landscape' ? (
                        <SiteCard
                            site={toSiteForZoom(
                                hoveredData.card as CardState
                            )}
                            size="lg"
                        />
                    ) : (
                        <Card
                            card={{
                                ...(hoveredData.card as CardState),
                                instanceId:
                                    (hoveredData.card as CardState)
                                        .instanceId ||
                                    (hoveredData.card as CardState).id,
                            }}
                            size="lg"
                        />
                    )}
                </S.HoveredCardsZone>
            )}
            {codeModalNode}
        </S.Root>
    );
};
