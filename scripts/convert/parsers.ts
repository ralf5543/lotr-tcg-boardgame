import {
    GAME_PHASES,
    VALID_KEYWORDS,
    VALID_RACES,
    VALID_TARGET_TYPES,
    VALID_CULTURES,
} from './constants.ts';
import type { AbilityEffect } from '../../src/game/types.ts';

/**
 * Nettoie et supprime les guillemets/apostrophes environnants d'une chaîne de texte.
 */
export function stripQuotes(text?: string): string | undefined {
    if (!text) return undefined;
    const cleaned = text
        .trim()
        .replace(/^["'«»“”‘’`\s]+|["'«»“”‘’`\s]+$/g, '')
        .replace(/["“”«»]/g, '')
        .trim();
    return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Lit le contenu brut d'un CSV et gère les cellules contenant des retours à la ligne ou des guillemets.
 */
export function parseCsvContent(content: string): string[][] {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < content.length; i++) {
        const char = content[i];
        const nextChar = content[i + 1];

        if (char === '"') {
            if (inQuotes && nextChar === '"') {
                currentCell += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            currentRow.push(currentCell.trim());
            currentCell = '';
        } else if ((char === '\r' || char === '\n') && !inQuotes) {
            if (char === '\r' && nextChar === '\n') i++;
            currentRow.push(currentCell.trim());
            if (currentRow.some((cell) => cell.length > 0))
                rows.push(currentRow);
            currentRow = [];
            currentCell = '';
        } else {
            currentCell += char;
        }
    }

    if (currentCell || currentRow.length > 0) {
        currentRow.push(currentCell.trim());
        rows.push(currentRow);
    }

    return rows;
}

/**
 * Nettoie le texte de Lore (saveur) d'une carte.
 */
export function cleanLoreText(text?: string): string | undefined {
    return stripQuotes(text);
}

/**
 * Formate le texte de jeu : balises CSV → Markdown d’affichage.
 * Source de vérité CSV = `<keyword>…</keyword>` (pas `<b>`).
 */
export function formatGameText(text?: string): string | undefined {
    if (!text) return undefined;
    return text
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(
            /<keyword>Ambush<\/keyword>\s*(<symbol>twilight\d+<\/symbol>)/gi,
            '**Ambush** $1'
        )
        // Ancien markup HTML dans certaines traductions → même rendu que <keyword>
        .replace(/<b>([^<]+)<\/b>/gi, '**$1**')
        .replace(/<keyword>([^<]+)<\/keyword>/gi, '**$1**')
        // Point collé après le gras (`**fierce**.` → `**fierce.**`)
        .replace(/\*\*([^*]+?)\*\*\./g, (_m, inner: string) =>
            /[.!?…]$/.test(inner.trim()) ? `**${inner}**.` : `**${inner}.**`
        )
        .trim();
}

/**
 * Normalise le nom de la culture (ex: MAN -> MEN).
 */
export function mapCulture(cultureStr?: string): string | undefined {
    if (!cultureStr) return undefined;
    const cleanCulture = cultureStr.trim().toUpperCase();
    return cleanCulture === 'MAN' ? 'MEN' : cleanCulture;
}

/**
 * Extrait le portrait/signet au bas d'une carte (ex: Signet_Frodo -> FRODO).
 */
export function parseSignet(bottomIcon?: string): string | undefined {
    if (!bottomIcon || !bottomIcon.startsWith('Signet_')) return undefined;
    return bottomIcon.replace('Signet_', '').toUpperCase();
}

/**
 * Convertit une valeur de statistique texte en nombre (avec fallback textuel si la valeur primaire est vide).
 */
export function parseStat(
    primaryValue: string,
    fallbackText: string
): number | undefined {
    if (primaryValue !== '' && primaryValue !== undefined) {
        const parsed = parseInt(primaryValue, 10);
        if (!isNaN(parsed)) return parsed;
    }
    if (fallbackText && fallbackText.trim() !== '') {
        const parsedFallback = parseInt(fallbackText.trim(), 10);
        if (!isNaN(parsedFallback)) return parsedFallback;
    }
    return undefined;
}

/**
 * Construit l'objet i18n multilingue (Titre, Sous-titre, Texte de jeu, Lore).
 */
export function coerceOrphanGameTextAsLore(
    gameText: string | undefined,
    lore: string | undefined,
    englishHasGameText: boolean
): { gameText?: string; lore?: string } {
    const text = (gameText || '').trim();
    const loreText = (lore || '').trim();
    if (!englishHasGameText && text && !loreText) {
        return { lore: text };
    }
    return {
        ...(text ? { gameText: text } : {}),
        ...(loreText ? { lore: loreText } : {}),
    };
}

export function buildLangBlock(
    title?: string,
    subtitle?: string,
    gameText?: string,
    lore?: string
) {
    const block: Record<string, string | undefined> = {
        title: stripQuotes(title),
        subtitle: stripQuotes(subtitle),
        gameText: formatGameText(gameText),
        loreText: cleanLoreText(lore),
    };

    Object.keys(block).forEach((key) => {
        if (block[key] === undefined) delete block[key];
    });

    return Object.keys(block).length > 0 ? block : undefined;
}

/** Libellés de phase FR / EN (typos CSV inclus) → phase moteur. */
const FR_PHASE_LABEL_TO_PHASE: Record<string, string> = {
    skirmish: 'SKIRMISH',
    combat: 'SKIRMISH',
    maneuver: 'MANEUVER',
    manoeuvre: 'MANEUVER',
    fellowship: 'FELLOWSHIP',
    compagnie: 'FELLOWSHIP',
    communauté: 'FELLOWSHIP',
    archery: 'ARCHERY',
    archerie: 'ARCHERY',
    archeriet: 'ARCHERY',
    assignment: 'ASSIGNMENT',
    affectation: 'ASSIGNMENT',
    affectationt: 'ASSIGNMENT',
    regroup: 'REGROUP',
    regroupement: 'REGROUP',
    ralliement: 'REGROUP',
    response: 'RESPONSE',
    réponse: 'RESPONSE',
    reponse: 'RESPONSE',
    shadow: 'SHADOW',
    ombre: 'SHADOW',
};

type FrPhaseClause = { phase: string; text: string };

/**
 * Découpe le gametext FR en clauses de phase (bulles d’action).
 * Conserve `<symbol>` et `**…**` pour FormattedText.
 */
export function extractFrPhaseClauses(gameText?: string): FrPhaseClause[] {
    if (!gameText?.trim()) return [];

    const plain = gameText.replace(/\r/g, '');
    const markers: { phase: string; index: number }[] = [];

    const boldRe = /\*\*([^*]+?)\s*:?\*\*\s*:?\s*/gi;
    let match: RegExpExecArray | null;
    while ((match = boldRe.exec(plain)) !== null) {
        const key = match[1]
            .trim()
            .toLowerCase()
            .replace(/œ/g, 'oe')
            .replace(/\.$/, '');
        const phase = FR_PHASE_LABEL_TO_PHASE[key];
        if (!phase) continue;
        markers.push({ phase, index: match.index });
    }

    // Phase non gras en début de ligne : « Combat : … »
    const lineRe =
        /(?:^|\n)\s*(Combat|Skirmish|Manœuvre|Manoeuvre|Maneuver|Compagnie|Communauté|Fellowship|Archerie|Archery|Affectationt?|Assignment|Ralliement|Regroupement|Regroup|Réponse|Response|Ombre|Shadow)\s*:/gi;
    while ((match = lineRe.exec(plain)) !== null) {
        const key = match[1]
            .trim()
            .toLowerCase()
            .replace(/œ/g, 'oe');
        const phase = FR_PHASE_LABEL_TO_PHASE[key];
        if (!phase) continue;
        const index = match.index + match[0].indexOf(match[1]);
        if (markers.some((m) => Math.abs(m.index - index) < 3)) continue;
        markers.push({ phase, index });
    }

    markers.sort((a, b) => a.index - b.index);

    return markers
        .map((marker, i) => {
            const end =
                i + 1 < markers.length ? markers[i + 1].index : plain.length;
            const text = plain
                .slice(marker.index, end)
                .replace(/\s+/g, ' ')
                .trim();
            // « **Fellowship** or **Regroup:** … » : le premier marqueur
            // n’est pas une clause, juste le « ou » vers la suivante.
            const afterLabel = text
                .replace(/^\*\*[^*]+?\s*:?\*\*\s*:?\s*/i, '')
                .replace(
                    /^(?:Combat|Skirmish|Manœuvre|Manoeuvre|Maneuver|Compagnie|Communauté|Fellowship|Archerie|Archery|Affectationt?|Assignment|Ralliement|Regroupement|Regroup|Réponse|Response|Ombre|Shadow)\s*:?\s*/i,
                    ''
                )
                .trim();
            if (/^ou$/i.test(afterLabel) || /^or$/i.test(afterLabel)) {
                return null;
            }
            return { phase: marker.phase, text };
        })
        .filter((clause): clause is FrPhaseClause => clause !== null);
}

/**
 * Attache `textFr` à chaque ability en alignant les clauses de phase du
 * gametext FR (ordre si plusieurs clauses de même phase). Réutilise la
 * clause si le parseur a scindé un « ou » en plusieurs abilities.
 */
export function attachAbilityTextFr<T extends { phases?: string[]; textFr?: string }>(
    abilities: T[] | undefined,
    frenchGameText?: string
): T[] | undefined {
    if (!abilities?.length) return abilities;

    const clauses = extractFrPhaseClauses(formatGameText(frenchGameText));
    if (clauses.length === 0) return abilities;

    const used = new Set<number>();

    for (const ability of abilities) {
        const phase = (ability.phases || [])[0];
        if (!phase) continue;

        const unused = clauses
            .map((clause, index) => ({ clause, index }))
            .filter(
                ({ clause, index }) =>
                    clause.phase === phase && !used.has(index)
            );
        if (unused.length > 0) {
            used.add(unused[0].index);
            const text = unused[0].clause.text;
            // CSV FR parfois = copie EN : inutile pour les bulles FR.
            if (!looksLikeEnglishAbilityClause(text)) {
                ability.textFr = text;
            }
            continue;
        }

        const reuse = clauses.find((clause) => clause.phase === phase);
        if (reuse && !looksLikeEnglishAbilityClause(reuse.text)) {
            ability.textFr = reuse.text;
        }
    }

    return abilities;
}

/**
 * Clause FR absente / non traduite (CSV = copie EN).
 * Ex. Final Strike : « Shadow: If the fellowship… play Gollum from… »
 * (pas de « to », mais phase EN + tournure anglaise).
 */
function looksLikeEnglishAbilityClause(clause: string): boolean {
    const body = clause.replace(/\*\*/g, ' ');
    if (/\bpour\b/i.test(body)) return false;
    // Phase FR explicite → garder la clause.
    if (
        /\b(ombre|compagnie|communauté|manœuvre|manoeuvre|archerie|affectation|regroupement|ralliement|réponse|combat)\b/i.test(
            body
        )
    ) {
        return false;
    }
    // Phase EN restante (CSV non traduit) → ignorer pour textFr.
    if (
        /\b(skirmish|maneuver|fellowship|archery|assignment|regroup|response|shadow)\b/i.test(
            body
        )
    ) {
        return true;
    }
    return /\bto\b/i.test(body);
}

/**
 * Mot-clé Ambush X : `<keyword>Ambush</keyword> <symbol>twilightN</symbol>`
 * (espace optionnel, ex. Southron Invaders).
 */
const AMBUSH_KEYWORD_REGEX =
    /<keyword>Ambush<\/keyword>\s*<symbol>twilight(\d+)<\/symbol>/gi;

function collectAmbushKeywords(text: string): string[] {
    const found: string[] = [];
    const regex = new RegExp(AMBUSH_KEYWORD_REGEX.source, 'gi');
    let match;
    while ((match = regex.exec(text)) !== null) {
        const kw = `AMBUSH ${match[1]}`;
        if (!found.includes(kw)) found.push(kw);
    }
    return found;
}

function isAmbushGrantedToBearer(text: string, matchIndex: number): boolean {
    const before = text.slice(0, matchIndex);
    const splitAt = Math.max(
        before.lastIndexOf('<br>'),
        before.lastIndexOf('\n')
    );
    const clause = before.slice(splitAt === -1 ? 0 : splitAt);
    return /\bBearer\s+(?:is|gains)\b/i.test(clause);
}

/**
 * Mot-clé dans un « is / gains / make … Fierce » (While, Skirmish, etc.) —
 * ce n’est pas un mot-clé imprimé de la carte.
 */
function isGrantedKeywordMarkup(text: string, matchIndex: number): boolean {
    const before = text
        .slice(0, matchIndex)
        .replace(/<\/?[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trimEnd();
    return /\b(?:is(?:\s+an?)?|gains|make)\b[\w\s+'’-]*$/i.test(before);
}

/**
 * Extrait les mots-clés octroyés au porteur par une carte d'attachement ou de suivant.
 */
/**
 * « When [Name|this companion] is in your starting fellowship, his twilight cost is -N. »
 * Formes sûres seulement — refuse « and you can spot… », « each other… ».
 */
export function parseStartingFellowshipTwilightReduce(
    text?: string,
    cardTitle?: string
): number | undefined {
    if (!text) return undefined;
    const plain = stripAbilityMarkup(text)
        .replace(/[−–—―\uFFFD]/g, '-')
        .replace(/\s+/g, ' ')
        .trim();
    if (!plain) return undefined;
    // Variantes trop spécifiques → inerte.
    if (/\bstarting fellowship\b.+\band you can spot\b/i.test(plain)) {
        return undefined;
    }
    if (/\beach other\b.+\bin your starting fellowship\b/i.test(plain)) {
        return undefined;
    }

    const patterns = [
        /(?:When|If)\s+([\s\S]+?)\s+is in your starting fellowship,\s*(?:his|her|its)\s+twilight cost is\s*-\s*(\d+)\.?/i,
        /(?:When|If)\s+([\s\S]+?)\s+is in your starting fellowship,\s*(?:he|she|it)\s+is twilight cost\s*-\s*(\d+)\.?/i,
    ];

    for (const re of patterns) {
        const match = plain.match(re);
        if (!match) continue;
        const subject = (match[1] || '').trim();
        const n = parseInt(match[2] || '', 10);
        if (!Number.isFinite(n) || n <= 0) continue;
        if (/^this(?:\s+companion)?$/i.test(subject)) return n;
        if (
            cardTitle &&
            subject.toLowerCase() === cardTitle.toLowerCase()
        ) {
            return n;
        }
    }
    return undefined;
}

export function parseGrantsKeywords(text?: string): string[] | undefined {
    if (!text) return undefined;

    const granted = new Set<string>();
    const pattern = /\b([A-Z][a-z]*)\s+(?:is|gains)\s+(.+?)(?=<br|$|\n)/gi;
    let match;

    while ((match = pattern.exec(text)) !== null) {
        const subject = match[1];

        if (!/^(Bearer|He|She|It)$/i.test(subject) || !/^[A-Z]/.test(subject)) {
            continue;
        }

        const clauseAfterVerb = match[2];
        const kwRegex = /<keyword>([^<]+)<\/keyword>/gi;
        let kwMatch;

        while ((kwMatch = kwRegex.exec(clauseAfterVerb)) !== null) {
            const rawKw = kwMatch[1].trim().replace(/\.$/, '').toUpperCase();
            // Ambush X : la valeur est dans le symbole twilight, pas dans le tag keyword.
            if (rawKw === 'AMBUSH') continue;

            if (VALID_KEYWORDS.has(rawKw)) {
                granted.add(rawKw);
            }
        }

        for (const ambush of collectAmbushKeywords(clauseAfterVerb)) {
            granted.add(ambush);
        }
    }

    // « This site is a Plains. » (Strong Arms…) — terrain conféré au site hôte.
    const siteTerrainRe =
        /This site is (?:a |an )?(?:\*\*)?(?:<keyword>)?([A-Za-z][A-Za-z-]*)\.?(?:\*\*)?(?:<\/keyword>)?/gi;
    let siteMatch: RegExpExecArray | null;
    while ((siteMatch = siteTerrainRe.exec(text)) !== null) {
        const rawKw = siteMatch[1].trim().toUpperCase();
        if (VALID_KEYWORDS.has(rawKw)) {
            granted.add(rawKw);
        }
    }

    return granted.size > 0 ? Array.from(granted) : undefined;
}

/**
 * Extrait le coût détaillé du mot-clé AID sous forme d'objet structuré.
 */
export function parseAidCost(
    text?: string
): { type: 'TWILIGHT' | 'THREAT' | 'BURDEN'; amount: number } | undefined {
    if (!text) return undefined;

    // 1. Coût en Twilight : <keyword>Aid</keyword> - <symbol>twilightX</symbol>
    const twilightMatch = text.match(
        /<keyword>Aid<\/keyword>\s*-\s*<symbol>twilight(\d+)<\/symbol>/i
    );
    if (twilightMatch && twilightMatch[1]) {
        return { type: 'TWILIGHT', amount: parseInt(twilightMatch[1], 10) };
    }

    // 2. Coût en Menace : <keyword>Aid</keyword> - Add a threat. / Add 2 threats.
    const threatMatch = text.match(
        /<keyword>Aid<\/keyword>\s*-\s*Add\s+(a|\d+)\s+threat/i
    );
    if (threatMatch && threatMatch[1]) {
        const count =
            threatMatch[1].toLowerCase() === 'a'
                ? 1
                : parseInt(threatMatch[1], 10);
        return { type: 'THREAT', amount: count };
    }

    // 3. Coût en Fardeau : <keyword>Aid</keyword> - Add a burden. / Add 2 burdens.
    const burdenMatch = text.match(
        /<keyword>Aid<\/keyword>\s*-\s*Add\s+(a|\d+)\s+burden/i
    );
    if (burdenMatch && burdenMatch[1]) {
        const count =
            burdenMatch[1].toLowerCase() === 'a'
                ? 1
                : parseInt(burdenMatch[1], 10);
        return { type: 'BURDEN', amount: count };
    }

    return undefined;
}

/**
 * Extrait la liste globale des mots-clés d'une carte (Ambush, Ring-bound, Unbound, Aid, etc.).
 */
export function parseKeywords(
    text?: string,
    titleVO?: string,
    type?: string,
    _isRingbearer?: boolean
): string[] | undefined {
    const keywords: string[] = [];

    // --- A. Mot-clé AID systématique pour les Followers ---
    if (type === 'FOLLOWER') {
        keywords.push('AID');
    }

    if (text) {
        // --- B. Embuscade (Ambush X) : mot-clé du séide, pas celui conféré au porteur ---
        const ambushRegex = new RegExp(AMBUSH_KEYWORD_REGEX.source, 'gi');
        let ambushMatch;
        while ((ambushMatch = ambushRegex.exec(text)) !== null) {
            if (isAmbushGrantedToBearer(text, ambushMatch.index)) continue;
            const kw = `AMBUSH ${ambushMatch[1]}`;
            if (!keywords.includes(kw)) keywords.push(kw);
        }

        // --- C. Mots-clés standards (<keyword>WORD.</keyword>) ---
        // Un tag peut en contenir plusieurs : « Battleground. Underground. »
        const regex = /<keyword>([A-Z][^<]*\.)<\/keyword>/g;
        let match;
        while ((match = regex.exec(text)) !== null) {
            if (isGrantedKeywordMarkup(text, match.index)) continue;
            const parts = match[1]
                .split(/\./)
                .map((part) => part.trim())
                .filter(Boolean);
            for (const part of parts) {
                const upperKw = part.toUpperCase();

                // Éviter de dupliquer 'AID'
                if (upperKw.startsWith('AID')) continue;

                if (VALID_KEYWORDS.has(upperKw) && !keywords.includes(upperKw)) {
                    keywords.push(upperKw);
                }
            }
        }
    }

    // --- D. Statuts particuliers (Ring-bound, Unbound) ---
    if (
        titleVO &&
        titleVO.toLowerCase().startsWith('sam') &&
        !keywords.includes('RING-BOUND')
    ) {
        keywords.push('RING-BOUND');
    }

    return keywords.length > 0 ? keywords : undefined;
}

/**
 * Identifie les sous-types de cartes ainsi que les phases d'action autorisées (Manoeuvre, Archery, Skirmish, etc.).
 */
export function parseClassAndPhases(
    classStr?: string,
    englishText?: string,
    type?: string
) {
    const textPhasesSet = new Set<string>();
    const subTypeParts: string[] = [];

    // A. Lecture de la colonne Class du CSV
    if (classStr && classStr.trim()) {
        const parts = classStr.split(/[,;/]/);
        parts.forEach((part) => {
            part
                .trim()
                .split(/\s+or\s+/i)
                .forEach((subPart) => {
                    const cleanPart = subPart
                        .trim()
                        .toUpperCase()
                        .replace(/\s+/g, '-');
                    if (!cleanPart) return;

                    if (GAME_PHASES.has(cleanPart)) {
                        textPhasesSet.add(cleanPart);
                    } else {
                        subTypeParts.push(cleanPart);
                    }
                });
        });
    }

    // B. Analyse du texte anglais pour les balises <keyword> et les expressions "At the start of..."
    if (englishText) {
        // 1. Mots-clés de phase classiques (<keyword>Maneuver.</keyword>)
        const keywordRegex = /<keyword>([^<]+)<\/keyword>/gi;
        let match;
        while ((match = keywordRegex.exec(englishText)) !== null) {
            const rawKeyword = match[1]
                .replace(/[:.,]/g, '')
                .trim()
                .toUpperCase();
            if (GAME_PHASES.has(rawKeyword)) {
                textPhasesSet.add(rawKeyword);
            }
        }

        // 2. Détection des déclenchements "At the start of (each|the|your) [PHASE] phase"
        const startOfRegex =
            /At the start of (?:each|the|your)?\s*(\w+)\s+phase/gi;
        let startMatch;
        while ((startMatch = startOfRegex.exec(englishText)) !== null) {
            const phaseName = startMatch[1].toUpperCase(); // Ex: FELLOWSHIP, SHADOW, MANEUVER, etc.
            const startOfPhaseKey = `START_OF_${phaseName}`;

            if (GAME_PHASES.has(startOfPhaseKey)) {
                textPhasesSet.add(startOfPhaseKey);
            }
        }

        // 3. Règle spéciale : Le mot-clé Muster donne une action au début du Regroupement
        if (/<keyword>Muster<\/keyword>/i.test(englishText)) {
            textPhasesSet.add('START_OF_REGROUP');
        }

        // Pas d’ajout de phase pour « You may … to play this event during the X
        // phase » : la colonne Class reste la phase imprimée ; l’exception
        // vit dans une ability dédiée (For the Mark…), sans polluer le bandeau.
    }

    const detectedPhases = Array.from(textPhasesSet);
    const subtype =
        subTypeParts.length > 0 ? subTypeParts.join('-') : undefined;
    const isEvent = type === 'EVENT';

    return {
        subtype,
        phases:
            isEvent && detectedPhases.length > 0 ? detectedPhases : undefined,
        actionPhases:
            !isEvent && detectedPhases.length > 0 ? detectedPhases : undefined,
    };
}

/**
 * Détermine à quel type de cible une carte d'attachement ou un Suivant (Follower) peut être attaché.
 */
export function parseAttachedTo(
    text?: string,
    type?: string
): string[][] | null {
    if (!text) return null;

    // 🟢 RÈGLE ABSOLUE : Un Follower n'a PAS de propriété attachedTo d'origine !
    if (type === 'FOLLOWER') {
        return null;
    }

    // « Plays on a plains site you control » (terrain + contrôle)
    const terrainControlled = text.match(
        /plays on an?\s+([a-z-]+)\s+site you control/i
    );
    if (terrainControlled) {
        const siteKw = parseSiteLocationKeyword(terrainControlled[1]);
        if (siteKw) return [[siteKw, 'SITE']];
        return null;
    }

    // « Plays on a site you control » / « Plays on a site »
    if (/plays on a site(?:\s+you control)?/i.test(text)) {
        return [['SITE']];
    }

    // Détection spécifique aux Suivants (transfer to a companion / transfer to a minion)
    if (/transfer this to a companion/i.test(text)) {
        return [['COMPANION']];
    }
    if (/transfer this to a minion/i.test(text)) {
        return [['MINION']];
    }

    const match = text.match(/(?:Bearer must be|Plays on)\s+([^.\n]+)/i);
    if (!match) return null;

    let rawClause = match[1].replace(/\(except[^)]+\)/gi, '').trim();
    const textWithoutTags = rawClause.replace(/<[^>]+>/g, '').trim();
    const isGeneric = /^(a|an)\s+/i.test(textWithoutTags);

    if (!isGeneric && textWithoutTags.length > 0) {
        // Noms propres multiples : « Bilbo, Frodo, or Sam » → OU de titres
        // (sinon un seul critère « Bilbo, Frodo, or Sam » ne matche personne).
        if (/,|\bor\b/i.test(textWithoutTags)) {
            const names = textWithoutTags
                .split(/,|\bor\b/i)
                .map((part) => part.trim())
                .filter(Boolean);
            if (names.length > 1) {
                return names.map((name) => [name]);
            }
        }
        return [[textWithoutTags]];
    }

    function extractKeywords(segment: string) {
        const keywords: string[] = [];
        segment = segment.replace(
            /<(symbol|keyword)>(.*?)<\/\1>/gi,
            (_, _tag, content) => {
                if (content) {
                    const clean = content
                        .replace(
                            /[^a-zA-Z-áéíóúÁÉÍÓÚàèìòùÀÈÌÒÙäëïöüÄËÏÖÜûÛñÑ]/g,
                            ''
                        )
                        .toUpperCase();
                    if (clean) keywords.push(clean);
                }
                return ' ';
            }
        );

        const cleanSegment = segment.replace(/<[^>]+>/g, ' ');
        const words = cleanSegment.split(/\s+/);
        for (const word of words) {
            const cleanWord = word
                .replace(/[^a-zA-Z-áéíóúÁÉÍÓÚàèìòùÀÈÌÒÙäëïöüÄËÏÖÜûÛñÑ]/g, '')
                .toUpperCase();
            if (cleanWord && !['A', 'AN', 'OR'].includes(cleanWord)) {
                keywords.push(cleanWord);
            }
        }
        return keywords;
    }

    if (rawClause.includes(',') || /\bor\b/i.test(rawClause)) {
        const parts = rawClause.split(/,|\s+or\s+/i);
        const results: string[][] = [];
        for (const part of parts) {
            const kw = extractKeywords(part);
            if (kw.length > 0) results.push(kw);
        }
        return results.length > 0 ? results : null;
    }

    const combinedKeywords = extractKeywords(rawClause);
    return combinedKeywords.length > 0 ? [combinedKeywords] : null;
}

/** « Plays on a (terrain) site you control ». */
export function parseRequiresControlledSite(text?: string): boolean {
    if (!text) return false;
    return /plays on an?(?:\s+[a-z-]+)?\s+site you control/i.test(text);
}

/**
 * « If you have initiative (during the Shadow phase), you may play this
 * event/condition from your discard pile (; place it under your draw deck
 * instead of discarding it) » (7R61 / 7R63).
 */
export function parsePlayFromDiscard(text?: string):
    | {
          requiresInitiative: true;
          phase?: string;
          underDeckInsteadOfDiscard?: boolean;
      }
    | undefined {
    if (!text) return undefined;
    const match = text.match(
        /If you have initiative(?:\s+during the\s+(\w+)\s+phase)?,\s+you may play this(?:\s+\w+)?\s+from your discard pile(;?\s*place it under your draw deck instead of discarding it)?/i
    );
    if (!match) return undefined;
    return {
        requiresInitiative: true,
        ...(match[1] ? { phase: match[1].toUpperCase() } : {}),
        ...(match[2] ? { underDeckInsteadOfDiscard: true } : {}),
    };
}

/**
 * Analyse les conditions requises pour jouer une carte ("To play, ...").
 */
export function parseToPlayConditions(text?: string): any[] | undefined {
    if (!text) return undefined;

    const match = text.match(/(?:^|[\n.]).*?To play,\s+([^.\n]+)/i);
    if (!match) return undefined;

    let rawClause = match[1].trim();
    rawClause = rawClause.replace(/\((or\s+[^)]+)\)/gi, '$1');

    const protectedClause = rawClause
        .replace(/\b(\d+)\s+or\s+more\b/gi, '$1_OR_MORE')
        .replace(/\b(\d+)\s+or\s+less\b/gi, '$1_OR_LESS');

    function extractCount(str: string): number {
        const m = str.match(/\b(\d+)\b/);
        return m ? parseInt(m[1], 10) : 1;
    }

    function normalizeToken(token: string): string {
        const clean = token.replace(
            /[^a-zA-Z-áéíóúÁÉÍÓÚàèìòùÀÈÌÒÙäëïöüÄËÏÖÜûÛñÑ]/g,
            ''
        );
        const upper = clean.toUpperCase();
        const plurals: Record<string, string> = {
            ELVES: 'ELF',
            DWARVES: 'DWARF',
            HOBBITS: 'HOBBIT',
            ENTS: 'ENT',
            ORCS: 'ORC',
            RANGERS: 'RANGER',
            MINIONS: 'MINION',
            COMPANIONS: 'COMPANION',
            ALLIES: 'ALLY',
            KNIGHTS: 'KNIGHT',
            SPIDERS: 'SPIDER',
            TROLLS: 'TROLL',
            NAZGÛL: 'NAZGÛL',
        };
        return plurals[upper] || upper;
    }

    function parseStatConditions(segment: string) {
        const conds: any = {};
        const vitMatch = segment.match(
            /with\s+(\d+)(?:_OR_MORE|_OR_LESS)?\s+vitality/i
        );
        if (vitMatch) conds.minVitality = parseInt(vitMatch[1], 10);
        const strMatch = segment.match(
            /with\s+(\d+)(?:_OR_MORE|_OR_LESS)?\s+strength/i
        );
        if (strMatch) conds.minStrength = parseInt(strMatch[1], 10);
        return conds;
    }

    function parseTarget(bodyText: string) {
        const targets: string[] = [];
        let processedText = bodyText.replace(
            /<symbol>(gondor|rohan)<\/symbol>\s+men\b/gi,
            '<symbol>$1</symbol> MAN'
        );
        processedText = processedText.replace(
            /\b(gondor|rohan)\s+men\b/gi,
            '$1 MAN'
        );
        processedText = processedText.replace(
            /with\s+\d+(?:_OR_MORE|_OR_LESS)?\s+(vitality|strength|resistance)/gi,
            ''
        );

        let cleanBody = processedText.replace(
            /<symbol>(.*?)<\/symbol>/gi,
            (_, culture) => {
                if (culture) {
                    const token = normalizeFilterToken(String(culture));
                    targets.push(token || String(culture).toUpperCase());
                }
                return ' ';
            }
        );

        cleanBody = cleanBody.replace(
            /<keyword>(.*?)<\/keyword>/gi,
            (_, kw) => {
                if (kw) targets.push(kw.replace(/[:.,]/g, '').toUpperCase());
                return ' ';
            }
        );

        cleanBody = cleanBody.replace(/[*_#<>[\]()]/g, ' ').trim();
        const words = cleanBody.split(/\s+/).filter(Boolean);

        const EXCLUDED_WORDS = new Set([
            'A',
            'AN',
            'YOUR',
            'OR',
            'FROM',
            'IN',
            'PLAY',
            'HAND',
            'CARD',
            'CARDS',
            'SPOT',
            'EXERT',
            'DISCARD',
            'REMOVE',
            'ADD',
            'AND',
            'WITH',
            'MORE',
            'LESS',
            'THAN',
            'HAS',
            'HAVE',
            'VITALITY',
            'STRENGTH',
            'RESISTANCE',
        ]);

        for (const word of words) {
            const normalized = normalizeToken(word);
            if (normalized && !EXCLUDED_WORDS.has(normalized)) {
                let finalToken = normalized;
                if (
                    finalToken === 'MEN' &&
                    targets.some((t) => ['GONDOR', 'ROHAN'].includes(t))
                ) {
                    finalToken = 'MAN';
                }
                const isRaceOrType =
                    VALID_RACES.has(finalToken) ||
                    VALID_TARGET_TYPES.has(finalToken);
                const isCulture = VALID_CULTURES.has(finalToken);
                // Race/type (Man → MAN) avant nom. Culture seule en Title Case
                // (Gollum) → nom propre, pas culture GOLLUM.
                const isProperName = /^[A-ZÀ-Ÿ][a-zà-ÿéèêëàâäùûüôöîïç'’-]+$/u.test(
                    word
                );
                if (isRaceOrType) {
                    targets.push(finalToken);
                } else if (isProperName) {
                    targets.push(word);
                } else if (isCulture) {
                    targets.push(finalToken);
                } else {
                    targets.push(finalToken);
                }
            }
        }
        return targets;
    }

    const rawOptions = protectedClause.split(/\s+or\s+/i);
    const parsedOptions: any[] = [];

    for (let optionText of rawOptions) {
        optionText = optionText.trim();
        const optionObj: any = {};
        const segments = optionText.split(/\s+and\s+/i);

        for (let segment of segments) {
            segment = segment.trim();
            const verbMatch = segment.match(
                /\b(spot|exert|discard|remove|add)\b/i
            );
            const currentVerb = verbMatch ? verbMatch[1].toLowerCase() : 'spot';
            const count = extractCount(segment);

            if (
                /discard.*hand/i.test(segment) ||
                (currentVerb === 'discard' && /hand/i.test(segment))
            ) {
                optionObj.discardFromHand = count;
            } else if (/burdens?/i.test(segment)) {
                if (currentVerb === 'remove') optionObj.removeBurdens = count;
                else if (currentVerb === 'add') optionObj.addBurdens = count;
                else optionObj.spotBurdens = count;
            } else if (/threats?/i.test(segment)) {
                if (currentVerb === 'remove') optionObj.removeThreats = count;
                else if (currentVerb === 'add') optionObj.addThreats = count;
                else optionObj.spotThreats = count;
            } else {
                const targets = parseTarget(segment);
                const statConds = parseStatConditions(segment);

                if (targets.length > 0) {
                    const key =
                        currentVerb === 'discard'
                            ? 'discardFromPlay'
                            : currentVerb;
                    if (!optionObj[key]) optionObj[key] = [];

                    const targetObj: any = { count, target: [targets] };
                    if (Object.keys(statConds).length > 0) {
                        Object.assign(targetObj, statConds);
                    }
                    optionObj[key].push(targetObj);
                }
            }
        }
        if (Object.keys(optionObj).length > 0) {
            parsedOptions.push(optionObj);
        }
    }
    return parsedOptions.length > 0 ? parsedOptions : undefined;
}

const ABILITY_PHASES = [
    'FELLOWSHIP',
    'SHADOW',
    'MANEUVER',
    'ARCHERY',
    'ASSIGNMENT',
    'SKIRMISH',
    'REGROUP',
    'RESPONSE',
] as const;

function normalizeParsedKeyword(raw: string): string | undefined {
    const clean = raw
        .replace(/[:.]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
    if (VALID_KEYWORDS.has(clean)) return clean;
    const spaced = clean.replace(/(\w)\+(\d)/, '$1 +$2');
    if (VALID_KEYWORDS.has(spaced)) return spaced;
    return undefined;
}

function findKnownKeyword(text: string): string | undefined {
    const tagged = text.match(/<keyword>([^<]+)<\/keyword>/i);
    if (tagged) {
        const fromTag = normalizeParsedKeyword(tagged[1]);
        if (fromTag) return fromTag;
    }

    const plain = text
        .replace(/<[^>]+>/g, ' ')
        .replace(/[:.]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();

    const sorted = [...VALID_KEYWORDS].sort((a, b) => b.length - a.length);
    for (const kw of sorted) {
        if (plain.includes(kw)) return kw;
    }
    return undefined;
}

const FILTER_STOPWORDS = new Set([
    'A',
    'AN',
    'THE',
    'OR',
    'YOUR',
    'CARD',
    'CARDS',
    'HERE',
    'THAT',
]);

const FILTER_ALIASES: Record<string, string> = {
    URUKHAI: 'URUK-HAI',
    NAZGUL: 'NAZGÛL',
    RINGBEARER: 'RING-BEARER',
    ELVES: 'ELF',
    DWARVES: 'DWARF',
    HOBBITS: 'HOBBIT',
    RINGBOUND: 'RING-BOUND',
    PIPES: 'PIPE',
    COMPANIONS: 'COMPANION',
    MINIONS: 'MINION',
    ALLIES: 'ALLY',
    CONDITIONS: 'CONDITION',
    POSSESSIONS: 'POSSESSION',
    ARTIFACTS: 'ARTIFACT',
    EVENTS: 'EVENT',
    ENTS: 'ENT',
    HUNTERS: 'HUNTER',
    TRACKERS: 'TRACKER',
    MOUNTS: 'MOUNT',
    ORCS: 'ORC',
    BESIEGERS: 'BESIEGER',
};


type AddTempStatEffect = Extract<AbilityEffect, { type: 'ADD_TEMP_STAT' }>;
function normalizeFilterToken(raw: string): string {
    // Garder `_` (FREE_PEOPLES injecté depuis « Free Peoples »).
    const upper = raw.replace(/[^a-zA-ZÀ-ÿÛû_-]/g, '').toUpperCase();
    return FILTER_ALIASES[upper] || upper;
}

function isKnownFilterToken(token: string): boolean {
    return (
        VALID_RACES.has(token) ||
        VALID_TARGET_TYPES.has(token) ||
        VALID_CULTURES.has(token) ||
        VALID_KEYWORDS.has(token) ||
        // Mots-clés à valeur (HUNTER 1…) : le pluriel / le spot utilise la clé nue
        token === 'HUNTER' ||
        token === 'TOIL' ||
        token === 'AMBUSH' ||
        // Sceau (SIGNET_ARAGORN…)
        token.startsWith('SIGNET_') ||
        // État (While / spot) — pas un mot-clé imprimé
        token === 'EXHAUSTED' ||
        token === 'NOT_EXHAUSTED' ||
        token === 'UNWOUNDED' ||
        token === 'ROAMING' ||
        // Phase d’événement (Bilbo : « shire skirmish event »)
        token === 'FELLOWSHIP' ||
        token === 'SHADOW' ||
        token === 'MANEUVER' ||
        token === 'ARCHERY' ||
        token === 'ASSIGNMENT' ||
        token === 'SKIRMISH' ||
        token === 'REGROUP'
    );
}

function isProperNameToken(word: string): boolean {
    return /^[A-ZÀ-ŸÉ][a-zà-ÿ]/.test(word);
}

/** Sceaux connus (CSV / matchers) — accents retirés (Théoden → THEODEN). */
const KNOWN_SIGNETS = new Set(['ARAGORN', 'FRODO', 'GANDALF', 'THEODEN']);

function normalizeSignetToken(name: string): string {
    return String(name || '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toUpperCase();
}

/**
 * « who has|with the Frodo signet » / forme nue « Frodo signet »
 * → jeton SIGNET_FRODO (filtres de classe).
 */
function collapseSignetPhrases(raw: string): string {
    let out = raw.replace(
        /\b(?:who has|with) the ([\p{L}]+)\s+signet\b/giu,
        (_m, name: string) => {
            const token = normalizeSignetToken(name);
            if (!KNOWN_SIGNETS.has(token)) return _m;
            return ` SIGNET_${token} `;
        }
    );
    // « for each Frodo signet you spot » / « Gandalf signet »
    out = out.replace(/\b([\p{L}]+)\s+signet\b/giu, (_m, name: string) => {
        const token = normalizeSignetToken(name);
        if (!KNOWN_SIGNETS.has(token)) return _m;
        return ` SIGNET_${token} `;
    });
    return out;
}

/** Filtres de classe : uniquement tokens connus (ou nom propre). Reste inconnu → []. */
function parseClassFilters(raw: string): string[] {
    const filters: string[] = [];
    let unknown = false;
    let segment = collapseSignetPhrases(raw).replace(
        /<(symbol|keyword)>(.*?)<\/\1>/gi,
        (_, _tag, content) => {
            const token = normalizeFilterToken(String(content || ''));
            if (!token) return ' ';
            if (isKnownFilterToken(token)) {
                filters.push(token);
            } else {
                unknown = true;
            }
            return ' ';
        }
    );
    segment = segment.replace(/<[^>]+>/g, ' ');
    segment = segment
        .replace(/\bhand\s+weapons?\b/gi, 'HAND-WEAPON')
        .replace(/\branged\s+weapons?\b/gi, 'RANGED-WEAPON')
        .replace(/\bFree\s+Peoples\b/gi, 'FREE_PEOPLES');
    for (const word of segment.split(/\s+/).filter(Boolean)) {
        let token = normalizeFilterToken(word);
        // Pluriel de race Man (« dunland Men ») — culture Men reste via symbole.
        if (token === 'MEN') token = 'MAN';
        if (!token || FILTER_STOPWORDS.has(token)) continue;
        // « Gollum » (nom) ≠ culture GOLLUM (symbole). Title Case + culture
        // seule → nom propre.
        if (
            isProperNameToken(word) &&
            VALID_CULTURES.has(token) &&
            !VALID_RACES.has(token) &&
            !VALID_TARGET_TYPES.has(token)
        ) {
            filters.push(word);
            continue;
        }
        if (isKnownFilterToken(token)) {
            filters.push(token);
            continue;
        }
        if (isProperNameToken(word)) {
            filters.push(word);
            continue;
        }
        unknown = true;
    }
    if (unknown || filters.length === 0) return [];
    return filters;
}

function parseBearerMustBeName(fullText?: string): string | null {
    if (!fullText) return null;
    const match = fullText.match(/Bearer must be\s+([^.\n]+)/i);
    if (!match) return null;
    const name = match[1]
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!name || /^(a|an)\s+/i.test(name)) return null;
    return name;
}

function parseExertSubject(
    raw: string,
    cardTitle?: string,
    fullText?: string
): {
    target: 'SELF' | 'BEARER' | string[][];
    count: number;
    mode?: 'DESIGNATION';
    excludeSource?: boolean;
    /** « Exert 2 Elves » = N cartes distinctes (≠ twice sur une seule). */
    distinctTargets?: boolean;
} | null {
    let count = 1;
    let body = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    // « your Gollum » → propriétaire implicite, on ignore « your ».
    body = body.replace(/^your\s+/i, '');

    const twiceMatch = body.match(/^(.*)\s+twice$/i);
    if (twiceMatch) {
        count = 2;
        body = twiceMatch[1].trim();
    } else {
        const timesMatch = body.match(/^(.*)\s+(\d+)\s+times$/i);
        if (timesMatch) {
            count = parseInt(timesMatch[2], 10);
            body = timesMatch[1].trim();
        }
    }

    if (/^\d+\s+/.test(body) || /^(one|two)\s+/i.test(body)) {
        const numbered = body.match(/^(one|two|\d+)\s+(.+)$/i);
        if (!numbered) return null;
        const n = parseBurdenWord(numbered[1]);
        if (!n) return null;
        const filters = parseClassFilters(numbered[2]);
        if (filters.length === 0) return null;
        return {
            target: [filters],
            count: n,
            mode: 'DESIGNATION',
            distinctTargets: n > 1,
        };
    }

    // « spot X pipes » : X = nombre variable, la classe passe par les filtres connus.
    const variableClass = body.match(/^X\s+(.+)$/i);
    if (variableClass) {
        const filters = parseClassFilters(variableClass[1]);
        if (filters.length === 0) return null;
        return { target: [filters], count: 1 };
    }

    if (/^bearer$/i.test(body)) {
        return { target: 'BEARER', count };
    }
    if (/^this\b/i.test(body)) {
        return { target: 'SELF', count };
    }
    if (/^(him|her|it)$/i.test(body)) {
        return { target: 'SELF', count };
    }

    const title = (cardTitle || '').trim();
    if (title && body.toLowerCase() === title.toLowerCase()) {
        return { target: 'SELF', count };
    }

    const bearerName = parseBearerMustBeName(fullText);
    if (bearerName && body.toLowerCase() === bearerName.toLowerCase()) {
        return { target: 'BEARER', count };
    }

    const articleMatch = body.match(/^(a|an)\s+(.+)$/i);
    if (articleMatch) {
        const filters = parseClassFilters(articleMatch[2]);
        if (filters.length === 0) return null;
        return { target: [filters], count, mode: 'DESIGNATION' };
    }

    // « another orc minion » → filtres + excludeSource (pas la carte elle-même)
    const anotherMatch = body.match(/^another\s+(.+)$/i);
    if (anotherMatch) {
        const filters = parseClassFilters(anotherMatch[1]);
        if (filters.length === 0) return null;
        return {
            target: [filters],
            count,
            mode: 'DESIGNATION',
            excludeSource: true,
        };
    }

    // « Gollum or Sméagol » / « your Gollum or your Sméagol »
    const orNames = body.match(
        /^([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?)\s+or\s+(?:your\s+)?([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?)$/iu
    );
    if (orNames) {
        const a = orNames[1].replace(/^your\s+/i, '').trim();
        const b = orNames[2].trim();
        const looksName = (s: string) =>
            /[a-zà-ÿ]/i.test(s) &&
            s !== s.toUpperCase() &&
            !/\b(and|each|minion|companion|character)\b/i.test(s);
        if (looksName(a) && looksName(b)) {
            return {
                target: [[a], [b]],
                count,
                mode: 'DESIGNATION',
            };
        }
    }

    // « Saruman or an isengard Man » (Men Will Fall…)
    const orNameOrClass = body.match(
        /^([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?)\s+or\s+(?:a|an)\s+(.+)$/iu
    );
    if (orNameOrClass) {
        const name = orNameOrClass[1].replace(/^your\s+/i, '').trim();
        const filters = parseClassFilters(orNameOrClass[2]);
        const looksName =
            /[a-zà-ÿ]/i.test(name) &&
            name !== name.toUpperCase() &&
            !/\b(and|each|minion|companion|character)\b/i.test(name);
        if (looksName && filters.length > 0) {
            return {
                target: [[name], filters],
                count,
                mode: 'DESIGNATION',
            };
        }
    }

    // « your » restant (ex. « your other … ») : pas encore.
    if (/^your\b/i.test(body)) return null;

    // « Wizard » / « Man » sans article (souvent après `(?:a|an)?` consommé
    // par le regex appelant) → filtres connus, pas un nom propre brut.
    const classFilters = parseClassFilters(body);
    if (classFilters.length > 0) {
        return { target: [classFilters], count, mode: 'DESIGNATION' };
    }

    return { target: [[body]], count };
}

type ParsedExertSubject = NonNullable<ReturnType<typeof parseExertSubject>>;

/** Sélecteur d’exert depuis parseExertSubject (dont distinctTargets). */
function exertSelectorFromSubject(subject: ParsedExertSubject) {
    return {
        count: subject.count,
        target: subject.target,
        ...(subject.mode ? { mode: subject.mode } : {}),
        ...(subject.excludeSource ? { excludeSource: true } : {}),
        ...(subject.distinctTargets ? { distinctTargets: true } : {}),
    };
}

/** `this companion` / `him` / le nom de la carte → SELF. Autre nom → on refuse. */
function parseAllowSkirmishTarget(
    raw: string,
    cardTitle?: string
): 'SELF' | null {
    const who = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^(this companion|him|her|it)$/i.test(who)) return 'SELF';
    const title = (cardTitle || '').trim();
    if (title && who.toLowerCase() === title.toLowerCase()) return 'SELF';
    return null;
}

function parseUntilExpiry(
    effectText: string,
    phase: string
): 'REGROUP' | 'SKIRMISH' | 'TURN_END' {
    if (/until the regroup phase/i.test(effectText)) return 'REGROUP';
    if (/until the end of (?:the |this )?skirmish/i.test(effectText)) {
        return 'SKIRMISH';
    }
    if (/until the end of (?:the |this )?turn/i.test(effectText)) {
        return 'TURN_END';
    }
    return phase === 'SKIRMISH' ? 'SKIRMISH' : 'REGROUP';
}

/** « (limit +5) » en fin de clause make. */
function stripMakeStatLimit(effectText: string): {
    text: string;
    limit?: number;
} {
    const match = effectText
        .replace(/\s+/g, ' ')
        .trim()
        .match(/^(.*?)\s*\(\s*limit\s*\+(\d+)\s*\)\s*\.?$/i);
    if (!match) return { text: effectText };
    const limit = parseInt(match[2], 10);
    if (!Number.isFinite(limit) || limit <= 0) return { text: effectText };
    return { text: match[1].trim(), limit };
}

/** Nom de la carte → « this companion … » pour réutiliser le parse make SELF. */
function rewriteNamedSelfMakeText(
    effectText: string,
    cardTitle?: string
): string {
    const title = (cardTitle || '').trim();
    if (!title) return effectText;
    const plain = effectText
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (plain.toLowerCase().startsWith(`${title.toLowerCase()} `)) {
        return `this companion ${plain.slice(title.length).trim()}`;
    }
    return effectText;
}

function parseEffectTarget(
    effectText: string,
    costTarget: 'SELF' | 'BEARER' | string[][]
): 'SELF' | 'BEARER' | string[][] {
    if (/^\s*bearer\b/i.test(effectText.replace(/<[^>]+>/g, '').trim())) {
        return 'BEARER';
    }
    if (costTarget === 'BEARER') return 'BEARER';
    if (costTarget === 'SELF') return 'SELF';
    // « make him » vise la même carte que le coût nommé (Exert Sam → Sam, pas l’event).
    return costTarget;
}

const STAT_NAMES: Record<string, 'STRENGTH' | 'VITALITY' | 'RESISTANCE'> = {
    STRENGTH: 'STRENGTH',
    VITALITY: 'VITALITY',
    RESISTANCE: 'RESISTANCE',
};

function parseMakeEffectPiece(chunk: string):
    | { kind: 'keyword'; keyword: string }
    | { kind: 'stat'; stat: 'STRENGTH' | 'VITALITY' | 'RESISTANCE'; value: number }
    | undefined {
    const keyword = findKnownKeyword(chunk);
    if (keyword) return { kind: 'keyword', keyword };

    const plain = chunk
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = plain.match(
        /^(strength|vitality|resistance)\s*([+-]\d+)\b/i
    );
    if (!match) return undefined;

    const stat = STAT_NAMES[match[1].toUpperCase()];
    if (!stat) return undefined;
    return { kind: 'stat', stat, value: parseInt(match[2], 10) };
}

function parseMakeEffectsFromRemainder(
    remainder: string,
    effectTarget: 'SELF' | 'BEARER' | 'SKIRMISHING' | 'WINNER' | string[][],
    expiresAtPhase: 'REGROUP' | 'SKIRMISH' | 'TURN_END'
) {
    const pieces = remainder
        .split(/\band\b/i)
        .map((piece) => piece.trim())
        .filter(Boolean);
    if (pieces.length === 0) return undefined;

    const parsed = pieces.map(parseMakeEffectPiece);
    if (parsed.some((piece) => !piece)) return undefined;

    return parsed.map((piece) =>
        piece!.kind === 'keyword'
            ? {
                  type: 'ADD_TEMP_KEYWORD' as const,
                  keyword: piece!.keyword,
                  target: effectTarget,
                  expiresAtPhase,
              }
            : {
                  type: 'ADD_TEMP_STAT' as const,
                  stat: piece!.stat,
                  value: piece!.value,
                  target: effectTarget,
                  expiresAtPhase,
              }
    );
}

function parseMakeEffects(
    effectText: string,
    effectTarget: 'SELF' | 'BEARER' | 'SKIRMISHING' | 'WINNER' | string[][],
    expiresAtPhase: 'REGROUP' | 'SKIRMISH' | 'TURN_END'
) {
    const remainder = remainderAfterPronoun(effectText);
    if (!remainder) return undefined;
    return parseMakeEffectsFromRemainder(
        remainder,
        effectTarget,
        expiresAtPhase
    );
}

function splitClassAndMakeRemainder(
    effectText: string
): { classRaw: string; remainder: string } | null {
    const noUntil = effectText
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+until the .+$/i, '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.\s]+$/, '');

    const stat = noUntil.match(
        /^(.*?)\s+((?:strength|vitality|resistance)\s*[+-]\d+(?:\s+and\s+[\s\S]+)?)$/i
    );
    if (stat?.[1]?.trim()) {
        return { classRaw: stat[1].trim(), remainder: stat[2].trim() };
    }

    // « make a X companion gain hunter 1 » (Run Until Found, etc.)
    const gainKwTagged = noUntil.match(
        /^(.*?)\s+gains?\s+(<keyword>[^<]+<\/keyword>(?:\s+and\s+[\s\S]+)?)$/i
    );
    if (gainKwTagged?.[1]?.trim() && findKnownKeyword(gainKwTagged[2])) {
        return {
            classRaw: gainKwTagged[1].trim(),
            remainder: gainKwTagged[2].trim(),
        };
    }

    const gainKwPlain = noUntil.match(
        /^(.*?)\s+gains?\s+((?:damage|defender)\s*\+\d+|fierce|archer|hunter\s*\d+)(\s+and\s+[\s\S]+)?$/i
    );
    if (gainKwPlain?.[1]?.trim() && findKnownKeyword(gainKwPlain[2])) {
        return {
            classRaw: gainKwPlain[1].trim(),
            remainder: `${gainKwPlain[2]}${gainKwPlain[3] || ''}`.trim(),
        };
    }

    const kwTagged = noUntil.match(
        /^(.*?)\s+(<keyword>[^<]+<\/keyword>(?:\s+and\s+[\s\S]+)?)$/i
    );
    if (kwTagged?.[1]?.trim() && findKnownKeyword(kwTagged[2])) {
        return { classRaw: kwTagged[1].trim(), remainder: kwTagged[2].trim() };
    }

    const kwPlain = noUntil.match(
        /^(.*?)\s+((?:damage|defender)\s*\+\d+|fierce|archer)(\s+and\s+[\s\S]+)?$/i
    );
    if (kwPlain?.[1]?.trim() && findKnownKeyword(kwPlain[2])) {
        return {
            classRaw: kwPlain[1].trim(),
            remainder: `${kwPlain[2]}${kwPlain[3] || ''}`.trim(),
        };
    }

    return null;
}

function parseOrBearingBonus(effectText: string): {
    base: string;
    value: number;
    attachment: string[][];
} | null {
    const match = effectText
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+if bearing a\s+([\s\S]+?)\s*\)\s*\.?$/i
        );
    if (!match) return null;
    const filters = parseClassFilters(match[3]);
    if (filters.length === 0) return null;
    return {
        base: match[1].trim(),
        value: parseInt(match[2], 10),
        attachment: [filters],
    };
}

/** « … strength +N (or +M if you have initiative) » — refuse and / keyword. */
function parseOrInitiativeBonus(effectText: string): {
    base: string;
    value: number;
} | null {
    const match = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+if you have initiative\s*\)\s*\.?$/i
        );
    if (!match) return null;
    if (/\b(and|damage|discard|wound|fierce|archer|hunter)\b/i.test(match[0])) {
        return null;
    }
    const value = parseInt(match[2], 10);
    if (!Number.isFinite(value) || value === 0) return null;
    return { base: match[1].trim(), value };
}

/**
 * « … strength +N (or +M if he or she has resistance K or more) »
 * (Pledge of Loyalty…)
 * Aussi : « if that companion has resistance K or more » (Rally the Company).
 */
function parseOrResistanceBonus(effectText: string): {
    base: string;
    value: number;
    min: number;
} | null {
    const match = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+if (?:he or she|he|she|it|that companion|that minion|that character) has resistance\s+(\d+)\s+or more\s*\)\s*\.?$/i
        );
    if (!match) return null;
    if (/\b(and|damage|discard|wound|fierce|initiative|hand)\b/i.test(match[0])) {
        return null;
    }
    const value = parseInt(match[2], 10);
    const min = parseInt(match[3], 10);
    if (
        !Number.isFinite(value) ||
        value === 0 ||
        !Number.isFinite(min) ||
        min < 0
    ) {
        return null;
    }
    return { base: match[1].trim(), value, min };
}

/** « … strength +N (or +M when skirmishing a roaming minion) » */
function parseOrSkirmishingBonus(effectText: string): {
    base: string;
    value: number;
    match: string[][];
} | null {
    const cleaned = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    // Battle Cry : « or +3 if he or she is skirmishing a minion who has a damage bonus »
    const damageBonus = cleaned.match(
        /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+if (?:he or she|he|she|it) is skirmishing (?:a|an) minion who has a damage bonus\s*\)\s*\.?$/i
    );
    if (damageBonus) {
        const value = parseInt(damageBonus[2], 10);
        if (!Number.isFinite(value) || value === 0) return null;
        return {
            base: damageBonus[1].trim(),
            value,
            match: [['MINION', 'DAMAGE']],
        };
    }

    const match = cleaned.match(
        /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+when skirmishing\s+((?:a|an)\s+.+?)\s*\)\s*\.?$/i
    );
    if (!match) return null;
    if (
        /\b(and|damage|discard|wound|fierce|initiative|hand)\b/i.test(
            match[0]
        )
    ) {
        return null;
    }
    const value = parseInt(match[2], 10);
    if (!Number.isFinite(value) || value === 0) return null;
    const filters = parseClassFilters(match[3]);
    if (filters.length === 0) return null;
    return { base: match[1].trim(), value, match: [filters] };
}

/** « … strength +N (or +M if you have fewer than K cards in hand) » */
function parseOrFewerCardsInHandBonus(effectText: string): {
    base: string;
    fewerThan: number;
    value: number;
} | null {
    const match = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+if you have fewer than\s+(\d+)\s+cards?\s+in hand\s*\)\s*\.?$/i
        );
    if (!match) return null;
    if (/\b(and|damage|discard|wound|fierce|initiative)\b/i.test(match[0])) {
        return null;
    }
    const value = parseInt(match[2], 10);
    const fewerThan = parseInt(match[3], 10);
    if (
        !Number.isFinite(value) ||
        value === 0 ||
        !Number.isFinite(fewerThan) ||
        fewerThan <= 0
    ) {
        return null;
    }
    return { base: match[1].trim(), fewerThan, value };
}

/** « … strength +N (or +M at a river site) » (The Lady's Blessing…)
 *  « … +N (or +M if that minion is at a battleground or plains site) » (Overrun…) */
function parseOrAtSiteBonus(effectText: string): {
    base: string;
    value: number;
    keywords: string[];
} | null {
    const plain = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const multi = plain.match(
        /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+(?:if that [\w’-]+\s+is\s+)?at an?\s+([\w\s\/-]+?)\s+site\s*\)\s*\.?$/i
    );
    if (!multi) return null;
    if (
        /\b(and|damage|discard|wound|fierce|initiative|hand|resistance|skirmishing|spot)\b/i.test(
            multi[0]
        )
    ) {
        return null;
    }
    const value = parseInt(multi[2], 10);
    if (!Number.isFinite(value) || value === 0) return null;
    const terrains = multi[3]
        .split(/\s*(?:,\s*|\s+or\s+|\/)\s*/i)
        .map((t) => t.trim())
        .filter(Boolean);
    const keywords = terrains
        .map((t) => parseSiteLocationKeyword(t))
        .filter((k): k is string => Boolean(k));
    if (keywords.length === 0 || keywords.length !== terrains.length) {
        return null;
    }
    return { base: multi[1].trim(), value, keywords };
}

/**
 * « … strength +N (or +M if the fellowship has moved more than once this turn) »
 * (Final Shot…).
 */
function parseOrMovedMoreThanOnceBonus(effectText: string): {
    base: string;
    value: number;
} | null {
    const match = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+if the fellowship has moved more than once this turn\s*\)\s*\.?$/i
        );
    if (!match) return null;
    if (/\b(and|damage|discard|wound|fierce|initiative)\b/i.test(match[0])) {
        return null;
    }
    const value = parseInt(match[2], 10);
    if (!Number.isFinite(value) || value === 0) return null;
    return { base: match[1].trim(), value };
}

/**
 * « … strength +N (or +M if it is a lurker) » (Strength in Shadows…).
 */
function parseOrTargetKeywordBonus(effectText: string): {
    base: string;
    value: number;
    keyword: string;
} | null {
    const match = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+if (?:he or she|he|she|it) is an?\s+([\w-]+)\s*\)\s*\.?$/i
        );
    if (!match) return null;
    if (/\b(and|damage|discard|wound|fierce|initiative|skirmishing)\b/i.test(match[0])) {
        return null;
    }
    const value = parseInt(match[2], 10);
    if (!Number.isFinite(value) || value === 0) return null;
    const filters = parseClassFilters(match[3]);
    const keyword = filters.find((token) => token === token.toUpperCase());
    if (!keyword) return null;
    return { base: match[1].trim(), value, keyword };
}

/** « … strength +N (or +M if you can spot an exhausted companion) » (Furor…) */
function parseOrSpotBonus(effectText: string): {
    base: string;
    value: number;
    count: number;
    target: string[][];
} | null {
    const match = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^([\s\S]+?)\s*\(\s*or\s+\+(\d+)\s+if you can spot\s+((?:a|an|\d+)\s+[\s\S]+?)\s*\)\s*\.?$/i
        );
    if (!match) return null;
    if (
        /\b(and|damage|discard|wound|fierce|initiative|fewer than)\b/i.test(
            match[0]
        )
    ) {
        return null;
    }
    const value = parseInt(match[2], 10);
    if (!Number.isFinite(value) || value === 0) return null;
    const spotRaw = match[3].trim();
    const countMatch = spotRaw.match(/^(a|an|one|\d+)\s+(.+)$/i);
    if (!countMatch) return null;
    const count = parseBurdenWord(countMatch[1]) || 1;
    const filters = parseClassFilters(countMatch[2]);
    if (filters.length === 0) return null;
    return {
        base: match[1].trim(),
        value,
        count,
        target: [filters],
    };
}

/**
 * « … strength +N (and damage +M if he or she has resistance K or more) »
 * (War Now Calls Us…)
 */
function parseAndDamageIfResistanceBonus(effectText: string): {
    base: string;
    keyword: string;
    minResistance: number;
} | null {
    const match = effectText
        .replace(/<\/?keyword>/gi, '')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^([\s\S]+?)\s*\(\s*and\s+((?:damage|defender)\s*\+\s*\d+)\s+if\s+(?:he or she|he|she|it|they|bearer)\s+has resistance\s+(\d+)\s+or more\s*\)\s*\.?$/i
        );
    if (!match) return null;
    const grant = parseWhileKeywordGrant(match[2]);
    if (!grant) return null;
    const minResistance = parseInt(match[3], 10);
    if (!Number.isFinite(minResistance) || minResistance < 0) return null;
    return {
        base: match[1].trim(),
        keyword: grant.keyword,
        minResistance,
    };
}

function parseMakeTargetAndEffects(
    effectText: string,
    costTarget: 'SELF' | 'BEARER' | string[][],
    expiresAtPhase: 'REGROUP' | 'SKIRMISH' | 'TURN_END'
):
    | {
          target: 'SELF' | 'BEARER' | 'SKIRMISHING' | 'WINNER' | string[][];
          effects: NonNullable<ReturnType<typeof parseMakeEffectsFromRemainder>>;
      }
    | undefined {
    const andDamageRes = parseAndDamageIfResistanceBonus(effectText);
    const bearing = andDamageRes
        ? null
        : parseOrBearingBonus(effectText);
    const initiative =
        andDamageRes || bearing ? null : parseOrInitiativeBonus(effectText);
    const resistance =
        andDamageRes || bearing || initiative
            ? null
            : parseOrResistanceBonus(effectText);
    const skirmishing =
        andDamageRes || bearing || initiative || resistance
            ? null
            : parseOrSkirmishingBonus(effectText);
    const fewerHand =
        andDamageRes || bearing || initiative || resistance || skirmishing
            ? null
            : parseOrFewerCardsInHandBonus(effectText);
    const spotBonus =
        andDamageRes ||
        bearing ||
        initiative ||
        resistance ||
        skirmishing ||
        fewerHand
            ? null
            : parseOrSpotBonus(effectText);
    const atSiteBonus =
        andDamageRes ||
        bearing ||
        initiative ||
        resistance ||
        skirmishing ||
        fewerHand ||
        spotBonus
            ? null
            : parseOrAtSiteBonus(effectText);
    const movedBonus =
        andDamageRes ||
        bearing ||
        initiative ||
        resistance ||
        skirmishing ||
        fewerHand ||
        spotBonus ||
        atSiteBonus
            ? null
            : parseOrMovedMoreThanOnceBonus(effectText);
    const keywordBonus =
        andDamageRes ||
        bearing ||
        initiative ||
        resistance ||
        skirmishing ||
        fewerHand ||
        spotBonus ||
        atSiteBonus ||
        movedBonus
            ? null
            : parseOrTargetKeywordBonus(effectText);
    const textToParse =
        andDamageRes?.base ??
        bearing?.base ??
        initiative?.base ??
        resistance?.base ??
        skirmishing?.base ??
        fewerHand?.base ??
        spotBonus?.base ??
        atSiteBonus?.base ??
        movedBonus?.base ??
        keywordBonus?.base ??
        effectText;
    if (bearing && bearing.value <= 0) return undefined;
    if (initiative && initiative.value <= 0) return undefined;
    if (resistance && resistance.value <= 0) return undefined;
    if (skirmishing && skirmishing.value <= 0) return undefined;
    if (fewerHand && fewerHand.value <= 0) return undefined;
    if (spotBonus && spotBonus.value <= 0) return undefined;
    if (atSiteBonus && atSiteBonus.value <= 0) return undefined;
    if (movedBonus && movedBonus.value <= 0) return undefined;
    if (keywordBonus && keywordBonus.value <= 0) return undefined;

    const effectPlain = textToParse
        .replace(/him or her/gi, 'him')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ');
    if (/\bor\b/i.test(effectPlain)) return undefined;

    const pronounTarget = parseEffectTarget(textToParse, costTarget);
    const pronounEffects = parseMakeEffects(
        textToParse,
        pronounTarget,
        expiresAtPhase
    );
    let parsed:
        | {
              target: 'SELF' | 'BEARER' | 'SKIRMISHING' | 'WINNER' | string[][];
              effects: NonNullable<
                  ReturnType<typeof parseMakeEffectsFromRemainder>
              >;
          }
        | undefined;
    if (pronounEffects) {
        parsed = { target: pronounTarget, effects: pronounEffects };
    } else {
        const thisMatch = textToParse
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .match(/^this\s+\w+\s+([\s\S]+)/i);
        if (thisMatch) {
            const effects = parseMakeEffectsFromRemainder(
                thisMatch[1],
                'SELF',
                expiresAtPhase
            );
            if (effects) parsed = { target: 'SELF', effects };
        }
    }

    if (!parsed) {
        const split = splitClassAndMakeRemainder(textToParse);
        if (!split) return undefined;
        const another = split.classRaw.match(/^another\s+(.+)$/i);
        // « each Hobbit companion strength +2 » (There and Back Again…)
        const each = another
            ? null
            : split.classRaw.match(/^each\s+(.+)$/i);
        const article =
            another || each ? null : split.classRaw.match(/^(a|an)\s+(.+)$/i);
        const classBody = another?.[1] || each?.[1] || article?.[2];
        if (!classBody) return undefined;
        if (
            /\b(and|or|each|skirmishing|that|your|another)\b/i.test(classBody)
        ) {
            return undefined;
        }
        // « a gondor companion bearing a hand weapon » → filtres + bearing.
        let classForFilters = classBody;
        let bearingNeed: string[][] | undefined;
        const bearingClause = classBody.match(
            /^(.*?)\s+bearing (?:a |an )?(.+)$/i
        );
        if (bearingClause) {
            classForFilters = bearingClause[1].trim();
            const borneFilters = parseClassFilters(bearingClause[2]);
            if (!classForFilters || borneFilters.length === 0) {
                return undefined;
            }
            bearingNeed = [borneFilters];
        }
        const filters = parseClassFilters(classForFilters);
        if (filters.length === 0) return undefined;
        const effects = parseMakeEffectsFromRemainder(
            split.remainder,
            [filters],
            expiresAtPhase
        );
        if (!effects) return undefined;
        const withBearing = bearingNeed
            ? effects.map((effect) =>
                  effect.type === 'ADD_TEMP_STAT'
                      ? { ...effect, bearing: bearingNeed }
                      : effect
              )
            : effects;
        parsed = {
            target: [filters],
            effects: another
                ? withBearing.map((effect) =>
                      effect.type === 'ADD_TEMP_KEYWORD' ||
                      effect.type === 'ADD_TEMP_STAT'
                          ? { ...effect, excludeSource: true }
                          : effect
                  )
                : each
                  ? withBearing.map((effect) =>
                        effect.type === 'ADD_TEMP_KEYWORD' ||
                        effect.type === 'ADD_TEMP_STAT'
                            ? { ...effect, all: true }
                            : effect
                    )
                  : withBearing,
        };
    }

    if (bearing) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            bearing.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).bearingBonus = {
            value: bearing.value,
            attachment: bearing.attachment,
        };
    }

    if (initiative) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            initiative.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).valueIfInitiative = initiative.value;
    }

    if (resistance) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            resistance.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).valueIfResistance = {
            min: resistance.min,
            value: resistance.value,
        };
    }

    if (skirmishing) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            skirmishing.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).valueIfSkirmishing = {
            value: skirmishing.value,
            match: skirmishing.match,
        };
    }

    if (fewerHand) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            fewerHand.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).valueIfFewerCardsInHand = {
            fewerThan: fewerHand.fewerThan,
            value: fewerHand.value,
        };
    }

    if (spotBonus) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            spotBonus.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).valueIfSpot = {
            count: spotBonus.count,
            target: spotBonus.target,
            value: spotBonus.value,
        };
    }

    if (atSiteBonus) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            atSiteBonus.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).valueIfAtSiteKeyword =
            atSiteBonus.keywords.length === 1
                ? {
                      keyword: atSiteBonus.keywords[0] as NonNullable<
                          AddTempStatEffect['valueIfAtSiteKeyword']
                      >['keyword'],
                      value: atSiteBonus.value,
                  }
                : {
                      keywords: atSiteBonus.keywords as NonNullable<
                          AddTempStatEffect['valueIfAtSiteKeyword']
                      >['keywords'],
                      value: atSiteBonus.value,
                  };
    }

    if (movedBonus) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            movedBonus.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).valueIfFellowshipMovedMoreThanOnce =
            movedBonus.value;
    }

    if (keywordBonus) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (
            !statEffect ||
            statEffect.type !== 'ADD_TEMP_STAT' ||
            keywordBonus.value <= statEffect.value
        ) {
            return undefined;
        }
        (statEffect as AddTempStatEffect).valueIfTargetKeyword = {
            keyword: keywordBonus.keyword as NonNullable<
                AddTempStatEffect['valueIfTargetKeyword']
            >['keyword'],
            value: keywordBonus.value,
        };
    }

    if (andDamageRes) {
        const statEffects = parsed.effects.filter(
            (effect) => effect.type === 'ADD_TEMP_STAT'
        );
        if (statEffects.length !== 1 || parsed.effects.length !== 1) {
            return undefined;
        }
        const statEffect = statEffects[0];
        if (!statEffect || statEffect.type !== 'ADD_TEMP_STAT') {
            return undefined;
        }
        parsed.effects.push({
            type: 'ADD_TEMP_KEYWORD',
            keyword: andDamageRes.keyword,
            target: parsed.target,
            expiresAtPhase,
            ifResistance: { min: andDamageRes.minResistance },
        });
    }

    return parsed;
}

function remainderAfterPronoun(effectText: string): string | undefined {
    const pronounMatch = effectText.match(
        /^\s*(him or her|him|her|it|bearer|that\s+[\w’-]+)\s+/i
    );
    if (!pronounMatch) return undefined;

    const remainder = effectText.slice(pronounMatch[0].length);
    const remainderPlain = remainder.replace(/<[^>]+>/g, ' ').trim();
    if (/^(a|an)\s+/i.test(remainderPlain)) return undefined;
    return remainder;
}

function remainderAfterWinnerRef(effectText: string): string | undefined {
    const refMatch = effectText.match(
        /^\s*(him or her|him|her|it|that\s+[\w’-]+)\s+/i
    );
    if (!refMatch) return undefined;

    const remainder = effectText.slice(refMatch[0].length);
    const remainderPlain = remainder.replace(/<[^>]+>/g, ' ').trim();
    if (/^(a|an)\s+/i.test(remainderPlain)) return undefined;
    return remainder;
}

const NON_CHARACTER_FILTERS = new Set([
    'CONDITION',
    'POSSESSION',
    'ARTIFACT',
    'SITE',
    'EVENT',
    'FOLLOWER',
    'HAND-WEAPON',
    'RANGED-WEAPON',
]);

function isCharacterishHealTarget(
    target: 'SELF' | 'BEARER' | 'SKIRMISHING' | 'WINNER' | string[][]
): boolean {
    if (target === 'SELF' || target === 'BEARER') return true;
    if (!Array.isArray(target)) return false;
    const tokens = target.flat().map((token) => token.toUpperCase());
    if (tokens.some((token) => NON_CHARACTER_FILTERS.has(token))) return false;
    return tokens.length > 0;
}

/**
 * Anciennement : bloquait coût désigné ≠ effet désigné (double halo non géré).
 * Le plateau enchaîne désormais coût → effet : plus de conflit structurel.
 */
function effectTargetConflictsWithCost(
    _costTarget: 'SELF' | 'BEARER' | string[][],
    _effectTarget: 'SELF' | 'BEARER' | 'SKIRMISHING' | 'WINNER' | string[][]
): boolean {
    return false;
}

/** Cible d’un soin / d’une défausse : him, bearer, that CLASS, a CLASS. */
function parseNounTarget(
    raw: string,
    costTarget: 'SELF' | 'BEARER' | string[][],
    cardTitle?: string
): 'SELF' | 'BEARER' | string[][] | null {
    const normalized = raw
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/him or her/gi, 'him')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.\s]+$/, '')
        .replace(/\s+from play$/i, '')
        .trim();
    const plain = normalized.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!plain) return null;

    // « every / all conditions » → géré à part (DISCARD_ALL)
    if (/^(every|all)\s+conditions?$/i.test(plain)) {
        return [['CONDITION']];
    }

    // « a Shadow possession or Shadow artifact » / « a isengard or moria condition »
    const dnf = parseArticleOrFilters(plain);
    if (dnf) return dnf;

    if (
        /\b(and|or|each|every|all|may|from|twice|times|up to|except|stacked|borne)\b/i.test(
            plain
        )
    ) {
        return null;
    }

    if (/^(him|her|it)$/i.test(plain)) {
        return parseEffectTarget(normalized, costTarget);
    }
    if (/^bearer$/i.test(plain)) return 'BEARER';
    if (/^this(?:\s+[\w’-]+)?$/i.test(plain)) return 'SELF';
    const title = (cardTitle || '').trim();
    if (title && plain.toLowerCase() === title.toLowerCase()) return 'SELF';
    if (/^that\s+[\w’-]+$/i.test(plain)) {
        if (costTarget === 'SELF' || costTarget === 'BEARER') return null;
        return costTarget;
    }

    // Nom propre sans article (« Discard Gollum », « Discard Sméagol »)
    if (!/\s/.test(plain) && isProperNameToken(plain)) {
        return [[plain]];
    }

    // « another pipeweed » → filtres (excludeSource côté coût)
    const another = plain.match(/^another\s+([\s\S]+)$/i);
    if (another) {
        const filters = parseClassFilters(another[1]);
        if (filters.length === 0) return null;
        return [filters];
    }

    const article = normalized.match(/^(a|an)\s+([\s\S]+)$/i);
    if (!article) return null;
    const filters = parseClassFilters(article[2]);
    if (filters.length === 0) return null;
    return [filters];
}

/**
 * « a X or Y TYPE » → [[X,TYPE],[Y,TYPE]]
 * « a Shadow possession or Shadow artifact » → [[SHADOW,POSSESSION],[SHADOW,ARTIFACT]]
 */
function parseArticleOrFilters(plain: string): string[][] | null {
    const article = plain.match(/^(a|an)\s+(.+)$/i);
    if (!article) return null;
    const body = article[2].trim();
    if (!/\bor\b/i.test(body)) return null;

    // Forme B d’abord : « isengard or moria condition » (TYPE partagé à la fin)
    // Pas si une branche contient déjà un type (« Shadow possession or Shadow artifact »)
    const shared = body.match(
        /^(.+?)\s+or\s+(.+?)\s+(condition|possession|artifact|companion|minion|ally|character)s?$/i
    );
    const typeWordRe =
        /\b(condition|possession|artifact|companion|minion|ally|character)s?\b/i;
    if (
        shared &&
        !typeWordRe.test(shared[1]) &&
        !typeWordRe.test(shared[2])
    ) {
        const left = parseClassFilters(shared[1]);
        const right = parseClassFilters(shared[2]);
        const typeToken = normalizeFilterToken(shared[3]);
        if (
            left.length > 0 &&
            right.length > 0 &&
            isKnownFilterToken(typeToken)
        ) {
            return [
                [...left, typeToken],
                [...right, typeToken],
            ];
        }
    }

    // Forme A : « Shadow possession or Shadow artifact » (chaque branche complète)
    const branches = body.split(/\s+or\s+/i).map((b) => b.trim());
    if (branches.length < 2) return null;
    const branchFilters = branches.map((b) => parseClassFilters(b));
    if (branchFilters.every((f) => f.length > 0)) {
        return branchFilters;
    }
    return null;
}

function isDiscardEveryAll(raw: string): boolean {
    const plain = raw
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.\s]+$/, '')
        .replace(/\s+from play$/i, '');
    return /^(every|all)\s+conditions?$/i.test(plain);
}

function phasesJoinedByOr(
    markers: {
        phases: string[];
        phase: string;
        markerStart: number;
        bodyStart: number;
    }[],
    index: number,
    text: string
): string[] {
    const extras: string[] = [];
    for (let i = index; i > 0; i--) {
        const prev = markers[i - 1];
        const prevBody = stripAbilityMarkup(
            text.slice(prev.bodyStart, markers[i].markerStart)
        );
        if (!/^or$/i.test(prevBody)) break;
        extras.unshift(...prev.phases);
    }
    return [...extras, ...markers[index].phases];
}

function parseWinsSkirmishWinner(
    raw: string,
    cardTitle?: string
): { winner: 'SELF' | 'BEARER' | string[][]; yours?: boolean } | null {
    const plain = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^this\b/i.test(plain)) return { winner: 'SELF' };
    if (/^bearer$/i.test(plain)) return { winner: 'BEARER' };
    const title = (cardTitle || '').trim();
    if (title && plain.toLowerCase() === title.toLowerCase()) {
        return { winner: 'SELF' };
    }
    if (/^(another|each)\b/i.test(plain)) return null;

    const yours = /^your\s+/i.test(plain);
    const withoutArticle = raw.replace(/^(a|an|the|your)\s+/i, '');
    const stripped = withoutArticle
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (/^(another|each)\b/i.test(stripped)) return null;

    const filters = parseClassFilters(withoutArticle);
    if (filters.length === 0) return null;
    return yours ? { winner: [filters], yours: true } : { winner: [filters] };
}

function parseLosesSkirmishLoser(
    raw: string,
    cardTitle?: string
): { loser: 'SELF' | 'BEARER' | string[][]; yours?: boolean } | null {
    const plain = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^this\b/i.test(plain)) return { loser: 'SELF' };
    if (/^bearer$/i.test(plain)) return { loser: 'BEARER' };
    const title = (cardTitle || '').trim();
    if (title && plain.toLowerCase() === title.toLowerCase()) {
        return { loser: 'SELF' };
    }
    if (/^(another|each)\b/i.test(plain)) return null;

    const yours = /^your\s+/i.test(plain);
    const withArticle = plain.replace(/^your\s+/i, '').trim();
    // parseArticleOrFilters exige « a/an … or … »
    const orDnf = parseArticleOrFilters(
        /^(a|an)\s+/i.test(withArticle) ? withArticle : `a ${withArticle}`
    );
    if (orDnf) {
        return yours ? { loser: orDnf, yours: true } : { loser: orDnf };
    }

    const withoutArticle = raw.replace(/^(a|an|the|your)\s+/i, '');
    const stripped = withoutArticle
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (/^(another|each)\b/i.test(stripped)) return null;

    const filters = parseClassFilters(withoutArticle);
    if (filters.length === 0) return null;
    return yours ? { loser: [filters], yours: true } : { loser: [filters] };
}

function winsSkirmishCostIsSafe(cost: Record<string, unknown>): boolean {
    const selectors = [
        ...((cost.exert as { target?: unknown }[] | undefined) || []),
        ...((cost.spot as { target?: unknown }[] | undefined) || []),
    ];
    for (const req of selectors) {
        if (req.target === 'SELF' || req.target === 'BEARER') continue;
        if (!Array.isArray(req.target)) return false;
        const tokens = (req.target as string[][]).flat();
        if (
            tokens.some(
                (token) =>
                    !isKnownFilterToken(token) && !isProperNameToken(token)
            )
        ) {
            return false;
        }
    }
    return true;
}

function parseWinsSkirmishResponse(
    body: string,
    cardTitle: string | undefined,
    cardId: string | undefined,
    abilityIndex: number,
    fullText?: string
): Record<string, unknown> | null {
    const match = body.match(
        /^If\s+([\s\S]+?)\s+wins a skirmish,\s*([\s\S]+)/i
    );
    if (!match) return null;

    const winnerParsed = parseWinsSkirmishWinner(match[1].trim(), cardTitle);
    if (!winnerParsed) return null;

    // `<br>` avant le marqueur suivant ne doit pas faire échouer le match de clause.
    const rest = match[2]
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.\s]+$/g, '');

    // « transfer this condition from your support area to the losing character »
    // (Blade Tip…) — le reste du body peut contenir Limit / Wound bearer…
    const transferToLoser = rest.match(
        /^transfer this(?:\s+(?:condition|possession|card))?\s+from your support area to the losing character(?:\.\s*Limit 1 per character)?\.?/i
    );
    if (transferToLoser) {
        const clause = `RESPONSE: If ${match[1].trim()} wins a skirmish, ${transferToLoser[0]}`
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .replace(/\s+\./g, '.')
            .trim();
        return {
            id: `${cardId || 'ability'}:${abilityIndex}`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [],
            effects: [
                {
                    type: 'TRANSFER_SELF',
                    from: ['SUPPORT'],
                    attachTo: 'SKIRMISH_LOSER',
                    limitOnePerCharacter:
                        /Limit 1 per character/i.test(transferToLoser[0]) ||
                        /Limit 1 per character/i.test(rest),
                },
            ],
            source: 'SELF',
            text: clause,
        };
    }

    // « discard cards and wounds on that Orc and stack that Orc on this condition » (Goblin Swarms…)
    const stackWinnerOnSelf = rest.match(
        /^discard cards and wounds on that \w+ and stack that \w+ on this condition\.?$/i
    );
    if (stackWinnerOnSelf) {
        const clause = `RESPONSE: If ${match[1].trim()} wins a skirmish, ${rest}`
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .replace(/\s+\./g, '.')
            .trim();
        return {
            id: `${cardId || 'ability'}:${abilityIndex}`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [],
            effects: [
                {
                    type: 'STACK_ON_SELF',
                    from: 'PLAY',
                    target: 'WINNER',
                },
            ],
            source: 'SELF',
            text: clause,
        };
    }

    // « wound a companion (except the Ring-bearer) »
    const woundExcept = rest.match(
        /^wound\s+(a|an)\s+companion\s*\(\s*except the Ring-bearer\s*\)\.?$/i
    );
    if (woundExcept) {
        const clause = `RESPONSE: If ${match[1].trim()} wins a skirmish, ${rest}`
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .replace(/\s+\./g, '.')
            .trim();
        return {
            id: `${cardId || 'ability'}:${abilityIndex}`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    target: [['COMPANION']],
                    excludeRingBearer: true,
                },
            ],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: clause,
        };
    }

    // « exert him to discard a Free Peoples condition » (Pale Blade…)
    const exertDiscard = rest.match(
        /^exert\s+([\s\S]+?)\s+to discard\s+((?:a|an)\s+[\s\S]+)$/i
    );
    if (exertDiscard) {
        const discardParsed = parseCountedDiscardTarget(
            exertDiscard[2].trim(),
            cardTitle
        );
        if (discardParsed) {
            const bearerName = parseBearerMustBeName(fullText);
            const bearerKey = bearerName
                ? bearerName
                      .replace(/^(a|an|the)\s+/i, '')
                      .replace(/\s+/g, ' ')
                      .trim()
                      .toLowerCase()
                : '';
            let exertSubject = parseExertSubject(
                exertDiscard[1].trim(),
                cardTitle,
                fullText
            );
            let winner = winnerParsed.winner;
            const who = exertDiscard[1].trim();
            const whoIsPronoun = /^(him|her|it)$/i.test(who);
            const whoKey = who
                .replace(/^(a|an|the)\s+/i, '')
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();
            const whoIsBearerName = Boolean(bearerKey) && whoKey === bearerKey;
            const winnerKey = stripAbilityMarkup(match[1])
                .replace(/^(a|an|the)\s+/i, '')
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();
            const winnerIsBearerName =
                Boolean(bearerKey) && winnerKey === bearerKey;
            if (
                bearerName &&
                (whoIsPronoun || whoIsBearerName) &&
                (winnerIsBearerName || winner === 'BEARER')
            ) {
                exertSubject = { target: 'BEARER', count: 1 };
                winner = 'BEARER';
            } else if (
                whoIsPronoun &&
                Array.isArray(winner) &&
                winner.length === 1 &&
                winner[0]?.length === 1 &&
                isProperNameToken(String(winner[0][0]))
            ) {
                // Attachement sans « Bearer must be » lisible : him + vainqueur nommé.
                exertSubject = { target: 'BEARER', count: 1 };
                winner = 'BEARER';
            }
            if (exertSubject) {
                const clause = `RESPONSE: If ${match[1].trim()} wins a skirmish, ${rest}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
                return {
                    id: `${cardId || 'ability'}:${abilityIndex}`,
                    phases: ['RESPONSE'],
                    optional: true,
                    trigger: {
                        type: 'WINS_SKIRMISH',
                        winner,
                        ...(winnerParsed.yours ? { yours: true } : {}),
                    },
                    cost: [
                        {
                            exert: [
                                {
                                    count: exertSubject.count,
                                    target: exertSubject.target,
                                    ...(exertSubject.mode
                                        ? { mode: exertSubject.mode }
                                        : {}),
                                },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'DISCARD',
                            count: discardParsed.count,
                            target: discardParsed.target,
                        },
                    ],
                    source: winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                    text: clause,
                };
            }
        }
    }

    const toMake = rest.match(/^(?:([\s\S]+?)\s+to\s+)?make\s+([\s\S]+)/i);
    if (!toMake) return null;

    const costText = toMake[1]?.trim();
    const effectText = toMake[2].trim();
    const effectPlain = effectText.replace(/<[^>]+>/g, ' ');
    if (
        /\b(heal|discard|wound|kill|play|draw|stack|control|reveal|prevent)\b/i.test(
            effectPlain
        )
    ) {
        return null;
    }

    let cost: Record<string, unknown>[] = [];
    if (costText) {
        const parsedCost = parsePreventCostOption(costText, cardTitle);
        if (!parsedCost || !winsSkirmishCostIsSafe(parsedCost)) return null;
        cost = [parsedCost];
    }

    const expiresAtPhase = parseUntilExpiry(effectText, 'RESPONSE');
    const remainder = remainderAfterWinnerRef(effectText);
    if (!remainder) return null;
    const effects = parseMakeEffectsFromRemainder(
        remainder,
        'WINNER',
        expiresAtPhase
    );
    if (!effects || effects.length === 0) return null;

    const clause = `RESPONSE: If ${match[1].trim()} wins a skirmish, ${rest}`
        .replace(/<[^>]+>/g, '')
        .replace(/\s+/g, ' ')
        .replace(/\s+\./g, '.')
        .trim();

    return {
        id: `${cardId || 'ability'}:${abilityIndex}`,
        phases: ['RESPONSE'],
        trigger: {
            type: 'WINS_SKIRMISH',
            winner: winnerParsed.winner,
            ...(winnerParsed.yours ? { yours: true } : {}),
        },
        cost,
        effects,
        source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
        text: clause,
    };
}

function parseWoundTriggerTarget(
    raw: string
):
    | {
          target: 'SELF' | 'BEARER' | string[][];
          minResistance?: number;
          excludeSource?: boolean;
      }
    | null {
    const cleaned = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (/^bearer$/i.test(cleaned)) return { target: 'BEARER' };
    if (/^this\b/i.test(cleaned)) return { target: 'SELF' };

    let minResistance: number | undefined;
    let classRaw = cleaned;
    const resMatch = cleaned.match(
        /^([\s\S]+?)\s+who has resistance\s+(\d+)\s+or more$/i
    );
    if (resMatch) {
        classRaw = resMatch[1].trim();
        const n = parseInt(resMatch[2], 10);
        if (!Number.isFinite(n) || n < 0) return null;
        minResistance = n;
    }

    const another = classRaw.match(/^another\s+(.+)$/i);
    const withoutArticle = (another ? another[1] : classRaw).replace(
        /^(a|an|the)\s+/i,
        ''
    );
    const filters = parseClassFilters(withoutArticle);
    if (filters.length === 0) return null;
    return {
        target: [filters],
        ...(minResistance != null ? { minResistance } : {}),
        ...(another ? { excludeSource: true } : {}),
    };
}

/**
 * « a shire condition or shire possession » → DNF de cibles ABOUT_TO_DISCARD.
 */
function parseAboutToDiscardTarget(raw: string): string[][] | null {
    const plain = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
    const withoutArticle = plain.replace(/^(a|an|the)\s+/i, '');
    const parts = withoutArticle
        .split(/\s+or\s+/i)
        .map((part) => part.trim())
        .filter(Boolean);
    if (parts.length === 0) return null;
    const dnf: string[][] = [];
    for (const part of parts) {
        const filters = parseClassFilters(part);
        if (filters.length === 0) return null;
        dnf.push(filters);
    }
    return dnf.length > 0 ? dnf : null;
}

function parsePreventCostClause(
    segment: string,
    cardTitle?: string,
    fullText?: string
): Record<string, unknown> | null {
    const text = segment.replace(/[.,;]+$/g, '').trim();
    if (!text) return null;

    const addTw = text.match(/^add\s*<symbol>twilight(\d+)<\/symbol>$/i);
    if (addTw) return { addTwilight: parseInt(addTw[1], 10) };

    const remTw = text.match(/^remove\s*<symbol>twilight(\d+)<\/symbol>$/i);
    if (remTw) return { removeTwilight: parseInt(remTw[1], 10) };

    const spotTw = text.match(
        /^spot\s+(\d+)\s+twilight tokens?$/i
    );
    if (spotTw) return { spotTwilight: parseInt(spotTw[1], 10) };

    const discardHand = text.match(
        /^discard\s+(a|one|two|\d+)\s+cards?\s+from hand$/i
    );
    if (discardHand) {
        const count = parseBurdenWord(discardHand[1]);
        if (!count) return null;
        return { discardFromHand: count };
    }

    if (/^discard\s+this(?:\s+[\w’-]+)?$/i.test(text)) {
        return { discardFromPlay: [{ count: 1, target: 'SELF' }] };
    }

    // « add a shire token here » / « add 2 dwarven tokens on this card »
    const addTokensHere = text.match(
        /^add\s+(a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\s+(?:here|from here|on this card|to this card)$/i
    );
    if (addTokensHere) {
        const count = parseCultureTokenCount(addTokensHere[1]);
        const culture = parseCultureTokenSpec(addTokensHere[2]);
        if (
            count &&
            culture &&
            culture !== 'ANY' &&
            culture !== 'FREE_PEOPLES'
        ) {
            return {
                placeCultureTokens: {
                    culture,
                    count,
                    on: 'SELF',
                },
            };
        }
        return null;
    }

    // « remove an urukhai token from here » / « remove 2 dwarven tokens from here »
    // « remove a gollum token here » / « remove a token from this card »
    const removeTokensHere = text.match(
        /^remove\s+(a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\s+(?:from here|here|from this card)$/i
    );
    if (removeTokensHere) {
        const count = parseCultureTokenCount(removeTokensHere[1]);
        const culture = parseCultureTokenSpec(removeTokensHere[2]);
        if (count && culture) {
            return {
                removeCultureTokens: {
                    culture,
                    count,
                    from: 'SELF',
                },
            };
        }
        return null;
    }

    // « remove 2 dwarven tokens » (n’importe laquelle de tes cartes — Arod, etc.)
    const removeTokensAny = text.match(
        /^remove\s+(a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?$/i
    );
    if (removeTokensAny) {
        const count = parseCultureTokenCount(removeTokensAny[1]);
        const culture = parseCultureTokenSpec(removeTokensAny[2]);
        if (count && culture) {
            return {
                removeCultureTokens: {
                    culture,
                    count,
                },
            };
        }
        return null;
    }

    const discardAClass = text.match(/^discard\s+((?:a|an)\s+.+)$/i);
    if (discardAClass && !/\bfrom hand\b/i.test(text)) {
        const noun = parseNounTarget(discardAClass[1], [['']]);
        if (noun && Array.isArray(noun)) {
            return {
                discardFromPlay: [
                    { count: 1, target: noun, mode: 'DESIGNATION' },
                ],
            };
        }
        return null;
    }

    const exertMatch = text.match(/^Exert\s+([\s\S]+)$/i);
    if (exertMatch) {
        if (/\b(and|or)\b/i.test(exertMatch[1])) return null;
        const subject = parseExertSubject(exertMatch[1], cardTitle, fullText);
        if (!subject) return null;
        return {
            exert: [
                {
                    count: subject.count,
                    target: subject.target,
                    ...(subject.mode ? { mode: subject.mode } : {}),
                },
            ],
        };
    }

    const spotMatch = text.match(/^spot\s+([\s\S]+)$/i);
    if (spotMatch) {
        if (/\b(and|or)\b/i.test(spotMatch[1])) return null;
        if (/\b(twilight|tokens?|burdens?|threats?)\b/i.test(spotMatch[1])) {
            return null;
        }
        const subject = parseExertSubject(spotMatch[1], cardTitle, fullText);
        if (!subject) return null;
        return {
            spot: [
                {
                    count: subject.count,
                    target: subject.target,
                    ...(subject.excludeSource ? { excludeSource: true } : {}),
                },
            ],
        };
    }

    return null;
}

function mergePreventCostClauses(
    clauses: Record<string, unknown>[]
): Record<string, unknown> | null {
    const option: Record<string, unknown> = {};
    for (const clause of clauses) {
        if (clause.exert) {
            option.exert = [
                ...((option.exert as unknown[]) || []),
                ...(clause.exert as unknown[]),
            ];
        }
        if (clause.spot) {
            option.spot = [
                ...((option.spot as unknown[]) || []),
                ...(clause.spot as unknown[]),
            ];
        }
        if (clause.discardFromPlay) {
            option.discardFromPlay = [
                ...((option.discardFromPlay as unknown[]) || []),
                ...(clause.discardFromPlay as unknown[]),
            ];
        }
        if (typeof clause.discardFromHand === 'number') {
            option.discardFromHand =
                (typeof option.discardFromHand === 'number'
                    ? option.discardFromHand
                    : 0) + clause.discardFromHand;
        }
        if (typeof clause.addTwilight === 'number') {
            option.addTwilight =
                (typeof option.addTwilight === 'number'
                    ? option.addTwilight
                    : 0) + clause.addTwilight;
        }
        if (typeof clause.removeTwilight === 'number') {
            option.removeTwilight =
                (typeof option.removeTwilight === 'number'
                    ? option.removeTwilight
                    : 0) + clause.removeTwilight;
        }
        if (typeof clause.spotTwilight === 'number') {
            option.spotTwilight =
                (typeof option.spotTwilight === 'number'
                    ? option.spotTwilight
                    : 0) + clause.spotTwilight;
        }
        if (clause.removeCultureTokens) {
            // Une seule clause « remove tokens » par alternative de coût.
            if (!option.removeCultureTokens) {
                option.removeCultureTokens = clause.removeCultureTokens;
            }
        }
        if (clause.placeCultureTokens) {
            if (!option.placeCultureTokens) {
                option.placeCultureTokens = clause.placeCultureTokens;
            }
        }
    }
    if (Object.keys(option).length === 0) return null;
    return option;
}

/** Une alternative de coût (clauses liées par `and`). `or` = plusieurs abilities. */
function parsePreventCostOption(
    raw: string,
    cardTitle?: string,
    fullText?: string
): Record<string, unknown> | null {
    const segments = raw
        .split(/\s+and\s+/i)
        .map((segment) => segment.trim())
        .filter(Boolean);
    if (segments.length === 0) return null;
    const clauses = segments.map((segment) =>
        parsePreventCostClause(segment, cardTitle, fullText)
    );
    if (clauses.some((clause) => !clause)) return null;
    return mergePreventCostClauses(clauses as Record<string, unknown>[]);
}

function preventAbilitySource(
    cost: Record<string, unknown>
): 'SELF' | 'ATTACHMENT' {
    const exert = cost.exert as { target?: unknown }[] | undefined;
    const spot = cost.spot as { target?: unknown }[] | undefined;
    if (exert?.[0]?.target === 'BEARER' || spot?.[0]?.target === 'BEARER') {
        return 'ATTACHMENT';
    }
    return 'SELF';
}

function parseBurdenWord(raw: string): number | null {
    const token = raw.trim().toLowerCase();
    if (token === 'a' || token === 'an' || token === 'one') return 1;
    if (token === 'two') return 2;
    if (token === 'three') return 3;
    const n = parseInt(token, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * « a condition » / « 2 conditions from play » → count + DNF.
 * Refuse every/all (DISCARD_ALL) et les « and/or » complexes.
 */
function parseCountedDiscardTarget(
    raw: string,
    cardTitle?: string
): {
    count: number;
    target: string[][];
    excludeRingBearer?: boolean;
} | null {
    if (isDiscardEveryAll(raw)) return null;
    const cleaned = raw
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.\s]+$/, '')
        .replace(/\s+from play$/i, '')
        .trim();
    const plain = cleaned.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (!plain) return null;

    // « a companion (except the Ring-bearer) » (Acharné Face au Désespoir…)
    const exceptRb = plain.match(
        /^(a|an|one)\s+companion\s*\(\s*except the Ring[\u2013\u2014\-]?bearer\s*\)$/i
    );
    if (exceptRb) {
        return {
            count: 1,
            target: [['COMPANION']],
            excludeRingBearer: true,
        };
    }

    const numbered = plain.match(/^(a|an|one|two|three|\d+)\s+(.+)$/i);
    if (!numbered) {
        const legacy = parseNounTarget(raw, [['']], cardTitle);
        if (Array.isArray(legacy)) return { count: 1, target: legacy };
        return null;
    }
    const count = parseBurdenWord(numbered[1]);
    if (!count) return null;
    // « a Shadow possession or Shadow artifact » (DNF) avant le refus du « or ».
    const dnf = parseArticleOrFilters(plain);
    if (dnf) return { count, target: dnf };
    const noun = numbered[2].trim();
    if (
        /\b(and|or|each|every|all|may|from|twice|times|up to|except|stacked|borne)\b/i.test(
            noun
        )
    ) {
        return null;
    }
    const filters = parseClassFilters(noun);
    if (filters.length === 0) return null;
    return { count, target: [filters] };
}

function stripAbilityMarkup(text: string): string {
    return text
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/\s+\./g, '.')
        .trim();
}

/** Passif `While wearing` : fardeaux à la place (+ force optionnelle). */
function parseWhileWearingEffects(
    rest: string
): {
    count: number;
    onlyInSkirmish: boolean;
    strengthBonus?: number;
} | null {
    const cleaned = stripAbilityMarkup(rest)
        .replace(/\u2013|\u2014/g, '-')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return null;

    const patterns: RegExp[] = [
        /^While wearing The One Ring,\s*the Ring-bearer is strength ([+-]\d+),\s*and each time (?:he or she|he|she) is about to take a wound(?: (during a skirmish|in a skirmish))?,\s*add (a|one|two|\d+) burdens? instead\.?$/i,
        /^While wearing The One Ring,\s*each time the Ring-bearer is about to take a wound(?: (during a skirmish|in a skirmish))?,\s*add (a|one|two|\d+) burdens? instead\.?$/i,
        /^While the Ring-bearer is wearing The One Ring,\s*each time (?:he or she|he|she) is about to take a wound(?: (in a skirmish|during a skirmish))?,\s*add (a|one|two|\d+) burdens? instead\.?$/i,
        /^While wearing The One Ring,\s*each time bearer is about to take a wound(?: (during a skirmish|in a skirmish))?,\s*add (a|one|two|\d+) burdens? instead\.?$/i,
        // hunter / etc. : on prend au moins le remplacement fardeaux
        /^While wearing The One Ring,[\s\S]*?each time (?:he or she|he|she|the Ring-bearer|bearer) is about to take a wound(?: (during a skirmish|in a skirmish))?,\s*add (a|one|two|\d+) burdens? instead\.?$/i,
    ];

    for (const pattern of patterns) {
        const match = cleaned.match(pattern);
        if (!match) continue;

        let strengthBonus: number | undefined;
        let skirmishGroup: string | undefined;
        let burdenGroup: string | undefined;

        if (match.length >= 4 && /^[+-]\d+$/.test(match[1] || '')) {
            strengthBonus = parseInt(match[1], 10);
            skirmishGroup = match[2];
            burdenGroup = match[3];
        } else {
            skirmishGroup = match[1];
            burdenGroup = match[2];
        }

        const count = parseBurdenWord(burdenGroup || '');
        if (!count) return null;
        return {
            count,
            onlyInSkirmish: Boolean(skirmishGroup),
            ...(strengthBonus !== undefined && Number.isFinite(strengthBonus)
                ? { strengthBonus }
                : {}),
        };
    }
    return null;
}

/** Cherche un passif While wearing n’importe où sur la carte. */
function findWhileWearingOnCard(
    fullText: string
): ReturnType<typeof parseWhileWearingEffects> {
    const plain = stripAbilityMarkup(fullText)
        .replace(/\u2013|\u2014/g, '-')
        .replace(/\s+/g, ' ');
    let start = plain.search(/While wearing The One Ring/i);
    if (start < 0) {
        start = plain.search(/While the Ring-bearer is wearing The One Ring/i);
        if (start < 0) return null;
    }
    let slice = plain.slice(start).trim();
    // Ne pas avaler la capacité de phase qui suit (Skirmish: …)
    const phaseCut = slice.search(
        /\b(?:Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup|Response)\s*:/i
    );
    if (phaseCut > 0) {
        slice = slice.slice(0, phaseCut).trim();
    }
    return parseWhileWearingEffects(slice);
}

/**
 * Each time you play Name, spot a minion. That minion is fierce until regroup.
 * (Throne of Isengard…)
 */
function parseEachTimeYouPlaySpotMinionFierceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time you play ([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?),\s*spot (?:a|an) minion\.\s*That minion is\s*(?:\*\*|<keyword>)?fierce(?:\*\*|<\/keyword>)?\s*until the start of the regroup phase\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim().replace(/[’']/g, "'");
        if (!name || !isProperNameToken(name.split(/\s+/)[0] || '')) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:you-play-spot-fierce`,
            phases: [],
            trigger: { type: 'YOU_PLAY', played: [[name]] },
            cost: [
                {
                    spot: [
                        {
                            count: 1,
                            target: [['MINION']],
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_KEYWORD',
                    keyword: 'FIERCE',
                    target: [['MINION']],
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time you play a [classe], add twilight N.
 * Requis, pas de « you may », pas de complément (during, on, here…).
 */
function parseEachTimeYouPlayAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time you play (?:a|an) ([\s\S]+?), add <symbol>twilight(\d+)<\/symbol>\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const subject = match[1]
            .trim()
            .replace(/\bhand\s+weapons?\b/gi, 'HAND-WEAPON')
            .replace(/\branged\s+weapons?\b/gi, 'RANGED-WEAPON')
            .replace(/\bweapons?\b/gi, 'WEAPON');
        if (
            /\b(you may|and|or|during|here|whose|except|another|from|to)\b/i.test(
                subject
            )
        ) {
            continue;
        }
        const filters = parseClassFilters(subject);
        if (filters.length === 0) continue;
        const twilight = parseInt(match[2], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-play`,
            phases: [],
            trigger: { type: 'YOU_PLAY', played: [filters] },
            cost: [],
            effects: [{ type: 'ADD_TWILIGHT', count: twilight }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time this minion wins a skirmish / the fellowship moves,
 * you may spot another X to take control of a site.
 */
/**
 * Aragorn 4P364 : Each time the fellowship moves, you may wound a minion
 * for each unbound Hobbit you spot.
 */
function parseEachTimeMovesWoundPerSpotAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const re =
        /Each time the fellowship moves,\s*you may wound (?:a|an) ([\s\S]+?) for each ([\s\S]+?) you spot\.?/gi;
    const found: Record<string, unknown>[] = [];
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/\b(and|or|may|from|except)\b/i.test(match[1])) continue;
        if (/\b(and|or|may|from|except)\b/i.test(match[2])) continue;
        const woundFilters = parseClassFilters(match[1]);
        const spotFilters = parseClassFilters(match[2]);
        if (woundFilters.length === 0 || spotFilters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:move-wound-per-spot`,
            phases: ['RESPONSE'],
            trigger: { type: 'FELLOWSHIP_MOVES' },
            optional: true,
            cost: [
                {
                    spot: [
                        {
                            count: 1,
                            target: [spotFilters],
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    countFromSpot: true,
                    target: [woundFilters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Frodo 11S164 : At the start of the regroup phase, you may exert Name
 * to make him gain muster until the end of the regroup phase.
 */
function parseStartOfRegroupExertGainMusterAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const re =
        /At the start of the regroup phase,\s*you may exert ([\s\S]+?) to make (?:him|her|it) gain\s*(?:\*\*|<(?:keyword)>)muster(?:\*\*|<\/(?:keyword)>)\s*until the end of the regroup phase\.?/gi;
    const found: Record<string, unknown>[] = [];
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const subject = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!subject) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:regroup-muster`,
            phases: ['START_OF_REGROUP'],
            optional: true,
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: subject.target,
                            ...(subject.mode ? { mode: subject.mode } : {}),
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_KEYWORD',
                    keyword: 'MUSTER',
                    target:
                        subject.target === 'SELF' ? 'SELF' : subject.target,
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Worthy of Mordor… : At the start of the regroup phase, you may remove
 * twilightN to make an [culture] minion gain muster until the end of the
 * regroup phase.
 */
function parseStartOfRegroupRemoveTwilightGainMusterAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of the regroup phase,\s*you may remove\s+(?:<symbol>)?twilight(\d+)(?:<\/symbol>)?\s+to make (?:a|an)\s+((?:<symbol>[^<]+<\/symbol>\s*)?[\w’'\-]+(?:\s+[\w’'\-]+)?)\s+gain\s*(?:\*\*|<(?:keyword)>)muster(?:\*\*|<\/(?:keyword)>)\s*until the end of the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const twilight = parseInt(match[1] || '', 10);
        const filters = parseClassFilters(match[2].trim());
        if (!Number.isFinite(twilight) || twilight < 1 || filters.length === 0) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:regroup-remove-twilight-muster`,
            phases: ['START_OF_REGROUP'],
            optional: true,
            cost: [{ removeTwilight: twilight }],
            effects: [
                {
                    type: 'ADD_TEMP_KEYWORD',
                    keyword: 'MUSTER',
                    target: [filters],
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Crouched Down : Stealth. Cancel a skirmish involving a Hobbit and a minion
 * whose strength is lower than that Hobbit's resistance.
 */
function parseStandaloneCancelSkirmishWeakerMinionAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const plain = text
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const body = plain
        .replace(
            /^(?:\*\*|<(?:keyword)>)?Stealth\.?(?:\*\*|<\/(?:keyword)>)?\s*/i,
            ''
        )
        .trim();
    const match = body.match(
        /^Cancel a skirmish involving (?:a|an) ([\s\S]+?) and (?:a|an) minion whose strength is lower than that \1[''’]?s resistance\.?$/i
    );
    if (!match) return [];
    const filters = parseClassFilters(match[1]);
    if (filters.length === 0) return [];
    return [
        {
            id: `${cardId || 'ability'}:0:cancel-weaker-minion`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'CANCEL_SKIRMISH',
                    involving: [filters],
                    requiresMinionStrengthLessThanCompanionResistance: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(body),
        },
    ];
}

function parseEachTimeTakeControlSiteAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const winRe =
        /Each time ([\s\S]+?) wins a skirmish, you may spot ([\s\S]+?) to take control of a site\./gi;
    let match: RegExpExecArray | null;
    while ((match = winRe.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const spot = parseExertSubject(match[2].trim(), cardTitle, text);
        if (!spot || spot.target === 'SELF' || spot.target === 'BEARER') {
            continue;
        }
        if (!Array.isArray(spot.target)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-win-control`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            optional: true,
            cost: [
                {
                    spot: [
                        {
                            count: spot.count,
                            target: spot.target,
                            ...(spot.excludeSource
                                ? { excludeSource: true }
                                : {}),
                        },
                    ],
                },
            ],
            effects: [{ type: 'TAKE_CONTROL_SITE' }],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const moveRe =
        /Each time the fellowship moves, you may spot ([\s\S]+?) to take control of a site\./gi;
    while ((match = moveRe.exec(text)) !== null) {
        const spot = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!spot || spot.target === 'SELF' || spot.target === 'BEARER') {
            continue;
        }
        if (!Array.isArray(spot.target)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-move-control`,
            phases: ['RESPONSE'],
            trigger: { type: 'FELLOWSHIP_MOVES' },
            optional: true,
            cost: [
                {
                    spot: [
                        {
                            count: spot.count,
                            target: spot.target,
                            ...(spot.excludeSource
                                ? { excludeSource: true }
                                : {}),
                        },
                    ],
                },
            ],
            effects: [{ type: 'TAKE_CONTROL_SITE' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * While the Ring-bearer has resistance N or more, Name’s twilight cost is –M.
 * (Halbarad…) — passif SELF lu aussi depuis la main.
 */
function parseWhileRingBearerResistanceTwilightCostAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    // Apostrophe possessive hors du nom (sinon « Halbarad’ » avale le ’s).
    // \u2019 = ’ ; tirets –/-/− en escapes Unicode.
    const re =
        /While the Ring-bearer has resistance (\d+) or more,\s*([\p{L}\-]+(?:\s+[\p{L}\-]+)?)\s*[\u2019']s twilight cost is\s*[\u2013\-\u2212](\d+)\.?/giu
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const minRes = parseInt(match[1], 10);
        const amount = parseInt(match[3], 10);
        const who = match[2].trim();
        if (
            !Number.isFinite(minRes) ||
            minRes <= 0 ||
            !Number.isFinite(amount) ||
            amount <= 0
        ) {
            continue;
        }
        if (
            cardTitle &&
            who.toLowerCase() !== cardTitle.toLowerCase() &&
            who.toLowerCase() !==
                cardTitle.replace(/^The\s+/i, '').toLowerCase()
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-rb-res-twilight`,
            phases: [],
            trigger: {
                type: 'WHILE',
                ringBearerMinResistance: minRes,
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value: -amount,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While the Ring-bearer is exhausted or you can spot N burdens,
 * the move limit for this turn is -X (to a minimum of Y). (Traitor's Voice…)
 */
function parseWhileRingBearerExhaustedOrBurdensMoveLimitAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While the Ring-bearer is exhausted or you can spot (\d+) burdens?,\s*the move limit for this turn is -(\d+)\s*\(\s*to a minimum of (\d+)\s*\)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const burdens = parseInt(match[1], 10);
        const reduce = parseInt(match[2], 10);
        const min = parseInt(match[3], 10);
        if (
            !Number.isFinite(burdens) ||
            burdens <= 0 ||
            !Number.isFinite(reduce) ||
            reduce <= 0 ||
            !Number.isFinite(min) ||
            min < 1
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-rb-exhaust-burdens-move`,
            phases: [],
            trigger: {
                type: 'WHILE',
                ringBearerExhaustedOrSpotBurdens: burdens,
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_MOVE_LIMIT',
                    value: -reduce,
                    min,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time the fellowship moves, add twilightN. (Aragorn Strider… — forcé)
 */
function parseEachTimeMovesAddTwilightAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time the fellowship moves,\s*add\s*<symbol>twilight(\d+)<\/symbol>\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const twilight = parseInt(match[1], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:move-add-twilight`,
            phases: ['RESPONSE'],
            trigger: { type: 'FELLOWSHIP_MOVES' },
            cost: [],
            effects: [{ type: 'ADD_TWILIGHT', count: twilight }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time the fellowship moves, you may add twilightN and remove a [culture] token
 * to reinforce a [culture] token. (Merchant of Westfold…)
 */
function parseEachTimeMovesRemoveTokenReinforceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time the fellowship moves,\s*you may add\s*<symbol>twilight(\d+)<\/symbol>\s+and remove (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\s+to reinforce (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const twilight = parseInt(match[1], 10);
        const removeCount = parseCultureTokenCount(match[2]);
        const removeCulture = parseCultureTokenSpec(match[3]);
        const reinforceCount = parseCultureTokenCount(match[4]);
        const reinforceCulture = parseCultureTokenSpec(match[5]);
        if (
            !Number.isFinite(twilight) ||
            twilight <= 0 ||
            !removeCount ||
            !removeCulture ||
            !reinforceCount ||
            !reinforceCulture
        ) {
            continue;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:move-remove-reinforce`,
            phases: ['RESPONSE'],
            trigger: { type: 'FELLOWSHIP_MOVES' },
            optional: true,
            cost: [
                {
                    addTwilight: twilight,
                    removeCultureTokens: {
                        culture: removeCulture,
                        count: removeCount,
                    },
                },
            ],
            effects: [
                {
                    type: 'REINFORCE_CULTURE_TOKEN',
                    culture: reinforceCulture,
                    count: reinforceCount,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [winner] wins a skirmish, (you may) place a [culture] token on this card / here.
 * (Stout and Strong, My Axe Is Notched, Final Count… — ~17 cartes.)
 * Même fenêtre RESPONSE que les autres « Each time … wins ».
 */
function parseEachTimeWinsPlaceCultureTokenAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*(you may )?place (a|an|one|\d+) ((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture)) tokens? (?:on this card|here)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const count = parseCultureTokenCount(match[3]);
        const culture = parseCultureTokenSpec(match[4]);
        if (!count || !culture) continue;
        const optional = Boolean(match[2]);

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-win-token`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [
                {
                    type: 'PLACE_CULTURE_TOKEN',
                    culture,
                    count,
                    target: 'SELF',
                },
            ],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [winner] wins a skirmish, (you may) reinforce a [culture|Free Peoples] token.
 * (Gandalf Returned…)
 */
function parseEachTimeWinsReinforceAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*(you may )?reinforce (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const count = parseCultureTokenCount(match[3]);
        const culture = parseCultureTokenSpec(match[4]);
        if (!count || !culture) continue;
        const optional = Boolean(match[2]);

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-win-reinforce`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [
                {
                    type: 'REINFORCE_CULTURE_TOKEN',
                    culture,
                    count,
                },
            ],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [winner] wins a skirmish, discard each minion he/she/it is skirmishing.
 * (Boromir Bearer of Council…)
 */
/**
 * Each time [winner] wins a skirmish, (you may) add a threat.
 * (Gollum Threatening Guide…)
 */
function parseEachTimeWinsAddThreatAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*(you may )?add (a|an|one|\d+) threats?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const count = parseCultureTokenCount(match[3]);
        if (!count) continue;
        const optional = Boolean(match[2]);

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-win-add-threat`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [{ type: 'ADD_THREATS', count }],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot N threats, each time this minion wins a skirmish,
 * the companion he was skirmishing is killed. (Mûmak Commander…)
 */
function parseWhileSpotThreatsWinsKillSkirmishingAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot (\d+) threats?,\s*each time ([\s\S]+?) wins a skirmish,\s*the companion (?:he|she|it) was skirmishing is killed\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const threats = parseInt(match[1], 10);
        if (!Number.isFinite(threats) || threats <= 0) continue;
        const winnerParsed = parseWinsSkirmishWinner(
            match[2].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:spot-threats-win-kill`,
            phases: ['RESPONSE'],
            // Obligatoire : auto-appliqué (pas de toaster Activer / Passer).
            optional: false,
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                spotThreats: threats,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [],
            effects: [{ type: 'KILL', target: 'SKIRMISHING' }],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * At the start of each skirmish involving this minion, you may remove
 * twilightN to wound a companion or ally he is skirmishing.
 * (Desert Warrior…)
 */
function parseStartOfSkirmishRemoveTwilightWoundSkirmishingAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of each skirmish involving this minion,\s*you may remove\s*<symbol>twilight(\d+)<\/symbol>\s+to wound (?:a|an) companion or ally (?:he|she|it) is skirmishing\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const twilight = parseInt(match[1], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-skirmish-twilight-wound`,
            phases: [],
            optional: true,
            trigger: {
                type: 'START_OF_SKIRMISH',
                involving: 'SELF',
            },
            cost: [{ removeTwilight: twilight }],
            // Pas de désignation : 1 compagnon (ou allié) face au séide.
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    target: 'SKIRMISHING',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Threats cannot be removed by Free Peoples cards. (Rallying Call…)
 */
function parseForbidRemoveThreatsByFpCardsAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Threats cannot be removed by Free Peoples cards\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:forbid-remove-threats-fp`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'FORBID_REMOVE_THREATS',
                    by: 'FREE_PEOPLE_CARDS',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: Remove twilightN and play a Southron|CLASS to add a threat.
 * (Rallying Call…)
 */
function parseRemoveTwilightPlayAddThreatAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const re = new RegExp(
        `${phaseTok}\\s*Remove\\s+<symbol>twilight(\\d+)<\\/symbol>\\s+and play\\s+(?:a|an)\\s+(.+?)\\s+to add (a|an|one|\\d+) threats?\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        const twilight = parseInt(match[2] || '', 10);
        if (!phase || !Number.isFinite(twilight) || twilight <= 0) continue;
        const filters = parseClassFilters(match[3].trim());
        if (filters.length === 0) continue;
        if (/\b(and|or|each|may)\b/i.test(stripAbilityMarkup(match[3]))) {
            continue;
        }
        const threatCount = parseCultureTokenCount(match[4]);
        if (!threatCount) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:twilight-play-add-threat`,
            phases: [phase],
            cost: [{ removeTwilight: twilight }],
            effects: [
                { type: 'PLAY_FROM_HAND', target: [filters] },
                { type: 'ADD_THREATS', count: threatCount },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * At the start of your|the maneuver phase, you may spot N rangers or exert
 * a [culture] Man to transfer this condition to a minion. Wound that minion.
 * (Soldier's Cache…) — deux bulles (spot OU exert).
 */
function parseStartOfManeuverSpotOrExertTransferWoundAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of (?:your|the) maneuver phase,\s*you may spot (\d+) rangers? or exert ((?:a|an)\s+[\s\S]+?) to transfer this(?:\s+condition)? to a minion\.\s*Wound that minion\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const spotCount = parseInt(match[1], 10);
        if (!Number.isFinite(spotCount) || spotCount <= 0) continue;
        const exertSubject = parseExertSubject(
            match[2].trim(),
            cardTitle,
            text
        );
        if (!exertSubject) continue;
        // WOUND sur le séide désigné (même chosenId que le transfert) —
        // pas BEARER : en soutien il n’y a pas encore de porteur.
        const transferAndWound = [
            {
                type: 'TRANSFER_SELF',
                from: ['SUPPORT'],
                attachTo: 'TARGET',
                attachTarget: [['MINION']],
            },
            { type: 'WOUND', count: 1, target: [['MINION']] },
        ];
        const clause = stripAbilityMarkup(match[0]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-man-spot-transfer`,
            phases: ['START_OF_MANEUVER'],
            optional: true,
            cost: [
                {
                    spot: [
                        {
                            count: spotCount,
                            target: [['RANGER']],
                        },
                    ],
                },
            ],
            effects: transferAndWound,
            source: 'SELF',
            text: clause,
        });
        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-man-exert-transfer`,
            phases: ['START_OF_MANEUVER'],
            optional: true,
            cost: [
                {
                    exert: [exertSelectorFromSubject(exertSubject)],
                },
            ],
            effects: transferAndWound,
            source: 'SELF',
            text: clause,
        });
    }
    return found;
}

/**
 * While no opponent controls a site, wound a minion at the start of each
 * regroup phase. (Gondor Still Stands…)
 */
function parseWhileNoOppControlStartRegroupWoundAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While no opponent controls a site,\s*wound (?:a|an) minion at the start of each regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:no-opp-regroup-wound`,
            phases: ['START_OF_REGROUP'],
            requiresNoOpponentControlsSite: true,
            // Une fois par début de regroupement (texte « at the start of each »).
            limitPerPhase: 1,
            cost: [],
            effects: [
                { type: 'WOUND', count: 1, target: [['MINION']] },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [winner] wins a skirmish, you may add twilightN.
 * (Mûmak…)
 */
function parseEachTimeWinsAddTwilightAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*(you may )?add\s*<symbol>twilight(\d+)<\/symbol>\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const twilight = parseInt(match[3], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        const optional = Boolean(match[2]);

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-win-add-twilight`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [{ type: 'ADD_TWILIGHT', count: twilight }],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [winner] overwhelms a character, you may add twilightN.
 * (War Mûmak…)
 */
function parseEachTimeOverwhelmsAddTwilightAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) overwhelms a character,\s*(you may )?add\s*<symbol>twilight(\d+)<\/symbol>\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const twilight = parseInt(match[3], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        const optional = Boolean(match[2]);

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-overwhelm-add-twilight`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                byOverwhelm: true,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [{ type: 'ADD_TWILIGHT', count: twilight }],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

function parseEachTimeWinsDiscardSkirmishingAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*discard each minion (?:he|she|it|they) (?:is|are) skirmishing\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-win-discard-skirmishing`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [],
            effects: [
                {
                    type: 'DISCARD_ALL',
                    target: 'SKIRMISHING',
                },
            ],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While bearer is NAME, each time he wins a skirmish the Free Peoples player
 * must discard a Free Peoples possession or Free Peoples condition.
 * (Sword of Dol Guldur…)
 */
/**
 * A Shadow Rises : Maneuver Remove twilight → become fierce culture minion
 * until start of regroup ; + At the start of the regroup phase, remove all tokens.
 */
function parseBecomeMinionConditionAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const maneuverRe =
        /(?:\*\*|<(?:keyword)>)?Maneuver:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Remove\s*<symbol>twilight(\d+)<\/symbol>\s+to make this condition a\s+(?:fierce\s+)?(?:<symbol>)?(\w+)(?:<\/symbol>)?\s+minion until the start of the regroup phase that has (\d+) strength and (\d+) vitality(?:,?\s+and cannot bear other cards)?\.?\s*This card is still a condition\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = maneuverRe.exec(text)) !== null) {
        const twilight = parseInt(match[1], 10);
        const cultureRaw = match[2].trim().toUpperCase();
        const strength = parseInt(match[3], 10);
        const vitality = parseInt(match[4], 10);
        if (
            !Number.isFinite(twilight) ||
            twilight < 1 ||
            !Number.isFinite(strength) ||
            !Number.isFinite(vitality)
        ) {
            continue;
        }
        const culture = cultureRaw === 'WRAITH' ? 'WRAITH' : cultureRaw;
        const cannotBear = /cannot bear other cards/i.test(match[0]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:become-minion`,
            phases: ['MANEUVER'],
            optional: true,
            cost: [{ removeTwilight: twilight }],
            effects: [
                {
                    type: 'BECOME_MINION',
                    strength,
                    vitality,
                    keywords: /fierce/i.test(match[0]) ? ['FIERCE'] : [],
                    culture,
                    cannotBearCards: cannotBear,
                    expiresAtPhase: 'REGROUP',
                    stillCondition: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Pallando Deceived : début de manœuvre, affaiblir un Magicien → séide Wizard.
    const startManeuverRe =
        /At the start of the maneuver phase,\s*you may exert ((?:a |an )?[\s\S]+?) to make this condition a\s+(?:<keyword>)?fierce(?:<\/keyword>)?\s+(\w+)\s+minion until the start of the regroup phase that has (\d+) strength and (\d+) vitality,\s*and cannot take wounds or bear other cards\.\s*This card is still a condition\.?/gi;
    while ((match = startManeuverRe.exec(text)) !== null) {
        const subject = parseExertSubject(match[1].trim(), undefined, text);
        if (!subject) continue;
        const raceRaw = match[2].trim().toUpperCase();
        const strength = parseInt(match[3], 10);
        const vitality = parseInt(match[4], 10);
        if (
            !Number.isFinite(strength) ||
            !Number.isFinite(vitality) ||
            strength < 1 ||
            vitality < 1
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:become-minion-start`,
            phases: ['START_OF_MANEUVER'],
            optional: true,
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: subject.target,
                            ...(subject.mode ? { mode: subject.mode } : {}),
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'BECOME_MINION',
                    strength,
                    vitality,
                    keywords: ['FIERCE'],
                    race: raceRaw,
                    cannotBearCards: true,
                    cannotTakeWounds: true,
                    expiresAtPhase: 'REGROUP',
                    stillCondition: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Jetons : retirés au début du regroupement dans clearExpiredTempKeywords
    // (cartes avec BECOME_MINION — pas de bulle START_OF_REGROUP).
    return found;
}

function parseWhileBearerWinsFpDiscardAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While bearer is ([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?),\s*each time (?:he|she|it|bearer) wins a skirmish[,]?\s*the Free Peoples player must discard ((?:a|an)\s+[^.]+)\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const title = match[1].trim();
        if (!title || !isProperNameToken(title.split(/\s+/)[0] || '')) {
            continue;
        }
        const discardParsed = parseCountedDiscardTarget(match[2].trim());
        if (!discardParsed) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearer-win-fp-discard`,
            phases: ['RESPONSE'],
            requiresBearerTitles: [title],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: 'BEARER',
            },
            cost: [],
            effects: [
                {
                    type: 'DISCARD',
                    count: discardParsed.count,
                    target: discardParsed.target,
                    chooser: 'FREE_PEOPLE',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time X wins a skirmish, the Free Peoples player must discard
 * the top N card(s) of his or her draw deck.
 * (Lurtz’s Sword, Uruk Rager, Uruk-hai Sword…)
 * Pas « make an opponent discard » (Nobody Tosses a Dwarf — optionnel).
 */
function parseEachTimeWinsFpDiscardTopDeckAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*the Free Peoples player must discard the top (?:(\d+)\s+cards?|card) of (?:his or her|their) draw deck\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const count = match[2] ? parseInt(match[2], 10) : 1;
        if (!Number.isFinite(count) || count <= 0) continue;

        // « Bearer must be Lurtz » + « Each time Lurtz wins » → BEARER
        const bearerName = parseBearerMustBeName(text);
        let winner = winnerParsed.winner;
        if (
            bearerName &&
            Array.isArray(winner) &&
            winner.length === 1 &&
            winner[0]?.length === 1 &&
            String(winner[0][0]).toLowerCase() === bearerName.toLowerCase()
        ) {
            winner = 'BEARER';
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-win-fp-mill`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [],
            effects: [
                {
                    type: 'DISCARD_TOP_OF_DECK',
                    count,
                    whose: 'FREE_PEOPLES',
                },
            ],
            source: winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time a companion takes a wound during a skirmish that involved [filtre],
 * exert a companion. (Promise Keeping…)
 */
function parseEachTimeTakesWoundExertAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time (a companion) takes a wound during a skirmish that involved ([\s\S]+?),\s*exert (a companion)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const wounded = parseNounTarget(match[1].trim(), [['']]);
        const involving = parseNounTarget(match[2].trim(), [['']]);
        const exertTarget = parseNounTarget(match[3].trim(), [['']]);
        if (
            !Array.isArray(wounded) ||
            !Array.isArray(involving) ||
            !Array.isArray(exertTarget)
        ) {
            continue;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:takes-wound-exert`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'TAKES_WOUND',
                target: wounded,
                inSkirmish: true,
                involving,
            },
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: exertTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * At the start of each skirmish involving [Gandalf|bearer|him],
 * each minion skirmishing him/Gandalf must exert. (Shadowfax…)
 */
function parseStartOfSkirmishExertOpponentsAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of each skirmish involving (Gandalf|bearer|him),\s*each minion skirmishing (?:him|Gandalf|bearer) must exert\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const who = match[1].trim().toLowerCase();
        let involving: 'SELF' | 'BEARER' | string[][];
        if (who === 'bearer' || who === 'him') {
            // Montage : « him » = porteur ; si carte = compagnon nommé, SELF.
            involving =
                cardTitle && /^Gandalf$/i.test(cardTitle)
                    ? 'SELF'
                    : 'BEARER';
        } else {
            involving = [['Gandalf']];
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-skirmish-exert`,
            phases: [],
            trigger: {
                type: 'START_OF_SKIRMISH',
                involving,
            },
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: 'SKIRMISHING',
                    all: true,
                },
            ],
            source:
                involving === 'BEARER' ||
                (Array.isArray(involving) &&
                    !(cardTitle && /^Gandalf$/i.test(cardTitle)))
                    ? 'ATTACHMENT'
                    : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Bilbo : At the start of each skirmish involving Name, you may exert him
 * to take a [culture] skirmish event into hand from your discard pile.
 */
function parseStartOfSkirmishExertTakeSkirmishEventAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of each skirmish involving ([\p{L}’'\-]+),\s*you may exert (?:him|her|it|\1)\s+to take (?:a|an)\s+(<symbol>[^<]+<\/symbol>)\s+skirmish event\s+(?:into hand from your\s+discard pile|from your\s+discard pile into hand)\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim();
        const title = (cardTitle || '').trim();
        if (
            title &&
            name.toLowerCase() !== title.toLowerCase()
        ) {
            continue;
        }
        const culture = parseCultureTokenSpec(match[2]);
        if (
            !culture ||
            culture === 'FREE_PEOPLES' ||
            culture === 'ANY'
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-skirmish-take-event`,
            phases: [],
            optional: true,
            trigger: {
                type: 'START_OF_SKIRMISH',
                involving: 'SELF',
            },
            cost: [
                {
                    exert: [
                        {
                            count: 1,
                            target: 'SELF',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'TAKE_FROM_DISCARD',
                    target: [[culture, 'EVENT', 'SKIRMISH']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * A Light in His Mind : Each time you lose initiative, you may spot
 * N [culture] companions to remove a burden.
 */
function parseLoseInitiativeSpotRemoveBurdenAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time you lose initiative,\s*you may spot ((?:a|an|one|two|\d+)\s+[\s\S]+?)\s+to remove (a|an|one|\d+) burdens?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const spot = parseExertSubject(match[1].trim());
        if (!spot || !Array.isArray(spot.target)) continue;
        const count = parseBurdenWord(match[2]);
        if (!count || count <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:lose-init-remove-burden`,
            phases: [],
            optional: true,
            trigger: { type: 'LOSE_INITIATIVE' },
            cost: [
                {
                    spot: [
                        {
                            count: spot.count,
                            target: spot.target,
                        },
                    ],
                },
            ],
            effects: [{ type: 'REMOVE_BURDENS', count }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Hardy Garrison : Each time you lose initiative, you may wound a minion.
 */
function parseLoseInitiativeWoundAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time you lose initiative,\s*you may wound ((?:a|an)\s+[^.]+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const sentence = match[0];
        if (/\bspot\b/i.test(sentence)) continue;
        const filters = parseClassFilters(match[1]);
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:lose-init-wound`,
            phases: [],
            optional: true,
            trigger: { type: 'LOSE_INITIATIVE' },
            cost: [],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }
    return found;
}

/**
 * While [Name] is the Ring-bearer, at the start of each skirmish involving him,
 * add N burdens or wound him twice / add M threats.
 * (Boromir Bearer of Council, Gimli Bearer of Grudges, Faramir Bearer of Quality…)
 */
function parseRingBearerStartOfSkirmishChoiceAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const woundRe =
        /While ([\w’'\-]+) is the Ring-bearer, at the start of each skirmish involving him, add (a|an|one|\d+) burdens? or wound (?:him|her) (twice|(?:\d+) times?)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = woundRe.exec(text)) !== null) {
        const name = match[1].trim();
        if (
            cardTitle &&
            name.toLowerCase() !== cardTitle.toLowerCase()
        ) {
            continue;
        }
        const burdens = parseCultureTokenCount(match[2]);
        const woundRaw = match[3].trim().toLowerCase();
        const wounds =
            woundRaw === 'twice'
                ? 2
                : parseInt(woundRaw.replace(/\s*times?$/, ''), 10);
        if (!burdens || !Number.isFinite(wounds) || wounds <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:rb-start-choice-wound`,
            phases: [],
            trigger: {
                type: 'START_OF_SKIRMISH',
                involving: 'SELF',
                whileRingBearer: true,
            },
            cost: [],
            effects: [
                {
                    type: 'CHOOSE_ONE',
                    options: [
                        {
                            label: `Ajouter ${burdens} fardeau${burdens > 1 ? 'x' : ''}`,
                            effects: [
                                { type: 'ADD_BURDENS', count: burdens },
                            ],
                        },
                        {
                            label:
                                wounds === 2
                                    ? 'Blesser deux fois'
                                    : `Blesser ${wounds} fois`,
                            effects: [
                                {
                                    type: 'WOUND',
                                    count: wounds,
                                    target: 'SELF',
                                },
                            ],
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const exertCompanionsRe =
        /While ([\w’'\-]+) is the Ring-bearer, at the start of each skirmish involving him, add (a|an|one|\d+) burdens? or exert (a|an|one|\d+) companions?\.?/gi;
    while ((match = exertCompanionsRe.exec(text)) !== null) {
        const name = match[1].trim();
        if (
            cardTitle &&
            name.toLowerCase() !== cardTitle.toLowerCase()
        ) {
            continue;
        }
        const burdens = parseCultureTokenCount(match[2]);
        const companions = parseCultureTokenCount(match[3]);
        if (!burdens || !companions) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:rb-start-choice-exert`,
            phases: [],
            trigger: {
                type: 'START_OF_SKIRMISH',
                involving: 'SELF',
                whileRingBearer: true,
            },
            cost: [],
            effects: [
                {
                    type: 'CHOOSE_ONE',
                    options: [
                        {
                            label: `Ajouter ${burdens} fardeau${burdens > 1 ? 'x' : ''}`,
                            effects: [
                                { type: 'ADD_BURDENS', count: burdens },
                            ],
                        },
                        {
                            label: `Affaiblir ${companions} compagnon${companions > 1 ? 's' : ''}`,
                            effects: [
                                {
                                    type: 'EXERT',
                                    count: 1,
                                    multiCount: companions,
                                    target: [['COMPANION']],
                                },
                            ],
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const threatRe =
        /While ([\w’'\-]+) is the Ring-bearer, at the start of each skirmish involving him, add (a|an|one|\d+) burdens? or (a|an|one|\d+) threats?\.?/gi;
    while ((match = threatRe.exec(text)) !== null) {
        const name = match[1].trim();
        if (
            cardTitle &&
            name.toLowerCase() !== cardTitle.toLowerCase()
        ) {
            continue;
        }
        const burdens = parseCultureTokenCount(match[2]);
        const threats = parseCultureTokenCount(match[3]);
        if (!burdens || !threats) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:rb-start-choice-threat`,
            phases: [],
            trigger: {
                type: 'START_OF_SKIRMISH',
                involving: 'SELF',
                whileRingBearer: true,
            },
            cost: [],
            effects: [
                {
                    type: 'CHOOSE_ONE',
                    options: [
                        {
                            label: `Ajouter ${burdens} fardeau${burdens > 1 ? 'x' : ''}`,
                            effects: [
                                { type: 'ADD_BURDENS', count: burdens },
                            ],
                        },
                        {
                            label: `Ajouter ${threats} menace${threats > 1 ? 's' : ''}`,
                            effects: [
                                { type: 'ADD_THREATS', count: threats },
                            ],
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * When you play Gandalf (except in your starting fellowship), you may play a
 * [culture] possession on him from your draw deck or discard pile.
 * (Gandalf Returned…)
 */
function parseWhenPlayedPlayPossessionFromDeckAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When you play ([\w’'\-]+(?:\s+[\w’'\-]+)?) \(except in your starting fellowship\), you may play (?:a|an) (<symbol>[^<]+<\/symbol>)\s+possession on him from your draw deck or discard pile\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim();
        if (
            cardTitle &&
            name.toLowerCase() !== cardTitle.toLowerCase() &&
            !/^this$/i.test(name)
        ) {
            // Autoriser « When you play Gandalf » sur la carte Gandalf.
            if (name.toLowerCase() !== 'gandalf') continue;
        }
        const culture = parseCultureTokenSpec(match[2]);
        if (!culture || culture === 'FREE_PEOPLES' || culture === 'ANY') {
            continue;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-play-possession-deck`,
            phases: [],
            trigger: {
                type: 'WHEN_PLAYED',
                exceptStartingFellowship: true,
            },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    target: [[culture, 'POSSESSION']],
                    attachTo: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Shelob : When you play Shelob, you may play a [gollum] possession from your draw deck.
    // Pas « on her » → aire de soutien / porteur légal, pas attachTo SELF (Web…).
    const shelobRe =
        /When you play ([\w’'\-]+(?:\s+[\w’'\-]+)?),\s*you may play (?:a|an) (<symbol>[^<]+<\/symbol>)\s+possession from your draw deck\.?/gi;
    while ((match = shelobRe.exec(text)) !== null) {
        const name = match[1].trim();
        if (
            cardTitle &&
            name.toLowerCase() !== cardTitle.toLowerCase() &&
            !/^this$/i.test(name)
        ) {
            continue;
        }
        const culture = parseCultureTokenSpec(match[2]);
        if (!culture || culture === 'FREE_PEOPLES' || culture === 'ANY') {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-play-possession-draw`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    target: [[culture, 'POSSESSION']],
                    from: 'DECK',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Mûmak Chieftain : When you play this minion, you may play a mount on him
    // from your discard pile. Its twilight cost is –N.
    const mountOnSelfRe =
        /When you play this minion,\s*you may play (?:a|an)\s+(.+?)\s+on (?:him|her|it)\s+from your discard pile\.(?:\s*Its twilight cost is\s*[–\-−](\d+)\.?)?/gi;
    while ((match = mountOnSelfRe.exec(text)) !== null) {
        const filters = parseClassFilters(match[1].trim());
        if (filters.length === 0) continue;
        if (/\b(and|or|each|may)\b/i.test(stripAbilityMarkup(match[1]))) {
            continue;
        }
        const reduce = match[2] ? parseInt(match[2], 10) : 0;
        if (match[2] && (!Number.isFinite(reduce) || reduce <= 0)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-play-mount-discard`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [filters],
                    attachTo: 'SELF',
                    ...(reduce > 0 ? { twilightReduce: reduce } : {}),
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Spot a [culture] companion to reveal the top N of an opponent’s draw deck…
 * (Hidden Knowledge…)
 */
function parseRevealOpponentTopAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    const match = plain.match(
        /^Spot\s+(?:a|an)\s+(\S+)\s+companion\s+to reveal the top\s+(\d+)\s+cards? of an opponent['’]s draw deck\.\s*For each Shadow card revealed,\s*add\s+(a|an|one|\d+)\s+threats?\.\s*For each Free Peoples card revealed,\s*place\s+(?:a|an)\s+(\S+)\s+token on one of your conditions with\s+(?:a|an)\s+\4\s+token on it\.\s*Shuffle that draw deck\.?$/i
    );
    if (!match) return found;

    const spotCulture = parseCultureTokenSpec(match[1]);
    const placeCulture = parseCultureTokenSpec(match[4]);
    const count = parseInt(match[2], 10);
    const threatEach = parseBurdenWord(match[3]);
    if (
        !spotCulture ||
        spotCulture === 'FREE_PEOPLES' ||
        spotCulture === 'ANY' ||
        !placeCulture ||
        placeCulture === 'FREE_PEOPLES' ||
        placeCulture === 'ANY' ||
        !Number.isFinite(count) ||
        count <= 0 ||
        !threatEach
    ) {
        return found;
    }

    found.push({
        id: `${cardId || 'ability'}:0:reveal-opponent-top`,
        phases: ['FELLOWSHIP'],
        cost: [
            {
                spot: [
                    {
                        count: 1,
                        target: [[spotCulture, 'COMPANION']],
                    },
                ],
            },
        ],
        effects: [
            {
                type: 'REVEAL_OPPONENT_TOP',
                count,
                perShadowCard: { type: 'ADD_THREATS', count: threatEach },
                perFreePeoplesCard: {
                    type: 'PLACE_CULTURE_TOKEN',
                    culture: placeCulture,
                    onConditionWithToken: true,
                },
            },
        ],
        source: 'SELF',
        text: stripAbilityMarkup(match[0]),
    });
    return found;
}

/**
 * Spot X to reveal until a Shadow card, then +N strength per card revealed,
 * then place revealed cards on the bottom in any order (Attunement…).
 */
function parseRevealOwnUntilShadowAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    const match = plain.match(
        /^Spot\s+([\s\S]+?)\s+to reveal cards from the top of your draw deck until you reveal a Shadow card\.\s*Make\s+([\s\S]+?)\s+strength \+(\d+) for each card revealed\.\s*Place the revealed cards in any order on the bottom of your draw deck\.?$/i
    );
    if (!match) return found;
    if (/\b(and|or)\b/i.test(match[1])) return found;
    const spotSubject = parseExertSubject(match[1].trim(), cardTitle, text);
    if (
        !spotSubject ||
        spotSubject.target === 'SELF' ||
        spotSubject.target === 'BEARER'
    ) {
        return found;
    }
    const makeSubject = parseExertSubject(match[2].trim(), cardTitle, text);
    if (
        !makeSubject ||
        makeSubject.target === 'SELF' ||
        makeSubject.target === 'BEARER'
    ) {
        return found;
    }
    const per = parseInt(match[3], 10);
    if (!Number.isFinite(per) || per <= 0) return found;

    found.push({
        id: `${cardId || 'ability'}:0:reveal-own-until-shadow`,
        phases: [],
        cost: [
            {
                spot: [
                    {
                        count: spotSubject.count,
                        target: spotSubject.target,
                    },
                ],
            },
        ],
        effects: [
            {
                type: 'REVEAL_OWN_UNTIL',
                untilKind: 'SHADOW',
                target: makeSubject.target,
                strengthPerCard: per,
                expiresAtPhase: 'SKIRMISH',
                placeBottomAnyOrder: true,
            },
        ],
        source: 'SELF',
        text: stripAbilityMarkup(match[0]),
    });
    return found;
}

/**
 * X is strength +N for each minion stacked on a [culture] possession.
 * (Shelob Eater of Light…)
 */
function parseStrengthPerMinionStackedOnCulturePossessionAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const re =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for each minion stacked on (?:a|an) (<symbol>[^<]+<\/symbol>)\s+possession\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(working)) !== null) {
        const who = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        let target: 'SELF' | 'BEARER' | string[][] | null = null;
        if (/^this (?:minion|companion)$/i.test(who)) target = 'SELF';
        else if (/^bearer$/i.test(who)) target = 'BEARER';
        else if (
            cardTitle &&
            who.toLowerCase() === cardTitle.toLowerCase()
        ) {
            target = 'SELF';
        } else if (
            // Convert peut passer un titre vide — « Shelob is strength… » sur Shelob.
            /^[A-ZÀ-ŸÉ][a-zà-ÿ]/.test(who) &&
            !/\b(and|or|each|minion|companion)\b/i.test(who)
        ) {
            target = 'SELF';
        }
        if (!target) continue;
        const value = parseInt(match[2], 10);
        const culture = parseCultureTokenSpec(match[3]);
        if (
            !Number.isFinite(value) ||
            value <= 0 ||
            !culture ||
            culture === 'FREE_PEOPLES' ||
            culture === 'ANY'
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:str-per-stacked-on-cult-poss`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                    perSpot: {
                        target: [['MINION']],
                        stackedOnHost: [[culture, 'POSSESSION']],
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [loser] loses a skirmish, you may exert [name] to take a [culture]
 * card/minion/… into hand from discard. (Incited…)
 */
function parseEachTimeLosesExertTakeFromDiscardAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) loses a skirmish,\s*you may exert ([\s\S]+?) to take (?:a|an)\s+(<symbol>[^<]+<\/symbol>)\s+(card|minion|possession|condition|event)s?\s+(?:into hand from your discard pile|from your discard pile into hand)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const loserParsed = parseLosesSkirmishLoser(
            match[1].trim(),
            cardTitle
        );
        if (!loserParsed) continue;
        const subject = parseExertSubject(
            match[2].trim(),
            cardTitle,
            text
        );
        if (!subject) continue;
        if (!winsSkirmishCostIsSafe({ exert: [subject] })) continue;
        const culture = parseCultureTokenSpec(match[3]);
        if (
            !culture ||
            culture === 'FREE_PEOPLES' ||
            culture === 'ANY'
        ) {
            continue;
        }
        const typeWord = match[4].toLowerCase();
        const typeToken =
            typeWord === 'card'
                ? null
                : typeWord === 'minion'
                  ? 'MINION'
                  : typeWord === 'possession'
                    ? 'POSSESSION'
                    : typeWord === 'condition'
                      ? 'CONDITION'
                      : typeWord === 'event'
                        ? 'EVENT'
                        : null;
        if (typeWord !== 'card' && !typeToken) continue;
        const target: string[][] = typeToken
            ? [[culture, typeToken]]
            : [[culture]];
        found.push({
            id: `${cardId || 'ability'}:${found.length}:lose-exert-take-discard`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: {
                type: 'LOSES_SKIRMISH',
                loser: loserParsed.loser,
                ...(loserParsed.yours ? { yours: true } : {}),
            },
            cost: [
                {
                    exert: [exertSelectorFromSubject(subject)],
                },
            ],
            effects: [
                {
                    type: 'TAKE_FROM_DISCARD',
                    target,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [loser] loses a skirmish [involving …], (you may) place/add N [culture] token(s) here/on this card.
 * (Dunland Rising, Uruk-hai Armory, Raider Camp…)
 */
function parseEachTimeLosesPlaceCultureTokenAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) loses a skirmish(?: involving ([^,]+?))?,?\s*(you may )?(?:place|add) (a|an|one|\d+) ([\s\S]+?) tokens? (?:on this card|here)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const loserParsed = parseLosesSkirmishLoser(
            match[1].trim(),
            cardTitle
        );
        if (!loserParsed) continue;
        const count = parseCultureTokenCount(match[4]);
        const culture = parseCultureTokenSpec(match[5]);
        if (!count || !culture) continue;
        const optional = Boolean(match[3]);
        let involving: string[][] | 'SELF' | 'BEARER' | undefined;
        if (match[2]) {
            const parsedInvolving = parseNounTarget(
                match[2].trim(),
                'SELF',
                cardTitle
            );
            if (!parsedInvolving || typeof parsedInvolving === 'string') {
                continue;
            }
            involving = parsedInvolving;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-lose-token`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'LOSES_SKIRMISH',
                loser: loserParsed.loser,
                ...(loserParsed.yours ? { yours: true } : {}),
                ...(involving ? { involving } : {}),
            },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [
                {
                    type: 'PLACE_CULTURE_TOKEN',
                    culture,
                    count,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * When / Each time this minion wins a skirmish, you may stack him/it
 * on a site you control. (Dunland Looter, Hillman Rabble…)
 */
function parseWinsSkirmishStackOnSiteAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:When|Each time)\s+([\s\S]+?)\s+wins a skirmish,\s*you may stack (?:him|her|it|this minion|this) on a site you control\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:win-stack-site`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            optional: true,
            cost: [],
            effects: [{ type: 'STACK_ON_CONTROLLED_SITE' }],
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time this minion wins a skirmish, you may play a besieger stacked
 * on a site you control. That besieger is fierce and Damage +1 until regroup.
 * (Olog-hai of Mordor…)
 */
function parseWinsSkirmishPlayFromStackAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:When|Each time)\s+([\s\S]+?)\s+wins a skirmish,\s*you may play\s+(a\s+[\s\S]+?)\s+stacked on a site you control\.(\s*That\s+\w+\s+is\s+fierce\s+and\s+(?:\*\*|<keyword>)?Damage\s*\+\s*1\.?(?:\*\*|<\/keyword>)?\s*until the regroup phase\.?)?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        const filters = parseClassFilters(match[2]);
        if (!winnerParsed || filters.length === 0) continue;

        const grantsFierceDamage = Boolean(match[3]);
        const effects: Record<string, unknown>[] = [
            {
                type: 'PLAY_FROM_STACK',
                target: [filters],
                ...(grantsFierceDamage
                    ? {
                          grantsTempKeywords: [
                              {
                                  keyword: 'FIERCE',
                                  expiresAtPhase: 'REGROUP',
                              },
                              {
                                  keyword: 'DAMAGE +1',
                                  expiresAtPhase: 'REGROUP',
                              },
                          ],
                      }
                    : {}),
            },
        ];

        found.push({
            id: `${cardId || 'ability'}:${found.length}:win-play-stack`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            optional: true,
            cost: [],
            effects,
            source: winnerParsed.winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/** Spot « a CLASS » / « N CLASS » pour While — refuse le reste inconnu.
 *  Conserve les `<symbol>` : culture (Men, Orc…), pas la race homonyme.
 */
function parseWhileSpotSubject(
    raw: string
): { count: number; target: string[][] } | null {
    const cleaned = raw.replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;
    const plain = stripAbilityMarkup(cleaned);
    if (
        /\b(and|or|each|other|whose|bearing|except|from|to|may|token|burden|threat|twilight|wound|roaming|mounted|home|resistance|title)\b/i.test(
            plain
        )
    ) {
        return null;
    }

    const numbered = cleaned.match(/^(\d+)\s+(.+)$/i);
    if (numbered) {
        const count = parseInt(numbered[1], 10);
        if (!Number.isFinite(count) || count <= 0) return null;
        const filters = parseClassFilters(numbered[2]);
        if (filters.length === 0) return null;
        return { count, target: [filters] };
    }

    const article = cleaned.match(/^(a|an)\s+(.+)$/i);
    if (!article) return null;
    const filters = parseClassFilters(article[2]);
    if (filters.length === 0) return null;
    return { count: 1, target: [filters] };
}

function parseWhileStrengthWho(
    raw: string,
    cardTitle?: string
): 'SELF' | 'BEARER' | null {
    const who = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
    if (
        /^(this minion|this companion|him|her|he|she|it)$/i.test(who)
    ) {
        return 'SELF';
    }
    if (/^bearer$/i.test(who)) return 'BEARER';
    const title = (cardTitle || '').trim();
    if (title && who.toLowerCase() === title.toLowerCase()) return 'SELF';
    return null;
}

/** Terrains / lieux de site utilisables dans « at a … site ». */
const SITE_LOCATION_KEYWORDS = new Set([
    'BATTLEGROUND',
    'DWELLING',
    'FOREST',
    'MARSH',
    'MOUNTAIN',
    'PLAINS',
    'RIVER',
    'SANCTUARY',
    'UNDERGROUND',
]);

function parseSiteLocationKeyword(raw: string): string | null {
    const cleaned = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;
    const upper = cleaned.toUpperCase();
    if (!SITE_LOCATION_KEYWORDS.has(upper)) return null;
    return upper;
}

/**
 * While (this X is | the fellowship is | Name is) at a [terrain] site, … is strength ±N.
 * Inclut « each [classe] ». Refuse and Fierce / Damage / multi-clauses.
 */
function parseWhileAtSiteStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const selfPatterns: RegExp[] = [
        /While this (?:minion|companion) is at an? ([^,]+?) site, ([^,]+?) is strength ([+-]\d+)\./gi,
        /While at an? ([^,]+?) site, ([^,]+?) is strength ([+-]\d+)\./gi,
        /While the fellowship is at an? ([^,]+?) site, ([^,]+?) is strength ([+-]\d+)\./gi,
    ];

    for (const re of selfPatterns) {
        let match: RegExpExecArray | null;
        while ((match = re.exec(text)) !== null) {
            const sentence = match[0];
            if (
                /\b(and|or|each|may|fierce|damage|archery|discard|wound|heal|draw)\b/i.test(
                    sentence
                )
            ) {
                continue;
            }
            const keyword = parseSiteLocationKeyword(match[1]);
            if (!keyword) continue;
            const who = parseWhileStrengthWho(match[2], cardTitle);
            if (!who) continue;
            const value = parseInt(match[3], 10);
            if (!Number.isFinite(value) || value === 0) continue;

            found.push({
                id: `${cardId || 'ability'}:${found.length}:while-at-site`,
                phases: [],
                trigger: { type: 'WHILE', atSiteKeyword: keyword },
                cost: [],
                effects: [
                    {
                        type: 'MODIFY_STAT',
                        stat: 'STRENGTH',
                        value,
                        target: who,
                    },
                ],
                source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: stripAbilityMarkup(sentence),
            });
        }
    }

    // « While this companion is at a battleground or plains site, he is strength +3. »
    // (Éored Warrior…) — le « or » des terrains ne doit pas faire échouer la clause.
    const multiTerrain =
        '[\\w-]+(?:\\s*,\\s*[\\w-]+)*(?:\\s+or\\s+[\\w-]+)+';
    const thisMultiRe = new RegExp(
        `While this (?:minion|companion) is at an? (${multiTerrain}) site, ([^,]+?) is strength ([+-]\\d+)\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = thisMultiRe.exec(text)) !== null) {
        const sentence = match[0];
        const sentenceForGate = sentence.replace(
            new RegExp(`\\bat an? (?:${multiTerrain}) site\\b`, 'i'),
            ''
        );
        if (
            /\b(and|or|each|may|fierce|damage|archery|discard|wound|heal|draw)\b/i.test(
                sentenceForGate
            )
        ) {
            continue;
        }
        const terrains = match[1]
            .split(/,|\bor\b/i)
            .map((t) => parseSiteLocationKeyword(t.trim()))
            .filter((t): t is string => Boolean(t));
        if (terrains.length < 2) continue;
        const who = parseWhileStrengthWho(match[2], cardTitle);
        if (!who) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-multi`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeywords: terrains },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    // « While Gollum is at a mountain, river, or underground site, he is strength +2. »
    // « While Farmer Maggot is at a dwelling or forest site, he is strength +4. »
    const namedMultiRe = new RegExp(
        `While ([A-ZÀ-ŸÉ][^,]+?) is at an? (${multiTerrain}) site, ([^,]+?) is strength ([+-]\\d+)\\.`,
        'gi'
    );
    while ((match = namedMultiRe.exec(text)) !== null) {
        const sentence = match[0];
        if (
            /\b(and|each|may|fierce|damage|archery|discard|wound|heal|draw|this minion|this companion|the fellowship|bearer)\b/i.test(
                sentence.replace(
                    new RegExp(`\\bat an? (?:${multiTerrain}) site\\b`, 'i'),
                    ''
                )
            )
        ) {
            continue;
        }
        const atName = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const terrains = match[2]
            .split(/,|\bor\b/i)
            .map((t) => parseSiteLocationKeyword(t.trim()))
            .filter((t): t is string => Boolean(t));
        if (!atName || terrains.length < 2) continue;
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        const title = (cardTitle || '').trim();
        const isSelf =
            title && atName.toLowerCase() === title.toLowerCase();
        const who = isSelf
            ? parseWhileStrengthWho(match[3], cardTitle)
            : null;
        const target = isSelf ? who : [[atName]];
        if (!target || (isSelf && !who)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-multi`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeywords: terrains },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    // « While Úlairë Nertëa is at a forest site, he is strength +2. »
    const namedRe =
        /While ([A-ZÀ-ŸÉ][^,]+?) is at an? ([^,]+?) site, ([^,]+?) is strength ([+-]\d+)\./gi;
    while ((match = namedRe.exec(text)) !== null) {
        const sentence = match[0];
        if (
            /\b(and|or|each|may|fierce|damage|archery|discard|wound|heal|draw|this minion|this companion|the fellowship|bearer)\b/i.test(
                sentence
            )
        ) {
            continue;
        }
        const atName = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const siteKw = parseSiteLocationKeyword(match[2]);
        if (!siteKw || !atName) continue;
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        const title = (cardTitle || '').trim();
        const isSelf =
            title && atName.toLowerCase() === title.toLowerCase();
        const who = isSelf
            ? parseWhileStrengthWho(match[3], cardTitle)
            : null;
        const target = isSelf
            ? who
            : [[atName]];
        if (!target || (isSelf && !who)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: siteKw },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    const eachRe =
        /While the fellowship is at an? ([^,]+?) site, each ([^,]+?) is strength ([+-]\d+)\./gi;
    while ((match = eachRe.exec(text)) !== null) {
        const sentence = match[0];
        if (
            /\b(and|or|may|fierce|damage|archery|other|your|who|whose)\b/i.test(
                sentence
            )
        ) {
            continue;
        }
        const keyword = parseSiteLocationKeyword(match[1]);
        if (!keyword) continue;
        const eachTarget = parseWhileEachClass(match[2]);
        if (!eachTarget) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-each`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: keyword },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    // « While Théoden is at a battleground or plains site each Rohan Man is strength +1. »
    // (virgule optionnelle après « site »)
    const namedMultiEachRe = new RegExp(
        `While ([A-ZÀ-ŸÉ][^,]+?) is at an? (${multiTerrain}) site,?\\s*each ([^,]+?) is strength ([+-]\\d+)\\.`,
        'gi'
    );
    while ((match = namedMultiEachRe.exec(text)) !== null) {
        const sentence = match[0];
        const atName = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const title = (cardTitle || '').trim();
        if (
            !title ||
            atName.toLowerCase() !== title.toLowerCase()
        ) {
            continue;
        }
        const terrains = match[2]
            .split(/,|\bor\b/i)
            .map((t) => parseSiteLocationKeyword(t.trim()))
            .filter((t): t is string => Boolean(t));
        if (terrains.length < 2) continue;
        const eachTarget = parseWhileEachClass(match[3]);
        if (!eachTarget) continue;
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-multi-each`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeywords: terrains },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    return found;
}

/**
 * While (this X / bearer / fellowship / Name is) at a [terrain] site,
 * … is|gains Fierce | Damage +N | Archer | Muster.
 * Un seul mot-clé — refuse and / strength+ / multi-clauses / cannot.
 */
function parseWhileAtSiteKeywordAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+|fierce|archer|muster)\\.?)';
    const verb = '(?:is|gains)';

    const patterns: { re: RegExp; forceBearer?: boolean }[] = [
        {
            re: new RegExp(
                `While this (?:minion|companion) is at an? ([^,]+?) site, ([^,]+?) ${verb} (?:an?\\s+)?${kwTail}`,
                'gi'
            ),
        },
        {
            re: new RegExp(
                `While at an? ([^,]+?) site, ([^,]+?) ${verb} (?:an?\\s+)?${kwTail}`,
                'gi'
            ),
        },
        {
            re: new RegExp(
                `While the fellowship is at an? ([^,]+?) site, ([^,]+?) ${verb} (?:an?\\s+)?${kwTail}`,
                'gi'
            ),
        },
        {
            re: new RegExp(
                `While bearer is at an? ([^,]+?) site, ([^,]+?) ${verb} (?:an?\\s+)?${kwTail}`,
                'gi'
            ),
            forceBearer: true,
        },
    ];

    for (const { re, forceBearer } of patterns) {
        let match: RegExpExecArray | null;
        while ((match = re.exec(text)) !== null) {
            const sentence = match[0];
            // « he or she » / « him or her » : le « or » n’est pas un choix d’effet.
            const sentenceForGate = sentence
                .replace(/\bhe or she\b/gi, 'he')
                .replace(/\bhim or her\b/gi, 'him');
            if (
                /\b(and|or|each|may|strength|archery|discard|wound|heal|draw|cannot)\b/i.test(
                    sentenceForGate
                )
            ) {
                continue;
            }
            const siteKw = parseSiteLocationKeyword(match[1]);
            if (!siteKw) continue;
            const who = forceBearer
                ? 'BEARER'
                : parseWhileStrengthWho(match[2], cardTitle);
            if (!who) continue;
            const grant = parseWhileKeywordGrant(match[3]);
            if (!grant) continue;
            const after = stripAbilityMarkup(
                text.slice(match.index + match[0].length)
            ).trim();
            if (/^and\b/i.test(after)) continue;

            found.push({
                id: `${cardId || 'ability'}:${found.length}:while-at-site-kw`,
                phases: [],
                trigger: { type: 'WHILE', atSiteKeyword: siteKw },
                cost: [],
                effects: [
                    {
                        type: 'MODIFY_KEYWORD',
                        keyword: grant.keyword,
                        target: who,
                    },
                ],
                source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: stripAbilityMarkup(sentence),
            });
        }
    }

    // « While Farin is at a battleground or underground site, he gains muster. »
    const multiTerrain =
        '[\\w-]+(?:\\s*,\\s*[\\w-]+)*(?:\\s+or\\s+[\\w-]+)+';
    const namedMultiKwRe = new RegExp(
        `While ([A-ZÀ-ŸÉ][^,]+?) is at an? (${multiTerrain}) site, ([^,]+?) ${verb} (?:an?\\s+)?${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = namedMultiKwRe.exec(text)) !== null) {
        const sentence = match[0];
        const sentenceForGate = sentence
            .replace(new RegExp(`\\bat an? (?:${multiTerrain}) site\\b`, 'i'), '')
            .replace(/\bhe or she\b/gi, 'he');
        if (
            /\b(and|or|each|may|strength|archery|discard|wound|heal|draw|cannot|this minion|this companion|the fellowship|bearer)\b/i.test(
                sentenceForGate
            )
        ) {
            continue;
        }
        const atName = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const terrains = match[2]
            .split(/,|\bor\b/i)
            .map((t) => parseSiteLocationKeyword(t.trim()))
            .filter((t): t is string => Boolean(t));
        if (!atName || terrains.length < 2) continue;
        const grant = parseWhileKeywordGrant(match[4]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        const title = (cardTitle || '').trim();
        const isSelf =
            title && atName.toLowerCase() === title.toLowerCase();
        const who = isSelf
            ? parseWhileStrengthWho(match[3], cardTitle)
            : null;
        const target = isSelf ? who : [[atName]];
        if (!target || (isSelf && !who)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-multi-kw`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeywords: terrains },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    // « While Gandalf is at an underground site, he gains muster. »
    const namedRe = new RegExp(
        `While ([A-ZÀ-ŸÉ][^,]+?) is at an? ([^,]+?) site, ([^,]+?) ${verb} (?:an?\\s+)?${kwTail}`,
        'gi'
    );
    while ((match = namedRe.exec(text)) !== null) {
        const sentence = match[0];
        if (
            /\b(and|or|each|may|strength|archery|discard|wound|heal|draw|cannot|this minion|this companion|the fellowship|bearer)\b/i.test(
                sentence
            )
        ) {
            continue;
        }
        const atName = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const siteKw = parseSiteLocationKeyword(match[2]);
        if (!siteKw || !atName) continue;
        const grant = parseWhileKeywordGrant(match[4]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        const title = (cardTitle || '').trim();
        const isSelf =
            title && atName.toLowerCase() === title.toLowerCase();
        const who = isSelf
            ? parseWhileStrengthWho(match[3], cardTitle)
            : null;
        const target = isSelf ? who : [[atName]];
        if (!target || (isSelf && !who)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-kw`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: siteKw },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    // « While the fellowship is at a battleground site, each gandalf character gains muster. »
    const eachRe = new RegExp(
        `While the fellowship is at an? ([^,]+?) site, each ([^,]+?) ${verb} (?:an?\\s+)?${kwTail}`,
        'gi'
    );
    while ((match = eachRe.exec(text)) !== null) {
        const sentence = match[0];
        if (
            /\b(and|or|may|strength|archery|discard|wound|heal|draw|cannot|other|your|who|whose)\b/i.test(
                sentence
            )
        ) {
            continue;
        }
        const siteKw = parseSiteLocationKeyword(match[1]);
        if (!siteKw) continue;
        const eachTarget = parseWhileEachClass(match[2]);
        if (!eachTarget) continue;
        const grant = parseWhileKeywordGrant(match[3]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-each-kw`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: siteKw },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    return found;
}

/**
 * While you can spot N [terrain] sites, each [classe] gains/is Fierce|Damage|Muster|Archer.
 */
function parseWhileSpotSiteEachKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+|fierce|archer|muster)\\.?)';
    const re = new RegExp(
        `While you can spot (\\d+) ([^,]+?) sites?, each ([^,]+?) (?:is|gains) (?:an?\\s+)?${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        const siteKw = parseSiteLocationKeyword(match[2]);
        if (!siteKw) continue;
        const eachTarget = parseWhileEachClass(match[3]);
        if (!eachTarget) continue;
        const grant = parseWhileKeywordGrant(match[4]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-site-each-kw`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spotSiteKeyword: { keyword: siteKw, count },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Bénéficiaire « each [classe] » — filtres connus uniquement.
 * Refuse skirmishing / of your / who has / not roaming / etc.
 */
function parseWhileEachClass(raw: string): string[][] | null {
    const cleaned = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;
    if (
        /\b(and|or|skirmishing|whose|who|that|bearing|your|other|hunter|roaming|wounded|mounted|exhausted|except|from|to|may|token|burden|threat|twilight|resistance|title|gains|cannot|more|less)\b/i.test(
            cleaned
        )
    ) {
        return null;
    }
    // Garder les <symbol> : culture Men ≠ race Man (pluriel plain « men »).
    const filters = parseClassFilters(raw);
    if (filters.length === 0) return null;
    return [filters];
}

/**
 * Spot While : classe (a/an/N) ou nom propre (The Balrog).
 */
function parseWhileSpotSubjectOrName(
    raw: string
): { count: number; target: string[][] } | null {
    const classed = parseWhileSpotSubject(raw);
    if (classed) return classed;

    const cleaned = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;
    if (
        /\b(and|or|each|other|whose|bearing|except|from|to|may|token|burden|threat|twilight|wound|exhausted|roaming|mounted|home|resistance|title|control|site|unique)\b/i.test(
            cleaned
        )
    ) {
        return null;
    }
    // Nom propre : The Balrog, Gandalf…
    if (!/^(the\s+)?[A-ZÀ-ŸÉ]/.test(cleaned)) return null;
    const withoutThe = cleaned.replace(/^the\s+/i, '');
    if (!/^[A-ZÀ-ŸÉ]/.test(withoutThe)) return null;
    // Titre entier (avec The) pour matcher card.title
    return { count: 1, target: [[cleaned]] };
}

/**
 * While you can spot [classe], skip the archery phase.
 * Skip the archery phase. (WHILE vide — vrai en jeu)
 * Refuse control sites / at this site / and the maneuver / bearing unique.
 */
function parseWhileSkipArcheryAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const spotRe =
        /While you can spot ([^,.]+), skip the archery phase\./gi;
    let match: RegExpExecArray | null;
    while ((match = spotRe.exec(text)) !== null) {
        const spot = parseWhileSpotSubjectOrName(match[1]);
        if (!spot) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-skip-archery`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [{ type: 'SKIP_PHASE', phase: 'ARCHERY' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const bareRe =
        /(?:^|[.!?])(?:\s|<[^>]+>)*Skip the archery phase\./gi;
    while ((match = bareRe.exec(text)) !== null) {
        const clause = 'Skip the archery phase.';
        // Refuse si d’autres phases suivent (virgule)
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^,\s*the\s+\w+\s+phase/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-skip-archery`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [{ type: 'SKIP_PHASE', phase: 'ARCHERY' }],
            source: 'SELF',
            text: clause,
        });
    }

    return found;
}

/**
 * « When you cannot spot another X, discard this minion from play. »
 * (Marauding Orcs…) — WHILE cannotSpot + excludeSource.
 */
function parseDiscardWhenCannotSpotAnotherAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When you cannot spot another\s+([\s\S]+?),\s*discard this(?:\s+(?:minion|companion|condition|possession|card))?(?:\s+from play)?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const filters = parseClassFilters(match[1]);
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:discard-cannot-spot-another`,
            phases: [],
            trigger: {
                type: 'WHILE',
                cannotSpot: [
                    {
                        count: 1,
                        target: [filters],
                        excludeSource: true,
                    },
                ],
            },
            cost: [],
            effects: [{ type: 'DISCARD', count: 1, target: 'SELF' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Frenzied Orc :
 * - While this minion is at an underground site, each character skirmishing it is strength –2.
 * - While you can spot 6 companions, each character skirmishing an orc minion is strength –2.
 * Blade of Lindon :
 * - While bearer is at a forest or river site, each minion he or she is skirmishing is strength –1.
 */
function parseWhileSkirmishingCharactersStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const atSiteRe =
        /While this minion is at an? ([^,]+?) site,\s*each character skirmishing it is strength\s*([+\-–−]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = atSiteRe.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        if (!siteKw) continue;
        const value = parseInt(match[2].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-skirmish-chars`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: siteKw },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SKIRMISHING',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Multi-terrains (Blade of Lindon…) : adversaires du porteur.
    const multiTerrain =
        '[\\w-]+(?:\\s*,\\s*[\\w-]+)*(?:\\s+or\\s+[\\w-]+)+';
    const bearerMultiRe = new RegExp(
        `While bearer is at an? (${multiTerrain}) site,\\s*each minion (?:he or she|he|she|they|bearer) (?:is|are) skirmishing is strength\\s*([+\\-–−]\\d+)\\.?`,
        'gi'
    );
    while ((match = bearerMultiRe.exec(text)) !== null) {
        const terrains = match[1]
            .split(/,|\bor\b/i)
            .map((t) => parseSiteLocationKeyword(t.trim()))
            .filter((t): t is string => Boolean(t));
        if (terrains.length < 2) continue;
        const value = parseInt(match[2].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearer-at-skirmish-minions`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeywords: terrains },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SKIRMISHING',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const bearerSingleRe =
        /While bearer is at an? ([^,]+?) site,\s*each minion (?:he or she|he|she|they|bearer) (?:is|are) skirmishing is strength\s*([+\-–−]\d+)\.?/gi;
    while ((match = bearerSingleRe.exec(text)) !== null) {
        // Déjà couvert par multi si « forest or river ».
        if (/\bor\b|,/i.test(match[1])) continue;
        const siteKw = parseSiteLocationKeyword(match[1]);
        if (!siteKw) continue;
        const value = parseInt(match[2].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearer-at-skirmish-minions`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: siteKw },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SKIRMISHING',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const spotSkirmishRe =
        /While you can spot\s+(\d+)\s+companions?,\s*each character skirmishing\s+(?:a|an)\s+([\s\S]+?)\s+is strength\s*([+\-–−]\d+)\.?/gi;
    while ((match = spotSkirmishRe.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        const filters = parseClassFilters(match[2]);
        if (filters.length === 0) continue;
        const value = parseInt(match[3].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-skirmish-chars`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count, target: [['COMPANION']] }],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [['CHARACTER']],
                    onlyIfSkirmishing: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * « Each character skirmishing [Name|this minion] who has resistance N or less
 * is strength –X. » (Úlairë Lemenya…)
 */
function parseEachSkirmishingCharacterResistanceStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each character skirmishing\s+([^.]+?)\s+who has resistance\s+(\d+)\s+or less\s+is strength\s*([+\-–−]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const whoRaw = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const title = (cardTitle || '').trim();
        const isThis = /^this minion$/i.test(whoRaw);
        const isSelf =
            isThis ||
            (Boolean(title) && whoRaw.toLowerCase() === title.toLowerCase());
        if (!isSelf) continue;
        const maxResistance = parseInt(match[2], 10);
        const value = parseInt(match[3].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(maxResistance) || maxResistance < 0) continue;
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-skirmish-res-str`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SKIRMISHING',
                    maxResistance,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Incognito :
 * If the fellowship is at a dwelling site, exert 2 Hobbits to cancel a skirmish
 * involving a Hobbit. At any other site, exert 2 Hobbits to make a Hobbit strength +3.
 */
function parseDwellingOrOtherSiteExertEventAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /If the fellowship is at an? ([^,]+?) site,\s*exert\s+(\d+)\s+([\s\S]+?)\s+to cancel a skirmish involving\s+([\s\S]+?)\.\s*At any other site,\s*exert\s+(\d+)\s+([\s\S]+?)\s+to make\s+(?:a|an)\s+([\s\S]+?)\s+strength\s*\+(\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        if (!siteKw) continue;
        const cancelExert = parseExertSubject(
            `${match[2]} ${match[3]}`.trim(),
            undefined,
            text
        );
        const involving = parseCancelInvolving(match[4], [['']], undefined);
        const otherExert = parseExertSubject(
            `${match[5]} ${match[6]}`.trim(),
            undefined,
            text
        );
        const buffFilters = parseClassFilters(match[7]);
        const buff = parseInt(match[8], 10);
        if (
            !cancelExert ||
            !involving ||
            !otherExert ||
            buffFilters.length === 0 ||
            !Number.isFinite(buff) ||
            buff <= 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:dwelling-cancel`,
            phases: ['SKIRMISH'],
            cost: [
                {
                    exert: [
                        {
                            count: cancelExert.count,
                            target: cancelExert.target,
                            mode: 'DESIGNATION',
                            ...(cancelExert.distinctTargets
                                ? { distinctTargets: true }
                                : {}),
                        },
                    ],
                },
            ],
            requiresAtSiteKeyword: siteKw,
            effects: [{ type: 'CANCEL_SKIRMISH', involving }],
            source: 'SELF',
            text: stripAbilityMarkup(
                `If the fellowship is at a ${match[1]} site, exert ${match[2]} ${match[3]} to cancel a skirmish involving ${match[4]}.`
            ),
        });
        found.push({
            id: `${cardId || 'ability'}:${found.length}:other-site-buff`,
            phases: ['SKIRMISH'],
            cost: [
                {
                    exert: [
                        {
                            count: otherExert.count,
                            target: otherExert.target,
                            mode: 'DESIGNATION',
                            ...(otherExert.distinctTargets
                                ? { distinctTargets: true }
                                : {}),
                        },
                    ],
                },
            ],
            requiresNotAtSiteKeyword: siteKw,
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value: buff,
                    target: [buffFilters],
                    expiresAtPhase: 'SKIRMISH',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(
                `At any other site, exert ${match[5]} ${match[6]} to make a ${match[7]} strength +${buff}.`
            ),
        });
    }
    return found;
}

/**
 * Demoralized : Each time a companion exerts, you may add twilight1
 * (or twilight2 if you can spot 6 companions).
 */
function parseEachTimeCompanionExertsAddTwilightAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time a companion exerts,\s*you may add\s*<symbol>twilight(\d+)<\/symbol>\s*\(or\s*<symbol>twilight(\d+)<\/symbol>\s+if you can spot\s+(\d+)\s+companions?\)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const base = parseInt(match[1], 10);
        const boosted = parseInt(match[2], 10);
        const spotMin = parseInt(match[3], 10);
        if (
            !Number.isFinite(base) ||
            base <= 0 ||
            !Number.isFinite(boosted) ||
            boosted <= 0 ||
            !Number.isFinite(spotMin) ||
            spotMin <= 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:companion-exerts-twilight`,
            phases: ['RESPONSE'],
            optional: true,
            responsePlayer: 'SHADOW',
            trigger: { type: 'EXERTS', target: [['COMPANION']] },
            cost: [],
            effects: [
                {
                    type: 'ADD_TWILIGHT',
                    count: base,
                    countIfSpot: {
                        target: [['COMPANION']],
                        min: spotMin,
                        count: boosted,
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Aragorn Guide : Each time a Free Peoples skirmish event is played,
 * you may exert Aragorn to wound a minion he is skirmishing.
 */
function parseEachTimeFpSkirmishEventWoundSkirmishingAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time a Free Peoples skirmish event is played,\s*you may exert\s+([\p{L}’'\-]+)\s+to wound a minion (?:he or she|he|she|it) is skirmishing\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim();
        if (
            !cardTitle ||
            name.toLowerCase() !== cardTitle.toLowerCase()
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:fp-skirmish-event-wound`,
            phases: [],
            optional: true,
            trigger: {
                type: 'YOU_PLAY',
                played: [['SKIRMISH', 'EVENT']],
            },
            cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    target: 'SKIRMISHING',
                    match: [['MINION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While bearer is at a X site and unwounded, he or she is defender +N. »
 * (Armor of the Citadel…)
 */
function parseWhileBearerAtSiteUnwoundedKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+|fierce)\\.?)';
    const re = new RegExp(
        `While bearer is at an? ([^,]+?) site and unwounded,\\s*(?:he or she|bearer)\\s+is\\s+${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        if (!siteKw) continue;
        const grant = parseWhileKeywordGrant(match[2]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearer-site-unwounded-kw`,
            phases: [],
            trigger: {
                type: 'WHILE',
                atSiteKeyword: siteKw,
                unwounded: true,
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'BEARER',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Discard The Balrog if not underground.
 * (SELF si le nom matche le titre de la carte.)
 */
function parseDiscardIfNotUndergroundAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    if (!cardTitle) return [];
    const found: Record<string, unknown>[] = [];
    const re =
        /Discard ((?:The\s+)?[\w’'\-]+(?:\s+[\w’'\-]+)?)\s+if not underground\./gi;
    let match: RegExpExecArray | null;
    const norm = (s: string) =>
        s
            .replace(/^The\s+/i, '')
            .replace(/['’]/g, "'")
            .trim()
            .toLowerCase();
    const titleNorm = norm(cardTitle);

    while ((match = re.exec(text)) !== null) {
        if (norm(match[1]) !== titleNorm) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:discard-if-not-underground`,
            phases: [],
            trigger: {
                type: 'WHILE',
                unlessAtSiteKeyword: 'UNDERGROUND',
            },
            cost: [],
            effects: [{ type: 'DISCARD', count: 1, target: 'SELF' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * While you can spot X, the Free Peoples player cannot replace …
 * Scopes : current site / current region / any site.
 */
function parseWhileCannotReplaceSiteAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const patterns: {
        re: RegExp;
        scope: 'CURRENT' | 'REGION' | 'ANY';
    }[] = [
        {
            re: /While you can spot ([^,.]+), the Free Peoples player cannot replace the fellowship[''\u2019]s current site\./gi,
            scope: 'CURRENT',
        },
        {
            re: /While you can spot ([^,.]+), the Free Peoples player cannot replace a site in the current region\./gi,
            scope: 'REGION',
        },
        {
            re: /While you can spot ([^,.]+), the Free Peoples player cannot replace a site\./gi,
            scope: 'ANY',
        },
    ];

    for (const { re, scope } of patterns) {
        let match: RegExpExecArray | null;
        while ((match = re.exec(text)) !== null) {
            const spot = parseWhileSpotSubjectOrName(match[1]);
            if (!spot) continue;

            found.push({
                id: `${cardId || 'ability'}:${found.length}:while-cannot-replace`,
                phases: [],
                trigger: {
                    type: 'WHILE',
                    spot: [{ count: spot.count, target: spot.target }],
                },
                cost: [],
                effects: [
                    {
                        type: 'CANNOT_REPLACE_SITE',
                        player: 'FREE_PEOPLE',
                        scope,
                    },
                ],
                source: 'SELF',
                text: stripAbilityMarkup(match[0]),
            });
        }
    }

    return found;
}

/**
 * « An opponent may not play skirmish events or use skirmish special abilities
 * during skirmishes involving [Name]. »
 * (Faramir 0P16 / 4C117 — Name = titre de la carte → involvingSource.)
 */
function parseForbidSkirmishActionAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = text
        .replace(/<[^>]+>/g, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const re =
        /An opponent may not play skirmish events or use skirmish special abilities during skirmishes involving ([^.]+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        const whoName = match[1].trim();
        const title = (cardTitle || '').trim();
        if (
            !title ||
            whoName.toLowerCase() !== title.toLowerCase()
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:forbid-skirmish`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'FORBID_SKIRMISH_ACTIONS',
                    who: 'OPPONENT',
                    events: true,
                    specialAbilities: true,
                    involvingSource: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * Sites : Cavern Entrance (events+abilities, ou abilities only).
 */
function parseSiteForbidSkirmishAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = text
        .replace(/<[^>]+>/g, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    // Plus long d’abord (events + abilities).
    const both =
        /Skirmish events may not be played and skirmish special abilities may not be used\.?/i;
    const abilitiesOnly =
        /Skirmish special abilities cannot be used\.?/i;

    if (both.test(plain)) {
        found.push({
            id: `${cardId || 'ability'}:0:forbid-skirmish-site`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'FORBID_SKIRMISH_ACTIONS',
                    who: 'ALL',
                    events: true,
                    specialAbilities: true,
                },
            ],
            source: 'SELF',
            text: 'Skirmish events may not be played and skirmish special abilities may not be used.',
        });
        return found;
    }

    if (abilitiesOnly.test(plain)) {
        found.push({
            id: `${cardId || 'ability'}:0:forbid-skirmish-site`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'FORBID_SKIRMISH_ACTIONS',
                    who: 'ALL',
                    events: false,
                    specialAbilities: true,
                },
            ],
            source: 'SELF',
            text: 'Skirmish special abilities cannot be used.',
        });
    }

    return found;
}

/**
 * While you can spot N [classe], [bearer] may take no more than M wounds
 * in a skirmish. (Armure de Pippin.)
 */
function parseWhileSpotWoundLimitAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot ((?:a|an|\d+) [^,.]+), ([^,]+?) may take no more than (a|an|one|\d+) wounds? in a skirmish\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const spot = parseWhileSpotSubject(match[1]);
        if (!spot) continue;
        let who = parseWhileStrengthWho(match[2], cardTitle);
        if (!who) {
            const bearerName = parseBearerMustBeName(text);
            const whoPlain = stripAbilityMarkup(match[2])
                .replace(/\s+/g, ' ')
                .trim();
            if (
                bearerName &&
                whoPlain.toLowerCase() === bearerName.toLowerCase()
            ) {
                who = 'BEARER';
            }
        }
        if (!who) continue;
        const max = parseCultureTokenCount(match[3]);
        if (!max || max <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-wound-limit`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [
                {
                    type: 'LIMIT_WOUNDS_IN_SKIRMISH',
                    max,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While another companion is assigned to a skirmish, during each skirmish,
 * prevent all wounds to this companion after the first wound. »
 * (Lórien Protector…)
 */
function parseWhileAnotherAssignedWoundLimitAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While another companion is assigned to a skirmish,\s*during each skirmish,\s*prevent all wounds to (this companion|[A-ZÀ-ŸÉ][\w'’\-]+(?:\s+[A-ZÀ-ŸÉ][\w'’\-]+)*) after the first wound\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const whoRaw = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        let who: 'SELF' | string[][] | null = null;
        if (/^this companion$/i.test(whoRaw)) {
            who = 'SELF';
        } else {
            const title = (cardTitle || '').trim();
            if (title && whoRaw.toLowerCase() === title.toLowerCase()) {
                who = 'SELF';
            }
        }
        if (!who) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-assigned-wound-limit`,
            phases: [],
            trigger: {
                type: 'WHILE',
                anotherCompanionAssignedToSkirmish: true,
            },
            cost: [],
            effects: [
                {
                    type: 'LIMIT_WOUNDS_IN_SKIRMISH',
                    max: 1,
                    target: who,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While no opponent controls a site, [bearer|self] is strength ±N.
 */
function parseWhileNoOpponentControlsStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While no opponent controls a site, ([^,]+?) is strength ([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/\b(and|or|each|may|fierce|damage)\b/i.test(match[0])) continue;
        const who = parseWhileStrengthWho(match[1], cardTitle);
        if (!who) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-no-opp-control`,
            phases: [],
            trigger: { type: 'WHILE', noOpponentControlsSite: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot a companion of strength N or more, this minion is strength ±M.
 * (Wandering Hillman…) — fragment dédié avant le spot-classe générique.
 */
function parseWhileSpotMinStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot (?:a|an) (companion|minion|character|ally) of strength (\d+) or more,\s*([^,]+?) is strength ([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const sentence = match[0];
        if (
            /\b(and|or|each|may|fierce|damage|archery|discard|wound|heal|draw)\b/i.test(
                sentence.replace(/\bof strength \d+ or more\b/i, '')
            )
        ) {
            continue;
        }
        const classKey = match[1].toUpperCase();
        const min = parseInt(match[2], 10);
        const who = parseWhileStrengthWho(match[3], cardTitle);
        const value = parseInt(match[4], 10);
        if (!who) continue;
        if (!Number.isFinite(min) || min < 0) continue;
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-min-str`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spotMinStrength: {
                    target: [[classKey]],
                    min,
                },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }
    return found;
}

/**
 * While you can spot [classe], this minion/companion’s twilight cost is –N.
 * (Southron Traveler…) — passif SELF lu aussi depuis la main.
 */
function parseWhileSpotTwilightCostAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot ((?:a|an|\d+) [^,.]+),\s*([^,]+?)[\u2019']s twilight cost is\s*[\u2013\-\u2212](\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/twilight tokens?/i.test(match[1])) continue;
        const spot = parseWhileSpotSubject(match[1]);
        if (!spot) continue;
        const who = parseWhileStrengthWho(match[2], cardTitle);
        if (!who || who === 'BEARER') continue;
        const amount = parseInt(match[3], 10);
        if (!Number.isFinite(amount) || amount <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-twilight-cost`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value: -amount,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot [classe|crépuscule], [self/bearer] is strength ±N.
 * Passif uniquement — refuse each / and fierce / for each / etc.
 */
function parseWhileSpotStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const twilightRe =
        /While you can spot (\d+) twilight tokens?, ([^,]+?) is strength ([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = twilightRe.exec(text)) !== null) {
        const who = parseWhileStrengthWho(match[2], cardTitle);
        if (!who) continue;
        const twilight = parseInt(match[1], 10);
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot`,
            phases: [],
            trigger: { type: 'WHILE', spotTwilight: twilight },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const classRe =
        /While you can spot ((?:a|an|\d+) [^,.]+), ([^,]+?) is strength ([+-]\d+)\./gi;
    while ((match = classRe.exec(text)) !== null) {
        if (/twilight tokens?/i.test(match[1])) continue;
        const spot = parseWhileSpotSubject(match[1]);
        if (!spot) continue;
        const who = parseWhileStrengthWho(match[2], cardTitle);
        if (!who) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * While you can spot X [c1] tokens on this card and the same number of [c2]
 * tokens on [Card Name], [who] is strength +X (limit +N).
 * (My Axe Is Notched / Final Count — 2 cartes corpus.)
 */
function parseWhileMatchingTokensOnNamedCardStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot X\s+(<symbol>[^<]+<\/symbol>)\s+tokens on this card and the same number of\s+(<symbol>[^<]+<\/symbol>)\s+tokens on\s+([^,]+?),\s*([^,]+?)\s+is strength \+X\s*(?:\(\s*limit\s*\+(\d+)\s*\))?\s*\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const selfCulture = parseCultureTokenSpec(match[1]);
        const otherCulture = parseCultureTokenSpec(match[2]);
        const otherCardTitle = stripAbilityMarkup(match[3])
            .replace(/\s+/g, ' ')
            .trim();
        if (
            !selfCulture ||
            !otherCulture ||
            selfCulture === 'FREE_PEOPLES' ||
            selfCulture === 'ANY' ||
            otherCulture === 'FREE_PEOPLES' ||
            otherCulture === 'ANY' ||
            !otherCardTitle
        ) {
            continue;
        }

        const whoRaw = match[4].trim();
        let target: 'SELF' | 'BEARER' | string[][] | null =
            parseWhileStrengthWho(whoRaw, cardTitle);
        if (!target) {
            const name = stripAbilityMarkup(whoRaw).replace(/\s+/g, ' ').trim();
            // Nom propre (Gimli, Legolas…) — même critère que matchers.
            if (
                name &&
                name !== name.toUpperCase() &&
                /[a-zà-ÿ]/i.test(name) &&
                !/^bearer$/i.test(name)
            ) {
                target = [[name]];
            }
        }
        if (!target) continue;

        const limitRaw = match[5] ? parseInt(match[5], 10) : undefined;
        if (
            limitRaw !== undefined &&
            (!Number.isFinite(limitRaw) || limitRaw <= 0)
        ) {
            continue;
        }

        const matching = {
            selfCulture,
            otherCulture,
            otherCardTitle,
            ...(limitRaw !== undefined ? { limit: limitRaw } : {}),
        };

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-match-ct`,
            phases: [],
            trigger: {
                type: 'WHILE',
                matchingTokensOnNamedCard: {
                    selfCulture,
                    otherCulture,
                    otherCardTitle,
                },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value: 1,
                    target,
                    perMatchingTokensOnNamedCard: matching,
                },
            ],
            source: target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot N [culture] tokens, this companion / bearer is strength ±N.
 * (Elven Defender, Rohirrim Recruit…) — refuse « each », titre, initiative…
 */
function parseWhileSpotCultureTokenStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot (a|an|one|\d+)\s*((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>))\s*tokens?,\s*([^,]+?)\s+is strength\s*([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const count = parseCultureTokenCount(match[1]);
        const culture = parseCultureTokenSpec(match[2]);
        const who = parseWhileStrengthWho(match[3], cardTitle);
        const value = parseInt(match[4], 10);
        if (!count || !culture || !who) continue;
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-ct`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spotCultureTokens: { culture, count },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While you can spot X, Y is strength +N for each companion assigned to a skirmish. »
 * (Worn Battleaxe, Merciless Dunlending…)
 */
function parseWhileSpotPerAssignedCompanionStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const re =
        /While you can spot ([^,]+),\s*(bearer|this minion|this companion|[A-ZÀ-ŸÉ][^,]*?) is strength \+(\d+) for each companion assigned to a skirmish\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(working)) !== null) {
        const spotRaw = match[1].replace(/\s+/g, ' ').trim();
        const who = parseWhileStrengthWho(match[2], cardTitle);
        const value = parseInt(match[3], 10);
        if (!who || !Number.isFinite(value) || value <= 0) continue;

        const trigger: Record<string, unknown> = { type: 'WHILE' };
        if (/^an? culture tokens?$/i.test(stripAbilityMarkup(spotRaw))) {
            trigger.spotCultureTokens = { culture: 'ANY', count: 1 };
        } else {
            const another = spotRaw.match(/^another\s+([\s\S]+)$/i);
            const subject = another ? another[1] : spotRaw.replace(/^an?\s+/i, '');
            const filters = parseClassFilters(subject);
            if (filters.length === 0) continue;
            trigger.spot = [
                {
                    count: 1,
                    target: [filters],
                    ...(another ? { excludeSource: true } : {}),
                },
            ];
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-assigned`,
            phases: [],
            trigger,
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                    perSpot: {
                        target: [['COMPANION']],
                        assignedToSkirmish: true,
                    },
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « X is strength +N for each [culture] token(s) you can spot »
 * « X is strength +N for each [culture] card that has a culture token on it »
 * (Assault Denizen, Westfarthing Businessman, Aragorn…)
 * Refuse assigned / skirmishing / wound / title / twilight cost.
 */
function parseForEachCultureTokenStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const refuse =
        /\b(assigned|skirmishing|wound|title|twilight|archery|cannot|except|initiative)\b/i;

    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    // … for each [culture] token(s) you can spot
    const perTokenRe =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for each ((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture)) tokens? you can spot(?: \(limit \+(\d+)\))?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = perTokenRe.exec(working)) !== null) {
        if (refuse.test(match[0])) continue;
        const who = parseWhileStrengthWho(match[1], cardTitle);
        if (!who) continue;
        const value = parseInt(match[2], 10);
        const culture = parseCultureTokenSpec(match[3]);
        if (!Number.isFinite(value) || value <= 0 || !culture) continue;
        const limit = match[4] ? parseInt(match[4], 10) : undefined;
        if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0)) {
            continue;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:for-each-ct`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                    perCultureTokens: {
                        culture,
                        ...(limit !== undefined ? { limit } : {}),
                    },
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // … for each [culture] card that has a culture token on it
    const perCardRe =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for each ((?:Free Peoples)|(?:<symbol>[^<]+<\/symbol>)) cards? that has a culture token on it\.?/gi;
    while ((match = perCardRe.exec(working)) !== null) {
        if (refuse.test(match[0])) continue;
        const who = parseWhileStrengthWho(match[1], cardTitle);
        if (!who) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value <= 0) continue;

        let filters: string[];
        const cultureSpec = match[3].trim();
        if (/^Free Peoples$/i.test(stripAbilityMarkup(cultureSpec))) {
            // Trop large / ambigu pour v1 (toutes cultures FP)
            continue;
        }
        filters = parseClassFilters(cultureSpec);
        if (filters.length === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:for-each-card-ct`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                    perCardWithCultureToken: {
                        target: [filters],
                    },
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * While you have only A or B cards in hand, Name is strength ±N.
 * (Cirion — plage inclusive A…B.)
 */
function parseWhileHandSizeBetweenStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you have only (\d+) or (\d+) cards in hand,\s*((?:this (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength\s*([+-]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const a = parseInt(match[1], 10);
        const b = parseInt(match[2], 10);
        if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b < 0) {
            continue;
        }
        const min = Math.min(a, b);
        const max = Math.max(a, b);
        if (max > 12) continue;
        const who = parseWhileStrengthWho(match[3], cardTitle);
        if (!who) continue;
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-hand-between`,
            phases: [],
            trigger: { type: 'WHILE', handSizeBetween: { min, max } },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While you have initiative, X is strength ±N. »
 * (Gimli 7C6, Orc Chaser / Pursuer / Stalker…)
 * Refuse each / of your / damage / discard / Response / multi-clauses.
 */
function parseWhileHaveInitiativeStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const refuse =
        /\b(each|of your|damage|discard|response|wound|archery|cannot|except|skirmishing|assigned)\b/i;

    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const re =
        /(?:^|[.!?]\s*)While you have initiative,\s*((?:this (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength\s*([+-]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(working)) !== null) {
        if (refuse.test(match[0])) continue;
        const who = parseWhileStrengthWho(match[1], cardTitle);
        if (!who) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-initiative`,
            phases: [],
            trigger: { type: 'WHILE', hasInitiative: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Each companion is Damage +1. » — passif tant qu’en jeu (Dwarven Embassy…).
 * Pas de While imprimé : trigger WHILE vide.
 */
function parseEachIsKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+|defender\\s*\\+\\s*\\d+|fierce)\\.?)';
    const re = new RegExp(
        `(?:^|[.!?\\n]|<br\\s*\\/?>)\\s*Each ([^,]+?) is ${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const sentence = match[0]
            .replace(/^(?:[.!?\n]|<br\s*\/?>)\s*/i, '')
            .trim();
        if (
            /\b(while|if|and|or|of your|who|that|skirmishing)\b/i.test(
                sentence
            )
        ) {
            continue;
        }
        const eachTarget = parseWhileEachClass(match[1]);
        if (!eachTarget) continue;
        const grant = parseWhileKeywordGrant(match[2]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-is-kw`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }
    return found;
}

/**
 * « Discard this condition at the end of your/the turn. »
 * (Dwarven Embassy, Spies of Saruman…)
 */
function parseDiscardSelfAtEndOfTurnAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Discard this(?:\s+(?:condition|possession|card))? at the end of (?:your|the) turn\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:discard-end-of-turn`,
            phases: [],
            trigger: {
                type: 'END_OF_TURN',
                yourTurn: /your turn/i.test(match[0]),
            },
            cost: [],
            effects: [{ type: 'DISCARD', count: 1, target: 'SELF' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

function parseTrueConditionClause(
    raw: string
): Record<string, unknown> | null {
    const plain = raw
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/[.;]+$/g, '');
    if (!plain) return null;

    const skirmishRes = plain.match(
        /^(?:it|he|she|he or she) is skirmishing a companion who has resistance (\d+) or more$/i
    );
    if (skirmishRes) {
        return {
            kind: 'skirmishingCompanionMinResistance',
            min: parseInt(skirmishRes[1], 10),
        };
    }
    if (/^(?:it|he|she|he or she) is wounded$/i.test(plain)) {
        return { kind: 'targetWounded' };
    }
    const spot = plain.match(/^you can spot (?:a|an) (.+)$/i);
    if (spot) {
        const filters = parseClassFilters(spot[1]);
        if (filters.length === 0) return null;
        return { kind: 'spot', target: [filters] };
    }
    const fellowshipSite = plain.match(
        /^the fellowship is at an? (.+) site$/i
    );
    if (fellowshipSite) {
        const filters = parseClassFilters(fellowshipSite[1]);
        const keyword = filters.find((token) => token === token.toUpperCase());
        if (!keyword) return null;
        return { kind: 'fellowshipAtSiteKeyword', keyword };
    }
    const targetRes = plain.match(
        /^(?:it|he|she|he or she) has resistance (\d+) or more$/i
    );
    if (targetRes) {
        return {
            kind: 'targetMinResistance',
            min: parseInt(targetRes[1], 10),
        };
    }
    const atSite = plain.match(
        /^(?:it|he|she|he or she) is at an? (.+) site$/i
    );
    if (atSite) {
        const parts = atSite[1].split(/\s+or\s+/i);
        const keywords: string[] = [];
        for (const part of parts) {
            const filters = parseClassFilters(part);
            const keyword = filters.find(
                (token) => token === token.toUpperCase()
            );
            if (!keyword) return null;
            keywords.push(keyword);
        }
        if (keywords.length === 0) return null;
        return { kind: 'targetAtSiteKeyword', keywords };
    }
    const bearing = plain.match(
        /^(?:it|he|she|he or she) is bearing (?:a|an) (.+)$/i
    );
    if (bearing) {
        const filters = parseClassFilters(bearing[1]);
        if (filters.length === 0) return null;
        return { kind: 'targetBearing', attachment: [filters] };
    }
    const skirmishMatch = plain.match(
        /^(?:it|he|she|he or she) is skirmishing an? (.+)$/i
    );
    if (skirmishMatch) {
        const filters = parseClassFilters(skirmishMatch[1]);
        if (filters.length === 0) return null;
        return { kind: 'skirmishingMatch', match: [filters] };
    }
    if (
        /^(?:it|he|she|he or she) is in a fierce skirmish$/i.test(plain)
    ) {
        return { kind: 'fierceSkirmish' };
    }
    return null;
}

/**
 * « Discard this … to make X strength ±N for each of the following that is true: … »
 * (Standing Tall et jumeaux).
 */
function parseDiscardSelfMakePerTrueConditionAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Discard this(?:\s+(?:condition|possession|card))?(?:\s+from play)?\s+to make\s+(?:a|an)\s+([\s\S]+?)\s+strength\s*([+–−-])(\d+)\s+for each of the following that is true:\s*([\s\S]+?)\.?$/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1].toUpperCase();
        const subject = match[2].trim();
        const sign = match[3] === '+' ? 1 : -1;
        const unit = parseInt(match[4], 10);
        if (!Number.isFinite(unit) || unit <= 0) continue;

        const skirmishWithMatch = subject.match(
            /^minion skirmishing an?\s+(.+)$/i
        );
        let target: string[][];
        let skirmishingWith: string[][] | undefined;
        if (skirmishWithMatch) {
            const withFilters = parseClassFilters(skirmishWithMatch[1]);
            if (withFilters.length === 0) continue;
            target = [['MINION']];
            skirmishingWith = [withFilters];
        } else {
            const filters = parseClassFilters(subject);
            if (filters.length === 0) continue;
            target = [filters];
        }

        const clauses = match[5]
            .split(/\s*;\s*/)
            .map((part) => part.trim())
            .filter(Boolean);
        if (clauses.length === 0) continue;
        const conditions: Record<string, unknown>[] = [];
        let failed = false;
        for (const clause of clauses) {
            const parsed = parseTrueConditionClause(clause);
            if (!parsed) {
                failed = true;
                break;
            }
            conditions.push(parsed);
        }
        if (failed || conditions.length === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:discard-make-per-true`,
            phases: [phase],
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value: sign * unit,
                    target,
                    expiresAtPhase: phase === 'SKIRMISH' ? 'SKIRMISH' : 'REGROUP',
                    perTrueConditions: conditions,
                    ...(skirmishingWith ? { skirmishingWith } : {}),
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « At the end of your turn, discard this from play if the fellowship did not
 * move more than once this turn. »
 */
function parseDiscardSelfIfFellowshipMovedAtMostOnceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the end of your turn,\s*discard this(?:\s+(?:condition|possession|card))?(?:\s+from play)?\s+if the fellowship did not move more than once this turn\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:end-turn-moved-once`,
            phases: [],
            trigger: {
                type: 'END_OF_TURN',
                yourTurn: true,
                ifFellowshipMovedAtMostOnce: true,
            },
            cost: [],
            effects: [{ type: 'DISCARD', count: 1, target: 'SELF' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « At the start of each skirmish involving an Elf and a wounded minion,
 * you may draw a card. »
 */
function parseStartOfSkirmishInvolvingAndWoundedDrawAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of each skirmish involving an?\s+([\s\S]+?)\s+and a wounded minion,\s*you may draw (a card|\d+ cards?)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const involving = parseClassFilters(match[1]);
        if (involving.length === 0) continue;
        const countToken = match[2].trim().toLowerCase();
        const count =
            countToken === 'a card' ? 1 : parseInt(countToken, 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-skirmish-draw`,
            phases: [],
            optional: true,
            trigger: {
                type: 'START_OF_SKIRMISH',
                involving: [involving],
                alsoInvolving: [['MINION']],
                alsoInvolvingWounded: true,
            },
            cost: [],
            effects: [{ type: 'DRAW', count }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Maneuver: Make an [orc] lurker minion lose lurker until the regroup phase. »
 * (Orc Strategist…)
 */
function parseManeuverLoseLurkerAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Maneuver):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Make\s+(?:a|an)\s+([\s\S]+?)\s+minion lose\s+(?:\*\*|<keyword>)?lurker(?:\*\*|<\/keyword>)?\s+until the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const filters = parseClassFilters(`${match[2]} minion`);
        if (filters.length === 0) continue;
        if (!filters.includes('LURKER')) filters.push('LURKER');
        found.push({
            id: `${cardId || 'ability'}:${found.length}:maneuver-lose-lurker`,
            phases: ['MANEUVER'],
            cost: [
                {
                    spot: [
                        {
                            count: 1,
                            target: [filters],
                            mode: 'DESIGNATION',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'SUPPRESS_KEYWORD',
                    keyword: 'LURKER',
                    target: 'COST_TARGET',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Response: If you play an event during a skirmish involving this companion,
 * exert this companion to place that event on top of your draw deck. »
 */
function parseResponsePlayEventPlaceOnDeckAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)Response:?(?:\s*<\/(?:keyword)>)?(?:\*\*)?\s*If you play an event during a skirmish involving this companion,\s*exert this companion to place that event on top of your draw deck\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:resp-event-on-deck`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: {
                type: 'YOU_PLAY',
                played: [['EVENT']],
                duringSkirmishInvolving: 'SELF',
            },
            cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
            effects: [
                {
                    type: 'PLACE_FROM_DISCARD_ON_DECK',
                    position: 'TOP',
                    target: [['EVENT']],
                    lastPlayed: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you have initiative, each [classe] is Damage +N | fierce.
 * (Unabated in Malice…) — pas « of your » / and / archer.
 */
function parseWhileHaveInitiativeEachKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+|fierce)\\.?)';
    const re = new RegExp(
        `While you have initiative,\\s*each ([^,]+?) is ${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/\bof your\b/i.test(match[0])) continue;
        const eachTarget = parseWhileEachClass(match[1]);
        if (!eachTarget) continue;
        const grant = parseWhileKeywordGrant(match[2]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-init-each-kw`,
            phases: [],
            trigger: { type: 'WHILE', hasInitiative: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While bearer is a ranger or at a river site, he or she is Damage +1.
 * (Gondorian Blade — OR entre mot-clé porteur et terrain du site.)
 */
function parseWhileBearerKeywordOrAtSiteKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While bearer is a(?:n)?\s+(\w+)\s+or at a(?:n)?\s+(\w+)\s+site,\s*(?:he or she|bearer)\s+is\s+((?:<keyword>[^<]*<\/keyword>|\*\*[^*]+\*\*|damage\s*\+\s*\d+|defender\s*\+\s*\d+|fierce)\.?)/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const bearerKeyword = match[1].toUpperCase();
        const siteKeyword = parseSiteLocationKeyword(match[2]);
        if (!siteKeyword) continue;
        const grant = parseWhileKeywordGrant(match[3]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearer-kw-or-site`,
            phases: [],
            trigger: {
                type: 'WHILE',
                bearerKeywordOrAtSiteKeyword: {
                    bearerKeyword,
                    siteKeyword,
                },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'BEARER',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * If you have initiative, bearer is defender +N | strength ±N | Damage +N | fierce.
 * (I Will Go / Besieging Pike…) — « If » = passif WHILE initiative.
 */
function parseIfHaveInitiativeBearerAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+|fierce)\\.?)';
    const keywordRe = new RegExp(
        `If you have initiative,\\s*bearer is ${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = keywordRe.exec(text)) !== null) {
        const grant = parseWhileKeywordGrant(match[1]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:if-init-bearer-kw`,
            phases: [],
            trigger: { type: 'WHILE', hasInitiative: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'BEARER',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const strengthRe =
        /If you have initiative,\s*bearer is strength\s*([+-]\d+)\.?/gi;
    while ((match = strengthRe.exec(text)) !== null) {
        const value = parseInt(match[1], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:if-init-bearer-str`,
            phases: [],
            trigger: { type: 'WHILE', hasInitiative: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'BEARER',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Name is not overwhelmed unless his/her strength is tripled.
 * (Boromir…) — passif WHILE, facteur 3.
 */
function parseNamedNotOverwhelmedUnlessTripledAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text)
        .replace(/\*+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const re =
        /([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?)\s+is not overwhelmed unless (?:his or her|his|her|its|their)\s+strength is tripled\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        const name = match[1].trim();
        if (
            cardTitle &&
            name.toLowerCase() !== cardTitle.toLowerCase() &&
            name.toLowerCase() !==
                cardTitle.replace(/^The\s+/i, '').toLowerCase()
        ) {
            continue;
        }
        const after = plain.slice(match.index + match[0].length).trim();
        if (/^and\b/i.test(after)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:overwhelm-x3`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'SET_OVERWHELM_FACTOR',
                    factor: 3,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * If you cannot spot a/N threat(s), Name|bearer is defender +N.
 * (Andúril King’s Blade…) — Name = Bearer must be …
 */
function parseIfCannotSpotThreatKeywordAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+|fierce)\\.?)';
    const re = new RegExp(
        `If you cannot spot\\s+(a|an|one|\\d+)\\s+threats?,\\s*([\\p{L}’'\\-]+(?:\\s+[\\p{L}’'\\-]+)?|bearer) is ${kwTail}`,
        'giu'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const rawCount = (match[1] || '').toLowerCase();
        const cannotSpot =
            rawCount === 'a' || rawCount === 'an' || rawCount === 'one'
                ? 1
                : parseInt(rawCount, 10);
        if (!Number.isFinite(cannotSpot) || cannotSpot <= 0) continue;
        const whoRaw = match[2].trim();
        let target: 'BEARER' | 'SELF' | null = null;
        if (/^bearer$/i.test(whoRaw)) {
            target = 'BEARER';
        } else {
            const bearerName = parseBearerMustBeName(text);
            if (
                bearerName &&
                whoRaw.toLowerCase() === bearerName.toLowerCase()
            ) {
                target = 'BEARER';
            } else {
                target = parseWhileStrengthWho(whoRaw, cardTitle);
            }
        }
        if (!target) continue;
        const grant = parseWhileKeywordGrant(match[3]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:if-no-threat-kw`,
            phases: [],
            trigger: { type: 'WHILE', cannotSpotThreats: cannotSpot },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target,
                },
            ],
            source: target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While bearer is in region N, bearer gains muster. »
 * « While bearer is in region N, each of your shire companions gains muster. »
 * « While bearer is in region N, each character gains muster. »
 * (Phial of Galadriel…)
 */
function parseWhileBearerInRegionMusterAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<symbol>([^<]+)<\/symbol>/gi, '$1 ')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const re =
        /While bearer is in region\s+([123]),\s*((?:bearer|each of your [\s\S]+?|each character))\s+gains?\s+muster\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(working)) !== null) {
        const region = parseInt(match[1], 10) as 1 | 2 | 3;
        if (region !== 1 && region !== 2 && region !== 3) continue;
        const whoRaw = stripAbilityMarkup(match[2]).replace(/\s+/g, ' ').trim();
        let target: 'BEARER' | string[][] | null = null;
        if (/^bearer$/i.test(whoRaw)) {
            target = 'BEARER';
        } else if (/^each character$/i.test(whoRaw)) {
            target = [['CHARACTER']];
        } else {
            const ofYour = whoRaw.match(/^each of your\s+(.+)$/i);
            if (!ofYour) continue;
            const filters = parseClassFilters(ofYour[1]);
            if (filters.length === 0) continue;
            target = [filters];
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearer-region-muster`,
            phases: [],
            trigger: { type: 'WHILE', inRegion: region },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: 'MUSTER',
                    target,
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While [Name|this] is in region N, [each other companion|each companion|he] is strength ±X. »
 * (Gandalf Leader of the Company 11S33…)
 * Refuse damage / discard / skirmishing / multi-clauses hors modèle.
 */
function parseWhileInRegionStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const refuse =
        /\b(damage|discard|response|wound|archery|cannot|except|skirmishing|assigned|fierce|and\s+while)\b/i;

    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<\/?symbol>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const re =
        /While\s+((?:this (?:minion|companion)|[A-ZÀ-ŸÉ][^,.]*?))\s+is in region\s+([123]),\s*((?:each other companion|each companion|this (?:minion|companion)|Bearer|him|her|he|she|it|[A-ZÀ-ŸÉ][^,.]*?))\s+is strength\s*([+-]\d+)/gi;

    let match: RegExpExecArray | null;
    while ((match = re.exec(working)) !== null) {
        if (refuse.test(match[0])) continue;

        const subjectRaw = stripAbilityMarkup(match[1]).trim();
        const title = (cardTitle || '').trim();
        const subjectOk =
            /^(this (?:minion|companion))$/i.test(subjectRaw) ||
            (title.length > 0 &&
                subjectRaw.toLowerCase() === title.toLowerCase());
        if (!subjectOk) continue;

        const region = parseInt(match[2], 10) as 1 | 2 | 3;
        if (region !== 1 && region !== 2 && region !== 3) continue;

        const whoRaw = stripAbilityMarkup(match[3]).trim();
        let target: 'SELF' | 'BEARER' | string[][] | null = null;
        let excludeSource = false;

        if (/^each other companion$/i.test(whoRaw)) {
            target = [['COMPANION']];
            excludeSource = true;
        } else if (/^each companion$/i.test(whoRaw)) {
            target = [['COMPANION']];
        } else {
            target = parseWhileStrengthWho(whoRaw, cardTitle);
        }
        if (!target) continue;

        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-region`,
            phases: [],
            trigger: { type: 'WHILE', inRegion: region },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                    ...(excludeSource ? { excludeSource: true } : {}),
                },
            ],
            source: target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * « X is strength +N for each card in the Free Peoples player's hand »
 * « For each card in your hand, this minion is strength +N »
 * « X is strength +N for each card in your hand »
 * (Man of Bree, Orc Trooper…)
 */
function parseForEachCardInHandStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const refuse =
        /\b(assigned|skirmishing|wound|title|twilight|archery|cannot|except|initiative|opponent|shadow)\b/i;

    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const push = (
        whoRaw: string,
        valueRaw: string,
        whose: 'OWNER' | 'FREE_PEOPLES',
        sentence: string
    ) => {
        if (refuse.test(sentence)) return;
        const who = parseWhileStrengthWho(whoRaw, cardTitle);
        if (!who) return;
        const value = parseInt(valueRaw, 10);
        if (!Number.isFinite(value) || value <= 0) return;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:for-each-hand`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                    perCardsInHand: { whose },
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    };

    let match: RegExpExecArray | null;

    // This X is strength +N for each card in the Free Peoples player's hand
    const fpHandRe =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for each card in the Free Peoples player's hand\.?/gi;
    while ((match = fpHandRe.exec(working)) !== null) {
        push(match[1], match[2], 'FREE_PEOPLES', match[0]);
    }

    // This X is strength +N for each card in your hand
    const yourHandTailRe =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for each card in your hand\.?/gi;
    while ((match = yourHandTailRe.exec(working)) !== null) {
        push(match[1], match[2], 'OWNER', match[0]);
    }

    // For each card in your hand, this minion is strength +N
    const yourHandLeadRe =
        /(?:^|[.!?]\s*)For each card in your hand,\s*((?:this (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+)\.?/gi;
    while ((match = yourHandLeadRe.exec(working)) !== null) {
        push(match[1], match[2], 'OWNER', match[0]);
    }

    return found;
}

/**
 * While you can spot [classe], each [classe] is strength ±N.
 * Cible classe (string[][]) — pas SELF/BEARER. Refuse skirmishing / of your / …
 */
function parseWhileSpotEachStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot ((?:a|an|\d+) [^,.]+), each ([^,]+?) is strength ([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/twilight tokens?/i.test(match[1])) continue;
        const spot = parseWhileSpotSubject(match[1]);
        if (!spot) continue;
        const eachTarget = parseWhileEachClass(match[2]);
        if (!eachTarget) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-each`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While you can spot a [culture] Wizard, each companion who has resistance
 * N or more is strength +1. » (G for Grand…)
 */
function parseWhileSpotEachResistanceStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot ((?:a|an|\d+) [^,.]+),\s*each\s+([^,]+?)\s+who has resistance\s+(\d+)\s+or more\s+is strength\s*([+\-–−]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/twilight tokens?/i.test(match[1])) continue;
        const spot = parseWhileSpotSubject(match[1]);
        if (!spot) continue;
        const eachTarget = parseWhileEachClass(match[2]);
        if (!eachTarget) continue;
        const minResistance = parseInt(match[3], 10);
        const value = parseInt(match[4].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(minResistance) || minResistance < 0) continue;
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-each-res`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: eachTarget,
                    minResistance,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « For each other unbound companion assigned to a skirmish, Merry is strength +N. »
 * (Merry Loyal Companion…)
 */
function parseForEachOtherUnboundAssignedStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:^|[.!?]\s*)For each other unbound companion assigned to a skirmish,\s*((?:this companion|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+)\.?/gi;
    const plain = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<\/?symbol>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        const whoRaw = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const title = (cardTitle || '').trim();
        let target: 'SELF' | null = null;
        if (/^this companion$/i.test(whoRaw)) target = 'SELF';
        else if (
            title &&
            whoRaw.toLowerCase() === title.toLowerCase()
        ) {
            target = 'SELF';
        }
        if (!target) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:per-other-unbound-assigned`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SELF',
                    perSpot: {
                        target: [['UNBOUND', 'COMPANION']],
                        assignedToSkirmish: true,
                        excludeSource: true,
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Each other companion is resistance +N. » (Sam Steadfast Friend…)
 */
function parseEachOtherCompanionResistanceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:^|[.!?]\s*)Each other companion is resistance\s*([+-]\d+)\.?/gi;
    const plain = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<\/?symbol>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        const value = parseInt(match[1], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-other-res`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'RESISTANCE',
                    value,
                    target: [['COMPANION']],
                    excludeSource: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While you can spot a Hobbit, each unbound companion is resistance +N. »
 * (Measure of Comfort…)
 */
function parseWhileSpotEachUnboundResistanceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot ((?:a|an|\d+) [^,.]+),\s*each unbound companion is resistance\s*([+\-–−]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const spot = parseWhileSpotSubject(match[1]);
        if (!spot) continue;
        const value = parseInt(match[2].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-unbound-res`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'RESISTANCE',
                    value,
                    target: [['UNBOUND', 'COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Each unbound companion (or ally) bearing a Shadow condition is strength -N. »
 * (Gríma Son of Galmód…)
 */
function parseEachUnboundBearingShadowConditionStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:^|[.!?]\s*)Each unbound companion \(or ally\) bearing a Shadow condition is strength\s*([+-]\d+)\.?/gi;
    const plain = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<\/?symbol>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        const value = parseInt(match[1], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:unbound-bearing-shadow-str`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [['UNBOUND', 'COMPANION'], ['ALLY']],
                    bearing: [['SHADOW', 'CONDITION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While you can spot a companion bearing an isengard condition, this minion is strength +N. »
 * (Rohirrim Traitor…)
 */
function parseWhileSpotCompanionBearingConditionStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot (?:a|an) companion bearing an? ((?:<symbol>[^<]+<\/symbol>|[A-Za-z-]+)) condition,\s*([^,]+?) is strength ([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const cultureFilters = parseClassFilters(match[1].trim());
        if (cultureFilters.length === 0) continue;
        const who = parseWhileStrengthWho(match[2], cardTitle);
        if (!who) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-bearing-cond`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [
                    {
                        count: 1,
                        target: [['COMPANION']],
                        bearing: [[...cultureFilters, 'CONDITION']],
                    },
                ],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot Name1 and Name2 and neither is exhausted, each is strength ±N.
 * (A Promise / Une Promesse — 2R112, 12R128.)
 * « each » = chacun des deux noms (pas une classe).
 */
function parseWhileSpotTwoNamedNeitherExhaustedEachStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot ([A-ZÀ-ŸÉ][^,.]*?) and ([A-ZÀ-ŸÉ][^,.]*?) and neither is exhausted, each is strength ([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name1 = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const name2 = stripAbilityMarkup(match[2]).replace(/\s+/g, ' ').trim();
        if (!name1 || !name2) continue;
        if (!isProperNameToken(name1.split(/\s+/)[0] || '')) continue;
        if (!isProperNameToken(name2.split(/\s+/)[0] || '')) continue;
        if (/\b(and|or|each|other|whose|bearing)\b/i.test(name1)) continue;
        if (/\b(and|or|each|other|whose|bearing)\b/i.test(name2)) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-two-named-neither-exhausted`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [
                    { count: 1, target: [[name1, 'NOT_EXHAUSTED']] },
                    { count: 1, target: [[name2, 'NOT_EXHAUSTED']] },
                ],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [[name1], [name2]],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each [classe] bearing a hand weapon|follower is vitality|resistance ±N.
 * Each unwounded [classe] is strength ±N.
 * (Little Golden Flower…)
 */
function parseEachBearingOrUnwoundedStatAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const bearingRe =
        /Each ([^,]+?) bearing (?:a |an )?(hand weapons?|followers?) is (vitality|resistance|strength) ([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = bearingRe.exec(text)) !== null) {
        const whoFilters = parseClassFilters(match[1]);
        if (whoFilters.length === 0) continue;
        const borneRaw = match[2].toLowerCase();
        let bearing: string[][];
        if (/^hand weapons?$/.test(borneRaw)) {
            bearing = [['HAND-WEAPON']];
        } else if (/^followers?$/.test(borneRaw)) {
            bearing = [['FOLLOWER']];
        } else {
            continue;
        }
        const stat = match[3].toUpperCase() as
            | 'VITALITY'
            | 'RESISTANCE'
            | 'STRENGTH';
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-bearing-stat`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat,
                    value,
                    target: [whoFilters],
                    bearing,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const unwoundedRe =
        /Each unwounded ([^,]+?) is strength ([+-]\d+)\./gi;
    while ((match = unwoundedRe.exec(text)) !== null) {
        const whoFilters = parseClassFilters(match[1]);
        if (whoFilters.length === 0) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-unwounded-str`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [['UNWOUNDED', ...whoFilters]],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * Wound bearer at the start of each fellowship phase.
 * (If bearer is the Ring-bearer, add a burden instead.)
 * (Blade Tip…)
 */
function parseWoundBearerStartOfFellowshipAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    // D’abord la forme complète (blessure ou fardeau si Porteur).
    const withBurden =
        /Wound bearer at the start of each fellowship phase\.\s*\(\s*If bearer is the Ring-bearer,\s*add a burden instead\.?\s*\)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = withBurden.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-fp-wound-bearer`,
            phases: [],
            trigger: { type: 'START_OF_FELLOWSHIP' },
            cost: [],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    target: 'BEARER',
                    burdenIfRingBearer: true,
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    if (found.length === 0) {
        const plain =
            /Wound bearer at the start of each fellowship phase\.?/gi;
        while ((match = plain.exec(text)) !== null) {
            found.push({
                id: `${cardId || 'ability'}:${found.length}:start-fp-wound-bearer`,
                phases: [],
                trigger: { type: 'START_OF_FELLOWSHIP' },
                cost: [],
                effects: [
                    {
                        type: 'WOUND',
                        count: 1,
                        target: 'BEARER',
                    },
                ],
                source: 'ATTACHMENT',
                text: stripAbilityMarkup(match[0]),
            });
        }
    }
    return found;
}

/**
 * Skirmish: Transfer this condition from your support area to a character
 * skirmishing a Nazgûl.
 * The Free Peoples player cannot use bearer's special abilities.
 * (Sauron's Gaze…)
 */
function parseTransferSelfSkirmishingWithAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Transfer this(?:\s+(?:condition|possession|card))?\s+from your support area to a character skirmishing (?:a |an )?([^.]+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1].toUpperCase();
        const filters = parseClassFilters(match[2]);
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:transfer-self-skirmishing-with`,
            phases: [phase],
            cost: [],
            effects: [
                {
                    type: 'TRANSFER_SELF',
                    from: ['SUPPORT'],
                    attachTo: 'SKIRMISHING_WITH',
                    skirmishingWith: [filters],
                    limitOnePerCharacter: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * The Free Peoples player cannot use bearer's special abilities.
 * (Sauron's Gaze…)
 */
function parseForbidBearerSpecialAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /The Free Peoples player cannot use bearer['\u2019]?s? special abilities\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:forbid-bearer-special`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'FORBID_SPECIAL_ABILITIES',
                    target: 'BEARER',
                    who: 'FREE_PEOPLE',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each minion skirmishing bearer loses all damage bonuses.
 * (Mithril-coat…)
 */
function parseMinionSkirmishingBearerLoseDamageAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each minion skirmishing bearer loses all damage bonuses\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:lose-damage-vs-bearer`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: 'DAMAGE',
                    target: [['MINION']],
                    suppress: true,
                    skirmishingBearerOfSource: true,
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Skirmish: Exert bearer to make each minion he is skirmishing lose fierce
 * and unable to gain fierce until the regroup phase.
 * (Mithril-coat…)
 */
function parseExertBearerSuppressSkirmishingFierceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Skirmish):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert bearer to make each minion (?:he|she|they|bearer) (?:is|are) skirmishing lose\s*(?:\*\*|<keyword>)?fierce(?:\*\*|<\/keyword>)?\s*and unable to gain\s*(?:\*\*|<keyword>)?fierce(?:\*\*|<\/keyword>)?\s*until the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:exert-suppress-fierce`,
            phases: ['SKIRMISH'],
            cost: [
                {
                    exert: [{ count: 1, target: 'BEARER' }],
                },
            ],
            effects: [
                {
                    type: 'SUPPRESS_KEYWORD',
                    keyword: 'FIERCE',
                    target: 'SKIRMISHING',
                    all: true,
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Skirmish: Discard this possession to transfer [Card Title] from your
 * support area or discard pile to a companion bearer is skirmishing.
 * (Morgul Blade…)
 */
function parseDiscardSelfTransferNamedToSkirmishingCompanionAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Discard this(?:\s+(?:possession|condition|card))?\s+to transfer ([A-ZÀ-ŸÉ][^,.]*?) from your support area or discard pile to a companion bearer is skirmishing\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1].toUpperCase();
        const cardTitle = stripAbilityMarkup(match[2]).replace(/\s+/g, ' ').trim();
        if (!cardTitle || !isProperNameToken(cardTitle.split(/\s+/)[0] || '')) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:discard-transfer-named-skirmish`,
            phases: [phase],
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'TRANSFER_NAMED_CARD',
                    cardTitle,
                    from: ['SUPPORT', 'DISCARD'],
                    attachTo: 'BEARER_SKIRMISHING_COMPANION',
                    limitOnePerCharacter: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/** « This weapon may be borne in addition to 1 other hand weapon. » */
export function parseAllowsExtraHandWeapon(text?: string): boolean {
    if (!text) return false;
    return /may be borne in addition to (?:a |an |one |\d+ )?other hand weapons?/i.test(
        text
    );
}

/**
 * While you can spot [classe], each [classe] is Damage +N | fierce.
 * Miroir force each — un seul mot-clé, pas d’and / other / archer.
 */
function parseWhileSpotEachKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+|fierce)\\.?)';
    const re = new RegExp(
        `While you can spot ((?:a|an|\\d+) [^,.]+), each ([^,]+?) is ${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/twilight tokens?/i.test(match[1])) continue;
        const spot = parseWhileSpotSubject(match[1]);
        if (!spot) continue;
        const eachTarget = parseWhileEachClass(match[2]);
        if (!eachTarget) continue;
        const grant = parseWhileKeywordGrant(match[3]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-each-kw`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/** Adversaire de « While skirmishing a … » — classe ou fierce minion. */
function parseWhileSkirmishingOpponent(raw: string): string[][] | null {
    const cleaned = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;
    if (
        /\b(and|or|each|other|whose|bearing|roaming|wounded|mounted|exhausted|non-hunter|hunter|except|from|to|may)\b/i.test(
            cleaned
        )
    ) {
        return null;
    }
    if (/^fierce minion$/i.test(cleaned)) {
        return [['FIERCE', 'MINION']];
    }
    const filters = parseClassFilters(cleaned);
    if (filters.length === 0) return null;
    return [filters];
}

/**
 * While skirmishing a [classe|fierce minion], [self] is strength ±N.
 */
function parseWhileSkirmishingStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While skirmishing (?:a|an) ([^,]+), ([^,]+?) is strength ([+-]\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const opponent = parseWhileSkirmishingOpponent(match[1]);
        if (!opponent) continue;
        let who = parseWhileStrengthWho(match[2], cardTitle);
        // Possession « Bearer must be Aragorn … Aragorn is strength +N » :
        // le titre n’est pas Aragorn → BEARER.
        if (!who) {
            const rawWho = stripAbilityMarkup(match[2]).replace(/\s+/g, ' ').trim();
            if (
                /^[A-ZÀ-ŸÉ]/.test(rawWho) &&
                !/\b(and|or|each|minion|companion|ally)\b/i.test(rawWho)
            ) {
                who = 'BEARER';
            }
        }
        if (!who) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-skirmish`,
            phases: [],
            trigger: {
                type: 'WHILE',
                skirmishing: { target: opponent },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While Legolas is at a battleground or forest site, he is strength +2
 * and resistance +2. »
 */
function parseWhileAtSiteStrengthAndResistanceAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const multiTerrain =
        '[\\w-]+(?:\\s*,\\s*[\\w-]+)*(?:\\s+or\\s+[\\w-]+)+';
    const whoTok = '(this minion|this companion|he|she|it)';
    const patterns: RegExp[] = [
        new RegExp(
            `While this (?:minion|companion) is at an? (${multiTerrain}) site,\\s*${whoTok}\\s+is strength ([+-]\\d+)\\s+and resistance ([+-]\\d+)\\.`,
            'gi'
        ),
        new RegExp(
            `While ([A-ZÀ-ŸÉ][^,]+?) is at an? (${multiTerrain}) site,\\s*${whoTok}\\s+is strength ([+-]\\d+)\\s+and resistance ([+-]\\d+)\\.`,
            'gi'
        ),
        new RegExp(
            `While this (?:minion|companion) is at an? ([^,]+?) site,\\s*${whoTok}\\s+is strength ([+-]\\d+)\\s+and resistance ([+-]\\d+)\\.`,
            'gi'
        ),
        new RegExp(
            `While ([A-ZÀ-ŸÉ][^,]+?) is at an? ([^,]+?) site,\\s*${whoTok}\\s+is strength ([+-]\\d+)\\s+and resistance ([+-]\\d+)\\.`,
            'gi'
        ),
    ];

    for (let pi = 0; pi < patterns.length; pi += 1) {
        const re = patterns[pi]!;
        let match: RegExpExecArray | null;
        while ((match = re.exec(text)) !== null) {
            let terrains: string[] = [];
            let strength: number;
            let resistance: number;

            if (pi === 0) {
                terrains = match[1]
                    .split(/,|\bor\b/i)
                    .map((t) => parseSiteLocationKeyword(t.trim()))
                    .filter((t): t is string => Boolean(t));
                if (terrains.length < 2) continue;
                strength = parseInt(match[3], 10);
                resistance = parseInt(match[4], 10);
            } else if (pi === 1) {
                const atName = stripAbilityMarkup(match[1])
                    .replace(/\s+/g, ' ')
                    .trim();
                const title = (cardTitle || '').trim();
                if (
                    !title ||
                    atName.toLowerCase() !== title.toLowerCase()
                ) {
                    continue;
                }
                terrains = match[2]
                    .split(/,|\bor\b/i)
                    .map((t) => parseSiteLocationKeyword(t.trim()))
                    .filter((t): t is string => Boolean(t));
                if (terrains.length < 2) continue;
                strength = parseInt(match[4], 10);
                resistance = parseInt(match[5], 10);
            } else if (pi === 2) {
                if (/\bor\b|,/i.test(match[1])) continue;
                const siteKw = parseSiteLocationKeyword(match[1]);
                if (!siteKw) continue;
                terrains = [siteKw];
                strength = parseInt(match[3], 10);
                resistance = parseInt(match[4], 10);
            } else {
                const atName = stripAbilityMarkup(match[1])
                    .replace(/\s+/g, ' ')
                    .trim();
                const title = (cardTitle || '').trim();
                if (
                    !title ||
                    atName.toLowerCase() !== title.toLowerCase()
                ) {
                    continue;
                }
                if (/\bor\b|,/i.test(match[2])) continue;
                const siteKw = parseSiteLocationKeyword(match[2]);
                if (!siteKw) continue;
                terrains = [siteKw];
                strength = parseInt(match[4], 10);
                resistance = parseInt(match[5], 10);
            }

            if (
                !Number.isFinite(strength) ||
                strength === 0 ||
                !Number.isFinite(resistance) ||
                resistance === 0
            ) {
                continue;
            }

            const trigger =
                terrains.length === 1
                    ? { type: 'WHILE' as const, atSiteKeyword: terrains[0] }
                    : { type: 'WHILE' as const, atSiteKeywords: terrains };

            found.push({
                id: `${cardId || 'ability'}:${found.length}:while-at-str-res`,
                phases: [],
                trigger,
                cost: [],
                effects: [
                    {
                        type: 'MODIFY_STAT',
                        stat: 'STRENGTH',
                        value: strength,
                        target: 'SELF',
                    },
                    {
                        type: 'MODIFY_STAT',
                        stat: 'RESISTANCE',
                        value: resistance,
                        target: 'SELF',
                    },
                ],
                source: 'SELF',
                text: stripAbilityMarkup(match[0]),
            });
        }
    }
    return found;
}

/**
 * « While you can spot another Elf, this companion has muster. »
 * (Elven Scout…)
 */
function parseWhileSpotAnotherHasKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+|fierce|archer|muster)\\.?)';
    const re = new RegExp(
        `While you can spot another\\s+([^,.]+?),\\s*(?:this companion|this minion|he|she|it)\\s+(?:has|gains)\\s+(?:an?\\s+)?${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const filters = parseClassFilters(match[1].trim());
        if (filters.length === 0) continue;
        const grant = parseWhileKeywordGrant(match[2]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-another-kw`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [
                    {
                        count: 1,
                        target: [filters],
                        excludeSource: true,
                    },
                ],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « While [Name|this minion] is at a forest or dwelling site, he is strength +2 and Fierce. »
 * (Úlairë Cantëa…) — force + mot-clé, terrains simples ou multi.
 */
function parseWhileAtSiteStrengthAndKeywordAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const multiTerrain =
        '[\\w-]+(?:\\s*,\\s*[\\w-]+)*(?:\\s+or\\s+[\\w-]+)+';
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+|fierce|archer|muster)\\.?)';
    const whoTok = '(this minion|this companion|he|she|it)';
    const patterns: RegExp[] = [
        new RegExp(
            `While this (?:minion|companion) is at an? ([^,]+?) site,\\s*${whoTok}\\s+is strength ([+-]\\d+)\\s+and\\s+${kwTail}`,
            'gi'
        ),
        new RegExp(
            `While ([A-ZÀ-ŸÉ][^,]+?) is at an? (${multiTerrain}) site,\\s*${whoTok}\\s+is strength ([+-]\\d+)\\s+and\\s+${kwTail}`,
            'gi'
        ),
        new RegExp(
            `While ([A-ZÀ-ŸÉ][^,]+?) is at an? ([^,]+?) site,\\s*${whoTok}\\s+is strength ([+-]\\d+)\\s+and\\s+${kwTail}`,
            'gi'
        ),
    ];

    for (let pi = 0; pi < patterns.length; pi += 1) {
        const re = patterns[pi]!;
        let match: RegExpExecArray | null;
        while ((match = re.exec(text)) !== null) {
            const sentence = match[0];
            let terrains: string[] = [];
            let value: number;
            let kwRaw: string;
            let selfOk = true;

            if (pi === 0) {
                const siteKw = parseSiteLocationKeyword(match[1]);
                if (!siteKw) continue;
                terrains = [siteKw];
                value = parseInt(match[3], 10);
                kwRaw = match[4];
            } else if (pi === 1) {
                const atName = stripAbilityMarkup(match[1])
                    .replace(/\s+/g, ' ')
                    .trim();
                const title = (cardTitle || '').trim();
                selfOk =
                    Boolean(title) &&
                    atName.toLowerCase() === title.toLowerCase();
                if (!selfOk) continue;
                terrains = match[2]
                    .split(/,|\bor\b/i)
                    .map((t) => parseSiteLocationKeyword(t.trim()))
                    .filter((t): t is string => Boolean(t));
                if (terrains.length < 2) continue;
                value = parseInt(match[4], 10);
                kwRaw = match[5];
            } else {
                const atName = stripAbilityMarkup(match[1])
                    .replace(/\s+/g, ' ')
                    .trim();
                const title = (cardTitle || '').trim();
                selfOk =
                    Boolean(title) &&
                    atName.toLowerCase() === title.toLowerCase();
                if (!selfOk) continue;
                // Éviter de re-matcher un multi-terrain déjà couvert.
                if (/\bor\b|,/i.test(match[2])) continue;
                const siteKw = parseSiteLocationKeyword(match[2]);
                if (!siteKw) continue;
                terrains = [siteKw];
                value = parseInt(match[4], 10);
                kwRaw = match[5];
            }

            if (!Number.isFinite(value) || value === 0) continue;
            const grant = parseWhileKeywordGrant(kwRaw);
            if (!grant) continue;

            const trigger =
                terrains.length === 1
                    ? { type: 'WHILE' as const, atSiteKeyword: terrains[0] }
                    : { type: 'WHILE' as const, atSiteKeywords: terrains };

            found.push({
                id: `${cardId || 'ability'}:${found.length}:while-at-str-kw`,
                phases: [],
                trigger,
                cost: [],
                effects: [
                    {
                        type: 'MODIFY_STAT',
                        stat: 'STRENGTH',
                        value,
                        target: 'SELF',
                    },
                    {
                        type: 'MODIFY_KEYWORD',
                        keyword: grant.keyword,
                        target: 'SELF',
                    },
                ],
                source: 'SELF',
                text: stripAbilityMarkup(sentence),
            });
        }
    }
    return found;
}

/**
 * While this minion is at a [terrain] site, it is strength +N and Damage +M.
 * (Feral Uruk…) — une seule clause combinée, pas de « or » / each.
 */
function parseWhileAtSiteStrengthAndDamageAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While this (?:minion|companion) is at an? ([^,]+?) site,\s*(?:it|he|she)\s+is strength \+(\d+)\s+and\s+(?:\*\*|<(?:keyword)>)?Damage\s*\+\s*(\d+)\.?(?:\*\*|<\/(?:keyword)>)?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        if (!siteKw) continue;
        const strength = parseInt(match[2], 10);
        const damage = parseInt(match[3], 10);
        if (
            !Number.isFinite(strength) ||
            strength <= 0 ||
            !Number.isFinite(damage) ||
            damage <= 0 ||
            damage > 4
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-str-damage`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: siteKw },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value: strength,
                    target: 'SELF',
                },
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: `DAMAGE +${damage}`,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While this minion is at a [terrain] site, it cannot take wounds.
 * (Invincible Uruk…)
 */
function parseWhileAtSiteForbidWoundsAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While this (?:minion|companion) is at an? ([^,]+?) site,\s*(?:it|he|she)\s+cannot take wounds\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        if (!siteKw) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-forbid-wounds`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: siteKw },
            cost: [],
            effects: [
                {
                    type: 'FORBID_WOUNDS',
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot N companions, each [classe] cannot take wounds.
 * (Invincible Uruk…)
 */
function parseWhileSpotCompanionsEachForbidWoundsAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot (\d+) companions?,\s*each ((?:<symbol>[^<]+<\/symbol>\s*)?[\w’'\-]+(?:\s+[\w’'\-]+)?)\s+cannot take wounds\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        const classRaw = match[2].trim();
        const classPlain = stripAbilityMarkup(classRaw)
            .replace(/\s+/g, ' ')
            .trim();
        if (
            /\b(and|or|another|other|all|who|whose|that|if|when|except|skirmishing)\b/i.test(
                classPlain
            )
        ) {
            continue;
        }
        const filters = parseClassFilters(classRaw);
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-companions-forbid-wounds`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count, target: [['COMPANION']] }],
            },
            cost: [],
            effects: [
                {
                    type: 'FORBID_WOUNDS',
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While this minion is skirmishing a character who has resistance N or less,
 * this minion is strength +X. (Overpowering Uruk…)
 */
function parseWhileSkirmishingResistanceStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While this minion is skirmishing (?:a|an) (?:Free Peoples )?character who has resistance (\d+) or less,\s*this minion is strength \+(\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const resistanceAtMost = parseInt(match[1], 10);
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(resistanceAtMost) || resistanceAtMost < 0) {
            continue;
        }
        if (!Number.isFinite(value) || value <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-skirmish-res-str`,
            phases: [],
            trigger: {
                type: 'WHILE',
                skirmishing: {
                    target: [['CHARACTER']],
                    resistanceAtMost,
                },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While this minion is skirmishing an exhausted companion, this minion is
 * strength +N (or +M if that companion has resistance K or less).
 * (Uruk Pikeman…) — le bonus or = 2ᵉ WHILE (delta) avec resistanceAtMost.
 */
function parseWhileSkirmishingExhaustedCompanionStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While this minion is skirmishing an exhausted companion,\s*this minion is strength \+(\d+)(?:\s*\(\s*or\s+\+(\d+)\s+if that companion has\s+resistance\s+(\d+)\s+or less\s*\))?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const base = parseInt(match[1], 10);
        if (!Number.isFinite(base) || base <= 0) continue;
        const clause = stripAbilityMarkup(match[0]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-skirmish-exhausted`,
            phases: [],
            trigger: {
                type: 'WHILE',
                skirmishing: { target: [['EXHAUSTED', 'COMPANION']] },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value: base,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: clause,
        });
        if (match[2] != null && match[3] != null) {
            const orValue = parseInt(match[2], 10);
            const resistanceAtMost = parseInt(match[3], 10);
            const delta = orValue - base;
            if (
                Number.isFinite(orValue) &&
                orValue > base &&
                Number.isFinite(resistanceAtMost) &&
                resistanceAtMost >= 0 &&
                delta > 0
            ) {
                found.push({
                    id: `${cardId || 'ability'}:${found.length}:while-skirmish-exhausted-res`,
                    phases: [],
                    trigger: {
                        type: 'WHILE',
                        skirmishing: {
                            target: [['EXHAUSTED', 'COMPANION']],
                            resistanceAtMost,
                        },
                    },
                    cost: [],
                    effects: [
                        {
                            type: 'MODIFY_STAT',
                            stat: 'STRENGTH',
                            value: delta,
                            target: 'SELF',
                        },
                    ],
                    source: 'SELF',
                    text: clause,
                });
            }
        }
    }
    return found;
}

/**
 * While this minion is skirmishing a character who has resistance N or less,
 * this minion is Damage +1. (Squad of Uruk-hai…)
 */
function parseWhileSkirmishingResistanceKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+)\\.?)';
    const re = new RegExp(
        `While this minion is skirmishing (?:a|an) (?:Free Peoples )?character who has resistance (\\d+) or less,\\s*this minion is\\s+${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const resistanceAtMost = parseInt(match[1], 10);
        if (!Number.isFinite(resistanceAtMost) || resistanceAtMost < 0) continue;
        const grant = parseWhileKeywordGrant(match[2]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-skirmish-res`,
            phases: [],
            trigger: {
                type: 'WHILE',
                skirmishing: {
                    target: [['CHARACTER']],
                    resistanceAtMost,
                },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot a mounted [classe], [classe] cannot take wounds
 * (except during skirmishes). (Line of Defense…)
 */
function parseWhileSpotMountedForbidWoundsAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot (?:a|an) mounted\s+([\s\S]+?),\s*([\s\S]+?)\s+cannot take wounds\s*\(\s*except during skirmishes?\s*\)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const spotPlain = stripAbilityMarkup(match[1])
            .replace(/\s+/g, ' ')
            .trim();
        const whoPlain = stripAbilityMarkup(match[2])
            .replace(/\s+/g, ' ')
            .trim();
        if (
            /\b(and|or|each|other|whose|bearing|except|from|to|may)\b/i.test(
                spotPlain
            ) ||
            /\b(and|or|each|other|whose|bearing|except|from|to|may)\b/i.test(
                whoPlain
            )
        ) {
            continue;
        }
        const spotFilters = parseClassFilters(match[1]);
        const whoFilters = parseClassFilters(match[2]);
        if (spotFilters.length === 0 || whoFilters.length === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-mounted-forbid-wounds`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [
                    {
                        count: 1,
                        target: [spotFilters],
                        bearing: [['MOUNT']],
                    },
                ],
            },
            cost: [],
            effects: [
                {
                    type: 'FORBID_WOUNDS',
                    target: [whoFilters],
                    exceptDuringSkirmishes: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While this minion is skirmishing a (Free Peoples) character who has
 * resistance N or less, this minion cannot take wounds. (Patrol of Uruk-hai…)
 */
function parseWhileSkirmishingResistanceForbidWoundsAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While this minion is skirmishing (?:a|an) (?:Free Peoples )?character who has resistance (\d+) or less,\s*this minion cannot take wounds\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const resistanceAtMost = parseInt(match[1], 10);
        if (!Number.isFinite(resistanceAtMost) || resistanceAtMost < 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-skirmish-res-forbid-wounds`,
            phases: [],
            trigger: {
                type: 'WHILE',
                skirmishing: {
                    target: [['CHARACTER']],
                    resistanceAtMost,
                },
            },
            cost: [],
            effects: [
                {
                    type: 'FORBID_WOUNDS',
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * A/Each character skirmishing this minion does not gain / loses all
 * strength bonuses from weapons. (Troop of Uruk-hai, Uruk-hai Troop…)
 * Refuse clauses avec « and loses all damage » (Mithril-coat).
 */
function parseSkirmishingSuppressWeaponStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:A|Each) characters? skirmishing this minion (?:does not gain|loses all) strength bonuses from weapons\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const after = text
            .slice(match.index + match[0].length)
            .replace(/^\s+/, '')
            .slice(0, 40);
        if (/^and\s+loses\s+all\s+damage/i.test(after)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:suppress-weapon-str`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'SUPPRESS_WEAPON_STRENGTH',
                    target: 'SKIRMISHING',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot N [culture] companions, minions skirmishing bearer
 * do not gain strength bonuses from possessions. (Radagast Tender of Beasts…)
 */
function parseWhileSpotSuppressPossessionStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot (\d+)\s+(<symbol>[^<]+<\/symbol>)\s+companions?,\s*minions skirmishing bearer do not gain strength bonuses from possessions\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        const culture = parseCultureTokenSpec(match[2]);
        if (
            !Number.isFinite(count) ||
            count < 1 ||
            !culture ||
            culture === 'FREE_PEOPLES' ||
            culture === 'ANY'
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:suppress-poss-str`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [
                    {
                        count,
                        target: [[culture, 'COMPANION']],
                    },
                ],
            },
            cost: [],
            effects: [
                {
                    type: 'SUPPRESS_POSSESSION_STRENGTH',
                    target: 'SKIRMISHING',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time Gollum or Sméagol is played, add a threat.
 */
function parseEachTimeNamedPlayedAddThreatsAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?)\s+or\s+([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?) is played,\s*add (a|an|one|\d+) threats?\./giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const a = match[1].trim();
        const b = match[2].trim();
        const threatCount = parseBurdenWord(match[3]);
        if (!threatCount) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-time-named-play`,
            phases: [],
            trigger: {
                type: 'YOU_PLAY',
                played: [[a], [b]],
            },
            cost: [],
            effects: [{ type: 'ADD_THREATS', count: threatCount }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Saruman (Lurker) : Each time a companion is killed, you may heal Name.
 */
function parseCompanionKilledHealAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time a companion is killed,\s*you may heal ([\p{L}’'\-]+)\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim();
        const title = (cardTitle || '').trim();
        if (
            title &&
            name.toLowerCase() !== title.toLowerCase() &&
            !/^(him|her|it|this)$/i.test(name)
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:dies-heal`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: {
                type: 'CHARACTER_DIES',
                target: [['COMPANION']],
            },
            cost: [],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time a [classe] is killed in a skirmish, you may make this
 * minion/companion strength +N until the regroup phase. (Howling Orc…)
 * `inSkirmish` : les morts d’archerie ne déclenchent pas.
 */
function parseKilledInSkirmishMakeSelfStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time an?\s+([\s\S]+?)\s+is killed in a skirmish,\s*you may make this (?:minion|companion) strength \+(\d+) until the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const filters = parseClassFilters(match[1].trim());
        if (filters.length === 0) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:dies-skirmish-str`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: {
                type: 'CHARACTER_DIES',
                target: [filters],
                inSkirmish: true,
            },
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SELF',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [another] [a classe] wins a skirmish, make this minion / bearer
 * strength +N until the regroup phase. (Rampaging Easterling, Lying in Wait…)
 * `another` → excludeSource : la source qui gagne elle-même ne se buff pas.
 */
function parseEachTimeWinsMakeSelfOrBearerStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time (another |a |an )?([\s\S]+?) wins a skirmish,\s*make (this minion|this companion|bearer) strength \+(\d+) until the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const another = Boolean(match[1] && /^another\s+$/i.test(match[1]));
        const classRaw = match[2].trim();
        const classPlain = stripAbilityMarkup(classRaw)
            .replace(/\s+/g, ' ')
            .trim();
        if (
            /^(this|bearer|he|she|it)\b/i.test(classPlain) ||
            /\b(and|or|each|who|whose|that|if|when|except|skirmishing)\b/i.test(
                classPlain
            )
        ) {
            continue;
        }
        const filters = parseClassFilters(classRaw);
        if (filters.length === 0) continue;
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value <= 0) continue;
        const makeTarget = match[3].toLowerCase();
        const onBearer = makeTarget === 'bearer';
        found.push({
            id: `${cardId || 'ability'}:${found.length}:wins-self-str`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: [filters],
                ...(another ? { excludeSource: true } : {}),
            },
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: onBearer ? 'BEARER' : 'SELF',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: onBearer ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Unferth : Each time the Free Peoples player assigns a companion or ally
 * to an [culture] Man, that companion or ally must exert.
 */
function parseWhenFpAssignsToExertAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time the Free Peoples player assigns a companion or ally to an\s+(<symbol>[^<]+<\/symbol>)\s+Man,\s*that companion or ally must exert\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const culture = parseCultureTokenSpec(match[1]);
        if (
            !culture ||
            culture === 'FREE_PEOPLES' ||
            culture === 'ANY'
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:fp-assign-exert`,
            phases: [],
            trigger: {
                type: 'WHEN_FP_ASSIGNS_TO',
                to: [[culture, 'MAN']],
            },
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time this minion is assigned to skirmish an exhausted companion,
 * it is fierce until the regroup phase. (Brutal Easterling…)
 */
function parseWhenAssignedToExhaustedCompanionFierceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time this minion is assigned to (?:a )?skirmish an exhausted companion,\s*it is\s+(?:\*\*|<(?:keyword)>)?fierce(?:\*\*|<\/(?:keyword)>)?\s+until the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-assigned-exhausted-fierce`,
            phases: [],
            trigger: {
                type: 'WHEN_ASSIGNED',
                by: 'FREE_PEOPLE',
                toExhaustedCompanion: true,
            },
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_KEYWORD',
                    keyword: 'FIERCE',
                    target: 'SELF',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time this minion / bearer is assigned to skirmish a companion
 * (who has resistance N or less), (you may) exert that companion.
 * (Mountain Orc, Mordor Scimitar…)
 */
/**
 * Regroup: Discard this minion from play (or exert this minion if the
 * fellowship’s next site is an underground site) and spot another X
 * to return that minion to your hand. (Orc Plains Runner…)
 */
function parseRegroupDiscardOrExertIfNextSiteReturnAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?Regroup:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Discard this minion from play \(or exert this minion if the fellowship[''\u2019]s next site is an? (\w+) site\) and spot another ([\s\S]+?) to return that minion to your hand\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        const filters = parseClassFilters(match[2].trim());
        if (!siteKw || filters.length === 0) continue;
        const spot = {
            count: 1,
            target: [filters],
            mode: 'DESIGNATION' as const,
            excludeSource: true,
        };
        const effect = {
            type: 'RETURN_TO_HAND',
            target: 'COST_TARGET',
        };
        found.push({
            id: `${cardId || 'ability'}:${found.length}:regroup-discard-spot-return`,
            phases: ['REGROUP'],
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                    spot: [spot],
                },
            ],
            effects: [effect],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
        found.push({
            id: `${cardId || 'ability'}:${found.length}:regroup-exert-spot-return`,
            phases: ['REGROUP'],
            requiresNextSiteKeyword: siteKw,
            cost: [
                {
                    exert: [{ count: 1, target: 'SELF' }],
                    spot: [spot],
                },
            ],
            effects: [effect],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

function parseWhenAssignedExertCompanionAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time (?:this minion|bearer) is assigned to skirmish a companion(?: who has resistance (\d+) or less)?, (you may )?exert that companion\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const maxRes = match[1] ? parseInt(match[1], 10) : undefined;
        if (match[1] && (!Number.isFinite(maxRes) || (maxRes as number) < 0)) {
            continue;
        }
        const optional = Boolean(match[2]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-assigned-exert-companion`,
            phases: [],
            trigger: {
                type: 'WHEN_ASSIGNED',
                ...(typeof maxRes === 'number'
                    ? { companionMaxResistance: maxRes }
                    : {}),
            },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: 'SKIRMISHING',
                },
            ],
            source: /bearer/i.test(match[0]) ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time this minion is assigned to a skirmish, if it is not at a plains
 * site, remove twilightN or discard this minion. (Wrathful Hillman…)
 */
function parseWhenAssignedNotAtSiteRemoveTwilightOrDiscardAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time this minion is assigned to a skirmish,\s*if it is not at a (\w+) site,\s*remove\s+(?:<symbol>)?twilight(\d+)(?:<\/symbol>)?\s+or discard this minion\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        const twilight = parseInt(match[2] || '', 10);
        if (!siteKw || !Number.isFinite(twilight) || twilight < 1) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-assigned-not-site-or-discard`,
            phases: [],
            trigger: { type: 'WHEN_ASSIGNED' },
            requiresNotAtSiteKeyword: siteKw,
            cost: [],
            effects: [
                {
                    type: 'CHOOSE_ONE',
                    title: 'CHOIX FORCÉ',
                    message:
                        'Retirer du crépuscule ou défausser ce séide ?',
                    options: [
                        {
                            label: `Retirer <symbol>twilight${twilight}</symbol>`,
                            effects: [
                                {
                                    type: 'REMOVE_TWILIGHT',
                                    count: twilight,
                                },
                            ],
                        },
                        {
                            label: 'Défausser ce séide',
                            effects: [
                                {
                                    type: 'DISCARD',
                                    count: 1,
                                    target: 'SELF',
                                },
                            ],
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * When you play this minion, you may play an [orc] weapon from your discard
 * pile on your [orc] Orc. (Scavenging Goblins…)
 * Aussi : play a [culture] possession from discard on your [filtre].
 */
function parseWhenPlayedPlayFromDiscardOnHostAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When you play this(?:\s+(?:minion|companion|possession|condition|ally))?, you may play (?:a|an)\s+([\s\S]+?)\s+from your discard pile on your\s+([\s\S]+?)\.?\s*$/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const playedFilters = parseClassFilters(match[1].trim());
        const hostFilters = parseClassFilters(match[2].trim());
        if (playedFilters.length === 0 || hostFilters.length === 0) continue;
        if (
            /\b(and|or|each|may)\b/i.test(
                stripAbilityMarkup(`${match[1]} ${match[2]}`)
            )
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-play-discard-on-host`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [playedFilters],
                    attachTo: [hostFilters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * When you play this minion, you may exert it to make it fierce until the
 * regroup phase. (Raging Dunlending…)
 */
function parseWhenPlayedExertSelfFierceUntilRegroupAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When you play this(?:\s+minion)?,\s*you may exert (?:it|him|her|this minion)\s+to make (?:it|him|her|this minion)\s+(?:\*\*|<(?:keyword)>)?fierce(?:\*\*|<\/(?:keyword)>)?\s+until the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-exert-fierce`,
            phases: [],
            optional: true,
            trigger: { type: 'WHEN_PLAYED' },
            cost: [
                {
                    exert: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_KEYWORD',
                    keyword: 'FIERCE',
                    target: 'SELF',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * To assign Gollum to a skirmish, the Free Peoples player must make Gollum
 * strength +3 until the regroup phase or add a burden.
 * (Mad Thing…) — +3 auto à l’affectation FP (choix fardeau non exposé).
 */
function parseToAssignFpMustMakeStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /To assign ([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?)\s+to a skirmish,\s*the Free Peoples player must make (?:him|her|it|\1)\s+strength\s*\+\s*(\d+)\s+until the regroup phase(?:\s+or add a burdens?)?\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim();
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        const title = (cardTitle || '').trim();
        if (
            title &&
            name.toLowerCase() !== title.toLowerCase() &&
            !/^this\b/i.test(name)
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-assigned-str`,
            phases: [],
            trigger: { type: 'WHEN_ASSIGNED', by: 'FREE_PEOPLE' },
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SELF',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: Remove twilightN to play a CLASS from your discard pile.
 * (Army of Haradrim…) — sans exert (variante Uruk Captain ci-dessous).
 */
function parseRemoveTwilightPlayFromDiscardAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const re = new RegExp(
        `${phaseTok}\\s*Remove\\s+<symbol>twilight(\\d+)<\\/symbol>\\s+to play\\s+(?:a|an)\\s+(.+?)\\s+from your discard pile\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        const twilight = parseInt(match[2] || '', 10);
        if (!phase || !Number.isFinite(twilight) || twilight <= 0) continue;
        // « and exert » → autre fragment.
        if (/\band\s+exert\b/i.test(match[0])) continue;
        const filters = parseClassFilters(match[3].trim());
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:twilight-play-discard`,
            phases: [phase],
            cost: [{ removeTwilight: twilight }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: Remove a/N threat(s) to play a CLASS from your discard pile.
 * (Seasoned Leader / Gorgoroth Agitator…) — sans stacked / roaming penalty.
 */
function parseRemoveThreatPlayFromDiscardAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const re = new RegExp(
        `${phaseTok}\\s*Remove\\s+(a|an|one|\\d+)\\s+threats?\\s+to play\\s+(?:a|an)\\s+(.+?)\\s+from your discard pile\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        if (!phase) continue;
        // Variantes hors scope (stacked, roaming, and…).
        if (/\b(stacked|roaming|and\s+exert|without)\b/i.test(match[0])) {
            continue;
        }
        const rawCount = (match[2] || '').toLowerCase();
        const threats =
            rawCount === 'a' || rawCount === 'an' || rawCount === 'one'
                ? 1
                : parseInt(rawCount, 10);
        if (!Number.isFinite(threats) || threats <= 0) continue;
        const filters = parseClassFilters(match[3].trim());
        if (filters.length === 0) continue;
        if (/\b(and|or|each|may)\b/i.test(stripAbilityMarkup(match[3]))) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:threat-play-discard`,
            phases: [phase],
            cost: [{ removeThreats: threats }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: Remove twilightN and exert X to play a CLASS from your discard pile.
 * (Uruk Captain…)
 */
function parseRemoveTwilightExertPlayFromDiscardAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const re = new RegExp(
        `${phaseTok}\\s*Remove\\s+<symbol>twilight(\\d+)<\\/symbol>\\s+and\\s+exert\\s+(.+?)\\s+to play\\s+(?:a|an)\\s+(.+?)\\s+from your discard pile\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        const twilight = parseInt(match[2] || '', 10);
        if (!phase || !Number.isFinite(twilight) || twilight <= 0) continue;
        const subject = parseExertSubject(
            match[3].trim(),
            cardTitle,
            text
        );
        if (!subject) continue;
        // Coût : SELF / BEARER seulement (pas de désignation d’exert).
        if (subject.target !== 'SELF' && subject.target !== 'BEARER') {
            continue;
        }
        const filters = parseClassFilters(match[4].trim());
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:twilight-exert-play-discard`,
            phases: [phase],
            cost: [
                {
                    removeTwilight: twilight,
                    exert: [exertSelectorFromSubject(subject)],
                },
            ],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Cibles « a men condition or men possession » / « a rohan skirmish event ».
 * Garde les `<symbol>` : parseClassFilters distingue culture MEN vs race MAN.
 */
function parsePlayFromZoneTargets(raw: string): string[][] | null {
    const plain = raw.replace(/\s+/g, ' ').trim();
    if (!plain) return null;
    const withArticle = /^(a|an)\s+/i.test(plain) ? plain : `a ${plain}`;
    const orTargets = parseArticleOrFilters(withArticle);
    if (orTargets && orTargets.length > 0) return orTargets;
    const filters = parseClassFilters(plain.replace(/^(a|an)\s+/i, ''));
    if (filters.length === 0) return null;
    return [filters];
}

/**
 * Phase: Exert X to play a CLASS from your draw deck.
 * (The Mouth of Sauron…)
 * Variante : If Name is in a skirmish, exert him to play… (Léofric…).
 */
function parseExertPlayFromDrawDeckAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';

    const ifInSkirmishRe = new RegExp(
        `${phaseTok}\\s*If\\s+(.+?)\\s+is in a skirmish,\\s*exert\\s+(?:him|her|it)\\s+to play\\s+(?:a|an)\\s+(.+?)\\s+from your draw deck\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = ifInSkirmishRe.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        if (!phase) continue;
        const whoRaw = stripAbilityMarkup(match[2]).replace(/\s+/g, ' ').trim();
        const title = (cardTitle || '').trim();
        if (
            !title ||
            whoRaw.toLowerCase() !== title.toLowerCase()
        ) {
            continue;
        }
        const targets = parsePlayFromZoneTargets(match[3]);
        if (!targets) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:exert-play-deck-if-skirmish`,
            phases: [phase],
            requiresAssigned: true,
            cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DECK',
                    target: targets,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const classRe = new RegExp(
        `${phaseTok}\\s*Exert\\s+(.+?)\\s+to play\\s+(?:a|an)\\s+(.+?)\\s+from your draw deck\\.`,
        'gi'
    );
    while ((match = classRe.exec(text)) !== null) {
        // Déjà couvert par la variante « If … is in a skirmish ».
        if (/\bis in a skirmish\b/i.test(match[0])) continue;
        const phase = match[1]?.toUpperCase();
        if (!phase) continue;
        const subject = parseExertSubject(match[2].trim(), cardTitle, text);
        if (!subject) continue;
        if (subject.target !== 'SELF' && subject.target !== 'BEARER') {
            continue;
        }
        const targets = parsePlayFromZoneTargets(match[3]);
        if (!targets) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:exert-play-deck`,
            phases: [phase],
            cost: [{ exert: [exertSelectorFromSubject(subject)] }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DECK',
                    target: targets,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * Phase: Exert X to play [named | a class] from your discard pile.
 * Optional « Its twilight cost is -N. » (A Fell Voice… / Saruman Staff…).
 */
function parseExertPlayFromDiscardAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    // Sixth Level : « … discard pile (limit 1). » — limit avant le point.
    const limitTok = '(?:\\s*\\(limit\\s+(\\d+)\\))?';
    const reduceTok =
        '(?:\\s*Its twilight cost is\\s*-\\s*(\\d+)\\.)?';
    const classRe = new RegExp(
        `${phaseTok}\\s*Exert\\s+(.+?)\\s+to play\\s+(?:a|an)\\s+(.+?)\\s+from your discard pile${limitTok}\\.${reduceTok}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = classRe.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        if (!phase) continue;
        const subject = parseExertSubject(match[2].trim(), cardTitle, text);
        if (!subject) continue;
        const filters = parseClassFilters(match[3].trim());
        if (filters.length === 0) continue;
        const limitRaw = match[4] ? parseInt(match[4], 10) : 0;
        if (match[4] && (!Number.isFinite(limitRaw) || limitRaw <= 0)) continue;
        const reduce = match[5] ? parseInt(match[5], 10) : 0;
        if (match[5] && (!Number.isFinite(reduce) || reduce <= 0)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:exert-play-discard`,
            phases: [phase],
            cost: [{ exert: [exertSelectorFromSubject(subject)] }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [filters],
                    ...(reduce > 0 ? { twilightReduce: reduce } : {}),
                },
            ],
            ...(limitRaw > 0 ? { limitPerPhase: limitRaw } : {}),
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const nameTok =
        "([A-ZÀ-Ÿ][\\p{L}’'\\-]*(?:\\s+[A-ZÀ-Ÿ][\\p{L}’'\\-]*)*)";
    const namedRe = new RegExp(
        `${phaseTok}\\s*Exert\\s+(.+?)\\s+to play\\s+${nameTok}\\s+from your discard pile${limitTok}\\.${reduceTok}`,
        'giu'
    );
    while ((match = namedRe.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        if (!phase) continue;
        const subject = parseExertSubject(match[2].trim(), cardTitle, text);
        if (!subject) continue;
        const name = (match[3] || '').trim().replace(/[’']/g, "'");
        if (!name || !isProperNameToken(name.split(/\s+/)[0] || '')) continue;
        // Éviter de re-matcher les clauses « a/an … » déjà prises.
        if (/^(a|an)$/i.test(name.split(/\s+/)[0] || '')) continue;
        const limitRaw = match[4] ? parseInt(match[4], 10) : 0;
        if (match[4] && (!Number.isFinite(limitRaw) || limitRaw <= 0)) continue;
        const reduce = match[5] ? parseInt(match[5], 10) : 0;
        if (match[5] && (!Number.isFinite(reduce) || reduce <= 0)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:exert-play-named-discard`,
            phases: [phase],
            cost: [{ exert: [exertSelectorFromSubject(subject)] }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [[name]],
                    ...(reduce > 0 ? { twilightReduce: reduce } : {}),
                },
            ],
            ...(limitRaw > 0 ? { limitPerPhase: limitRaw } : {}),
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Maneuver: Make the first sentence of Name's game text not apply until regroup.
 * (Saruman's Staff… — restrictions d’affectation / archerie.)
 */
function parseSuppressPlayRestrictionsAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?Maneuver:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Make the first sentence of ([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?)['’]s game text not apply until the regroup phase\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim();
        if (!name || !isProperNameToken(name.split(/\s+/)[0] || '')) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:suppress-play-restrictions`,
            phases: ['MANEUVER'],
            cost: [],
            effects: [
                {
                    type: 'SUPPRESS_CHARACTER_PLAY_RESTRICTIONS',
                    target: 'BEARER',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each [classe] is strength +N and damage +M. (Throne of Isengard…)
 */
function parseWhileEachStrengthAndDamageAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    // Pas de [.\\n] dans la classe : sinon « Each time … Each Wizard is strength »
    // avale toute la phrase précédente.
    const re =
        /Each\s+([^.\n]+?)\s+is strength\s*([+-]\d+)\s+and\s+(?:\*\*|<keyword>)?damage\s*\+\s*(\d+)\.?(?:\*\*|<\/keyword>)?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const eachTarget = parseWhileEachClass(match[1]);
        if (!eachTarget) continue;
        const strength = parseInt(match[2], 10);
        const damage = parseInt(match[3], 10);
        if (!Number.isFinite(strength) || strength === 0) continue;
        if (!Number.isFinite(damage) || damage <= 0 || damage > 4) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-each-str-damage`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value: strength,
                    target: eachTarget,
                },
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: `DAMAGE +${damage}`,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: Spot N burdens and exert X twice to exhaust a companion
 * (except the Ring-bearer). (Orthanc Berserker…)
 */
function parseSpotBurdensExertExhaustCompanionAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const re = new RegExp(
        `${phaseTok}\\s*Spot\\s+(\\d+)\\s+burdens?\\s+and\\s+exert\\s+(.+?)\\s+to exhaust\\s+(?:a|an)\\s+companion\\s*\\(\\s*except the Ring-bearer\\s*\\)\\.?`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        const burdens = parseInt(match[2] || '', 10);
        if (!phase || !Number.isFinite(burdens) || burdens <= 0) continue;
        const subject = parseExertSubject(
            match[3].trim(),
            cardTitle,
            text
        );
        if (!subject) continue;
        if (subject.target !== 'SELF' && subject.target !== 'BEARER') {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:spot-burdens-exhaust`,
            phases: [phase],
            cost: [
                {
                    spotBurdens: burdens,
                    exert: [exertSelectorFromSubject(subject)],
                },
            ],
            effects: [
                {
                    type: 'EXHAUST',
                    target: [['COMPANION']],
                    excludeRingBearer: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: Add a burden to play Named from your discard pile.
 * (Frodo Master of the Precious…) Nom propre uniquement — pas « a Man ».
 */
function parseAddBurdenPlayNamedFromDiscardAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const nameTok =
        '([A-ZÀ-Ÿ][a-zà-ÿéèêëàâäùûüôöîïç\'’-]+)';
    const re = new RegExp(
        `${phaseTok}\\s*Add\\s+(a|an|one|\\d+)\\s+burdens?\\s+to play\\s+${nameTok}\\s+from your discard pile\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        const burdens = parseBurdenWord(match[2] || '');
        const name = (match[3] || '').trim();
        if (!phase || !burdens || !name || !isProperNameToken(name)) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:burden-play-discard`,
            phases: [phase],
            cost: [{ addBurdens: burdens }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [[name]],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Any site N is a mountain/forest/… »
 * (Final Strike…) Passif While → GRANT_SITE_KEYWORD.
 */
function parseAnySiteIsKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Any site\s+(\d+)\s+is\s+(?:a\s+|an\s+)?(?:\*\*)?(?:<keyword>)?([A-Za-z][A-Za-z-]*)\.?(?:\*\*)?(?:<\/keyword>)?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteNumber = parseInt(match[1] || '', 10);
        const rawKw = (match[2] || '').trim().toUpperCase();
        if (
            !Number.isFinite(siteNumber) ||
            siteNumber < 1 ||
            siteNumber > 9 ||
            !VALID_KEYWORDS.has(rawKw)
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:any-site-keyword`,
            phases: [],
            cost: [],
            trigger: { type: 'WHILE' },
            effects: [
                {
                    type: 'GRANT_SITE_KEYWORD',
                    keyword: rawKw,
                    siteNumber,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Response: If the Free Peoples player uses a maneuver or archery special
 * ability, exert Named to cancel its effect. (Final Strike…)
 */
function parseCancelFpManeuverOrArcheryAbilityResponses(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const nameTok =
        '([A-ZÀ-Ÿ][a-zà-ÿéèêëàâäùûüôöîïç\'’-]+)';
    const re = new RegExp(
        `(?:\\*\\*|<(?:keyword)>)Response:?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?\\s*If the Free Peoples player uses a maneuver or archery special ability,\\s*exert\\s+${nameTok}\\s+to cancel its effect\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = (match[1] || '').trim();
        if (!name || !isProperNameToken(name)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:cancel-fp-maneuver-archery`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'ABOUT_TO_USE_ABILITY',
                usedBy: 'FREE_PEOPLE',
                abilityPhases: ['MANEUVER', 'ARCHERY'],
            },
            cost: [
                {
                    exert: [{ count: 1, target: [[name]] }],
                },
            ],
            effects: [{ type: 'CANCEL_ABILITY_EFFECT' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Response: If the Ring-bearer puts on The One Ring, exert this minion.
 * Discard a card from the top of your draw deck for each Isengard minion
 * you spot. Add a burden for each Shadow card discarded in this way.
 * (Uruk Spy…)
 */
function parsePutsOnRingDiscardPerIsengardResponses(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)Response:?(?:\s*<\/(?:keyword)>)?(?:\*\*)?\s*If the Ring-bearer puts on The One Ring,\s*exert this minion\.\s*Discard a card from the top of your draw deck for each\s*(?:<symbol>)?isengard(?:<\/symbol>)?\s*minion you spot\.\s*Add a burden for each Shadow card discarded in this way\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:puts-on-ring-discard`,
            phases: ['RESPONSE'],
            trigger: { type: 'PUTS_ON_THE_ONE_RING' },
            cost: [
                {
                    exert: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'DISCARD_TOP_OF_DECK',
                    count: 1,
                    whose: 'OWNER',
                    perSpot: { target: [['ISENGARD', 'MINION']] },
                    addBurdenPerShadowDiscarded: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Response: If a special ability of a companion who has resistance N or less
 * is used, exert this minion to cancel its effect. (Brawling Uruk…)
 */
function parseCancelCompanionResistanceAbilityResponses(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)Response:?(?:\s*<\/(?:keyword)>)?(?:\*\*)?\s*If a special ability of a companion who has resistance (\d+) or less is used,\s*exert this minion to cancel its effect\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const maxRes = parseInt(match[1] || '', 10);
        if (!Number.isFinite(maxRes) || maxRes < 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:cancel-companion-res`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'ABOUT_TO_USE_ABILITY',
                sourceTarget: [['COMPANION']],
                resistanceAtMost: maxRes,
            },
            cost: [
                {
                    exert: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [{ type: 'CANCEL_ABILITY_EFFECT' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: If the fellowship is at any site N, play Named from your discard pile.
 * (Final Strike…)
 */
function parseAtSitePlayNamedFromDiscardAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const nameTok =
        '([A-ZÀ-Ÿ][a-zà-ÿéèêëàâäùûüôöîïç\'’-]+)';
    const re = new RegExp(
        `${phaseTok}\\s*If the fellowship is at any site\\s+(\\d+)\\s*,\\s*play\\s+${nameTok}\\s+from your discard pile\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        const siteNumber = parseInt(match[2] || '', 10);
        const name = (match[3] || '').trim();
        if (
            !phase ||
            !Number.isFinite(siteNumber) ||
            siteNumber < 1 ||
            siteNumber > 9 ||
            !name ||
            !isProperNameToken(name)
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:at-site-play-discard`,
            phases: [phase],
            cost: [],
            requiresAtSiteNumber: siteNumber,
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [[name]],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: Add a threat or discard this artifact to remove twilightN or draw a card.
 * (Seeing Stone of Orthanc…) Deux capacités : un coût chacun, même choix d’effet.
 */
function parseAddThreatOrDiscardSelfThenChooseAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const re = new RegExp(
        `${phaseTok}\\s*Add\\s+(a|an|one|\\d+)\\s+threats?\\s+or discard this(?:\\s+(?:artifact|possession|condition|card))?\\s+to\\s+remove\\s+(?:<symbol>)?twilight(\\d+)(?:</symbol>)?\\s+or draw a card`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1]?.toUpperCase();
        const threats = parseBurdenWord(match[2] || '');
        const twilight = parseInt(match[3] || '', 10);
        if (!phase || !threats || !Number.isFinite(twilight) || twilight < 0) {
            continue;
        }
        const choose = {
            type: 'CHOOSE_ONE',
            title: 'CHOISISSEZ',
            message: 'Choisissez un effet.',
            options: [
                {
                    label: `Retirer <symbol>twilight${twilight}</symbol>`,
                    effects: [{ type: 'REMOVE_TWILIGHT', count: twilight }],
                },
                {
                    label: 'Piocher une carte',
                    effects: [{ type: 'DRAW', count: 1 }],
                },
            ],
        };
        const clause = stripAbilityMarkup(match[0]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:threat-choose`,
            phases: [phase],
            cost: [{ addThreats: threats }],
            effects: [choose],
            source: 'SELF',
            text: clause,
        });
        found.push({
            id: `${cardId || 'ability'}:${found.length}:discard-choose`,
            phases: [phase],
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [choose],
            source: 'SELF',
            text: clause,
        });
    }
    return found;
}

/**
 * Fellowship or Regroup: Play a Wizard (even if another copy of that Wizard
 * is in your dead pile). (Sent Back…)
 */
function parsePlayFromHandDespiteDeadPileAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const re = new RegExp(
        `${phaseTok}\\s+or\\s+${phaseTok}\\s*Play an?\\s+(.+?)\\s+\\(even if another copy of that \\3 is in your dead pile\\)`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phases = [match[1], match[2]]
            .filter(Boolean)
            .map((p) => p!.toUpperCase());
        const filters = parseClassFilters(match[3] || '');
        if (phases.length === 0 || filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:play-hand-dead`,
            phases,
            cost: [],
            effects: [
                {
                    type: 'PLAY_FROM_HAND',
                    target: [filters],
                    ignoreDeadPile: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Skirmish: Discard this condition to discard each minion skirmishing a Wizard.
 * Place that Wizard in your dead pile.
 * (Sent Back…)
 */
function parseDiscardSelfDiscardMinionsSkirmishingThenDeadPileAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Discard this(?:\s+(?:condition|possession|card))?\s+to discard each minion skirmishing an?\s+([\w’'\-]+(?:\s+[\w’'\-]+)?)\.\s*Place that \2 in your dead pile\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1].toUpperCase();
        const classFilters = parseClassFilters(match[2]);
        if (classFilters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:discard-skirmish-dead`,
            phases: [phase],
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'DISCARD_ALL',
                    target: [['MINION']],
                    skirmishingWith: [classFilters],
                    thenDeadPileMatching: [classFilters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Regroup: Discard this condition to return Gollum to his owner's hand.
 */
function parseDiscardSelfReturnToHandAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Discard this(?:\s+(?:condition|possession|card))?\s+to return ([\w’'\-]+(?:\s+[\w’'\-]+)?) to (?:his|her|its|their) owner[''\u2019]?s hand\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1].toUpperCase();
        const name = match[2].trim();
        if (!name) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:return-hand`,
            phases: [phase],
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'RETURN_TO_HAND',
                    target: [[name]],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Skirmish: Spot Gollum and discard 3 cards from hand to wound a companion
 * Gollum is skirmishing once (or twice if that companion is a shire companion).
 */
function parseSpotDiscardWoundSkirmishingAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?Skirmish:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Spot ([\w’'\-]+(?:\s+[\w’'\-]+)?)\s+and discard (\d+|a|one|two|three)\s+cards? from hand to wound a companion \1 is skirmishing once(?:\s*\(or twice if that companion is an? (<symbol>[^<]+<\/symbol>)\s+companion\))?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim();
        const discardCount = parseBurdenWord(match[2]);
        if (!discardCount || !name) continue;
        const culture = match[3]
            ? parseCultureTokenSpec(match[3])
            : undefined;
        const woundEffect: Record<string, unknown> = {
            type: 'WOUND',
            count: 1,
            target: 'SKIRMISHING',
            involving: [[name]],
        };
        if (culture && typeof culture === 'string') {
            woundEffect.countIfCulture = { culture, count: 2 };
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:spot-discard-wound`,
            phases: ['SKIRMISH'],
            cost: [
                {
                    spot: [{ count: 1, target: [[name]] }],
                    discardFromHand: discardCount,
                },
            ],
            effects: [woundEffect],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * When you play Shelob, if you can spot Gollum, you may spot a companion.
 * That companion cannot be assigned to a skirmish until the end of the turn.
 */
function parseWhenPlayedForbidAssignAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When you play ([\w’'\-]+(?:\s+[\w’'\-]+)?),\s*if you can spot ([\w’'\-]+(?:\s+[\w’'\-]+)?),\s*you may spot a companion\.\s*That companion cannot be assigned to a skirmish until the end of the turn\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const spotName = match[2].trim();
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-forbid-assign`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [
                {
                    spot: [{ count: 1, target: [[spotName]] }],
                },
            ],
            effects: [
                {
                    type: 'FORBID_ASSIGN',
                    target: [['COMPANION']],
                    expiresAtPhase: 'TURN_END',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Assignment: Exert X to assign it / an isengard minion to …
 * That companion may exert to prevent this.
 */
function parseAssignmentForceAssignAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const normalized = text.replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ');
    // Exert Self to assign it to an unbound companion.
    const selfRe =
        /(?:\*\*|<(?:keyword)>)?Assignment:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert ([\s\S]+?) to assign it to an unbound companion\.\s*That companion may exert to prevent this\./gi;
    let match: RegExpExecArray | null;
    while ((match = selfRe.exec(normalized)) !== null) {
        const subject = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!subject || subject.target !== 'SELF') continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:force-assign-self`,
            phases: ['ASSIGNMENT'],
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: 'SELF',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'FORCE_ASSIGN',
                    minion: 'SELF',
                    companion: [['UNBOUND', 'COMPANION']],
                    fpMayPrevent: { exert: true },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Exert Self to assign an isengard minion to a companion (except the Ring-bearer).
    // Coût = exert + spot désigné (le séide) ; effet = compagnon.
    const otherRe =
        /(?:\*\*|<(?:keyword)>)?Assignment:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert ([\s\S]+?) to assign an (<symbol>[^<]+<\/symbol>)\s+minion to a companion\s*\(except the Ring-bearer\)\.\s*That companion may exert to prevent this\./gi;
    while ((match = otherRe.exec(normalized)) !== null) {
        const subject = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!subject || subject.target !== 'SELF') continue;
        const culture = parseCultureTokenSpec(match[2]);
        if (!culture || typeof culture !== 'string') continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:force-assign-other`,
            phases: ['ASSIGNMENT'],
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: 'SELF',
                        },
                    ],
                    spot: [
                        {
                            count: 1,
                            target: [[culture, 'MINION']],
                            mode: 'DESIGNATION',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'FORCE_ASSIGN',
                    minion: 'COST_TARGET',
                    companion: [['COMPANION']],
                    excludeRingBearer: true,
                    fpMayPrevent: { exert: true },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Spot N companions to assign this minion to the Ring-bearer.
    // FP may discard an unbound companion to prevent. (Southron Commander…)
    const spotAssignRbRe =
        /(?:\*\*|<(?:keyword)>)?Assignment:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Spot\s+(\d+)\s+companions?\s+to assign this minion to the Ring[\u2013\u2014\-]?bearer\.\s*The Free Peoples player may discard an unbound companion to prevent this\.?/gi;
    while ((match = spotAssignRbRe.exec(normalized)) !== null) {
        const n = parseInt(match[1], 10);
        if (!Number.isFinite(n) || n <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:force-assign-rb-spot`,
            phases: ['ASSIGNMENT'],
            cost: [
                {
                    spot: [
                        {
                            count: n,
                            target: [['COMPANION']],
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'FORCE_ASSIGN',
                    minion: 'SELF',
                    companion: [['RING-BEARER']],
                    fpMayPrevent: { discardUnboundCompanion: true },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Desertion : Assign an [culture] minion with less strength than bearer
    // to skirmish bearer. Discard this condition.
    const desertionRe =
        /(?:\*\*|<(?:keyword)>)?Assignment:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Assign an (<symbol>[^<]+<\/symbol>)\s+minion with less strength than bearer to skirmish bearer\.\s*Discard this condition\.?/gi;
    while ((match = desertionRe.exec(normalized)) !== null) {
        const culture = parseCultureTokenSpec(match[1]);
        if (!culture || typeof culture !== 'string') continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:force-assign-desertion`,
            phases: ['ASSIGNMENT'],
            cost: [
                {
                    spot: [
                        {
                            count: 1,
                            target: [[culture, 'MINION']],
                            mode: 'DESIGNATION',
                            lessStrengthThanBearer: true,
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'FORCE_ASSIGN',
                    minion: 'COST_TARGET',
                    companion: 'BEARER',
                },
                { type: 'DISCARD', target: 'SELF' },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time a companion or ally loses a skirmish involving an [culture] Man,
 * you may spot a possession to stack that possession here. (Twisted Tales…)
 */
function parseLosesSkirmishStackPossessionAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time (?:a |an )?([\s\S]+?) loses a skirmish involving (?:a |an )?(<symbol>[^<]+<\/symbol>)\s+Man,\s*you may spot a possession to stack that possession here\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const loserParsed = parseLosesSkirmishLoser(match[1].trim());
        if (!loserParsed || loserParsed.loser === 'SELF' || loserParsed.loser === 'BEARER') {
            continue;
        }
        const culture = parseCultureTokenSpec(match[2]);
        if (!culture || typeof culture !== 'string') continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:lose-stack-poss`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: {
                type: 'LOSES_SKIRMISH',
                loser: loserParsed.loser,
                involving: [[culture, 'MAN']],
            },
            cost: [],
            effects: [
                {
                    type: 'STACK_ON_SELF',
                    from: 'PLAY',
                    target: [['POSSESSION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Maneuver: Exert [name] and spot an unbound companion bearing N or more cards
 * to return each Free Peoples card that companion bears to its owner's hand.
 * (Gríma Wormtongue…)
 */
function parseManeuverReturnAttachmentsAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?Maneuver:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert ([\s\S]+?) and spot an unbound companion bearing (\d+) or more cards to return each Free Peoples card that companion bears to its owner[''\u2019]?s hand\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const subject = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!subject || subject.target !== 'SELF') continue;
        const minAttachments = parseInt(match[2], 10);
        if (!Number.isFinite(minAttachments) || minAttachments < 1) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:return-fp-atts`,
            phases: ['MANEUVER'],
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: 'SELF',
                        },
                    ],
                    spot: [
                        {
                            count: 1,
                            target: [['UNBOUND', 'COMPANION']],
                            mode: 'DESIGNATION',
                            minAttachments,
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'RETURN_ATTACHMENTS_TO_HAND',
                    host: 'COST_TARGET',
                    filter: [['FREE_PEOPLES']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time a companion or ally loses a skirmish involving an Uruk-hai,
 * the opponent must choose to either exert the Ring-bearer or add a burden.
 */
function parseLosesSkirmishOpponentChooseAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time (?:a |an )?([\s\S]+?) loses a skirmish involving (?:a |an )?([\s\S]+?),\s*the opponent must choose to either exert the Ring-bearer or add a burden\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const loserRaw = match[1].trim();
        const loserFilters =
            parseArticleOrFilters(
                /^(a|an)\s+/i.test(loserRaw) ? loserRaw : `a ${loserRaw}`
            ) ||
            (() => {
                const f = parseClassFilters(loserRaw);
                return f.length ? [f] : null;
            })();
        const involvingFilters = parseClassFilters(match[2].trim());
        if (!loserFilters || involvingFilters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:lose-choose`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'LOSES_SKIRMISH',
                loser: loserFilters,
                involving: [involvingFilters],
            },
            cost: [],
            effects: [
                {
                    type: 'CHOOSE_ONE',
                    options: [
                        {
                            label: 'Affaiblir le Porteur de l’Anneau',
                            effects: [
                                {
                                    type: 'EXERT',
                                    count: 1,
                                    target: [['RING-BEARER']],
                                },
                            ],
                        },
                        {
                            label: 'Ajouter un fardeau',
                            effects: [{ type: 'ADD_BURDENS', count: 1 }],
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « X may not take wounds during the archery phase and may not be assigned to a skirmish. »
 */
export function parseCharacterPlayRestrictions(text: string): {
    cannotTakeArcheryWounds?: true;
    cannotBeAssignedToSkirmish?: true;
} | undefined {
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ');
    if (
        !/\bmay not take wounds during the archery phase\b/i.test(plain) ||
        !/\bmay not be assigned to a skirmish\b/i.test(plain)
    ) {
        return undefined;
    }
    return {
        cannotTakeArcheryWounds: true,
        cannotBeAssignedToSkirmish: true,
    };
}

/**
 * Each time [Name] wins a skirmish, you may remove a burden. (Glamdring…)
 */
function parseEachTimeWinsRemoveBurdenAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*you may remove (a|an|one|\d+) burdens?\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const count = parseBurdenWord(match[2]);
        if (!count) continue;
        // Porteur nommé (« Bearer must be Gandalf » + « Each time Gandalf wins »)
        // → BEARER pour que la réponse vive sur l’attachement.
        const bearerName = parseBearerMustBeName(text);
        let winner = winnerParsed.winner;
        if (
            bearerName &&
            Array.isArray(winner) &&
            winner.length === 1 &&
            winner[0]?.length === 1 &&
            String(winner[0][0]).toLowerCase() === bearerName.toLowerCase()
        ) {
            winner = 'BEARER';
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:wins-remove-burden`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            optional: true,
            cost: [],
            effects: [{ type: 'REMOVE_BURDENS', count }],
            source: winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [Name|this] wins a skirmish, each other [classe] is strength +N
 * until the regroup phase. (Éowyn 11S146…)
 */
function parseEachTimeWinsEachOtherStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([^.]+?) wins a skirmish,\s*each other ((?:<symbol>[^<]+<\/symbol>\s*)?[\w’'\-]+(?:\s+[\w’'\-]+)?)\s+is strength \+(\d+)\s+until the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const classRaw = match[2].trim();
        const classPlain = stripAbilityMarkup(classRaw)
            .replace(/\s+/g, ' ')
            .trim();
        if (
            /\b(and|or|another|each|all|who|whose|that|if|when|except|skirmishing)\b/i.test(
                classPlain
            )
        ) {
            continue;
        }
        const filters = parseClassFilters(classRaw);
        if (filters.length === 0) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:wins-each-other-str`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                    all: true,
                    excludeSource: true,
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * When you play this companion, each [classe] is strength +N until the regroup phase.
 * (Riddermark Soldier 11S152…)
 */
function parseWhenPlayedEachStrengthUntilRegroupAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When you play this(?:\s+companion)?,\s*each ((?:<symbol>[^<]+<\/symbol>\s*)?[\w’'\-]+(?:\s+[\w’'\-]+)?)\s+is strength \+(\d+)\s+until the regroup phase\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const classRaw = match[1].trim();
        const classPlain = stripAbilityMarkup(classRaw)
            .replace(/\s+/g, ' ')
            .trim();
        if (
            /\b(and|or|another|other|all|who|whose|that|if|when|except|skirmishing)\b/i.test(
                classPlain
            )
        ) {
            continue;
        }
        const filters = parseClassFilters(classRaw);
        if (filters.length === 0) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-each-str`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                    all: true,
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time the fellowship moves, you may exert [Name|this] to return a
 * [classe] to its owner's hand. (Éomer 11U145…)
 */
function parseEachTimeMovesExertReturnToHandAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time the fellowship moves,\s*you may exert ([\s\S]+?) to return (?:a|an) ([\s\S]+?) to (?:its|his|her|their) owner[''\u2019]?s hand\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const subject = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!subject) continue;
        const returnRaw = match[2].trim();
        const returnPlain = stripAbilityMarkup(returnRaw)
            .replace(/\s+/g, ' ')
            .trim();
        if (
            /\b(and|or|another|each|all|who|whose|that|if|when|except|from)\b/i.test(
                returnPlain
            )
        ) {
            continue;
        }
        const filters = parseClassFilters(returnRaw);
        if (filters.length === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:move-exert-return`,
            phases: ['RESPONSE'],
            trigger: { type: 'FELLOWSHIP_MOVES' },
            optional: true,
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: subject.target,
                            ...(subject.mode ? { mode: subject.mode } : {}),
                            ...(subject.excludeSource
                                ? { excludeSource: true }
                                : {}),
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'RETURN_TO_HAND',
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time [Name|bearer] wins a skirmish, (you may) heal a [classe].
 * (Boromir 11R57 : soigner un compagnon du Gondor.)
 * Formes sûres seulement : pas de « another », pas d’alternative (« or »),
 * pas de condition — ces variantes restent inertes plutôt que fausses.
 */
function parseEachTimeWinsHealAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    // Capture bornée à la phrase : sinon « loses … » avant « wins … »
    // (Isildur 18R54) avale le vrai déclencheur.
    const re =
        /Each time ([^.]+?) wins a skirmish,\s*(you may )?heal (?:a|an) ([^.]+?)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        const healRaw = match[3].trim();
        const healPlain = stripAbilityMarkup(healRaw)
            .replace(/\s+/g, ' ')
            .trim();
        if (
            /\b(and|or|another|each|all|once|twice|if|when|except)\b/i.test(
                healPlain
            )
        ) {
            continue;
        }
        const healTarget = parseWhileEachClass(healRaw);
        if (!healTarget) continue;

        const bearerName = parseBearerMustBeName(text);
        let winner = winnerParsed.winner;
        if (
            bearerName &&
            Array.isArray(winner) &&
            winner.length === 1 &&
            winner[0]?.length === 1 &&
            String(winner[0][0]).toLowerCase() === bearerName.toLowerCase()
        ) {
            winner = 'BEARER';
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:wins-heal`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            ...(match[2] ? { optional: true } : {}),
            cost: [],
            effects: [{ type: 'HEAL', count: 1, target: healTarget }],
            source: winner === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/** Classe portée : weapon / possession / mount / follower… */
function parseWhileBearingClass(raw: string): string[][] | null {
    const cleaned = stripAbilityMarkup(raw)
        .replace(/\bhand\s+weapons?\b/gi, 'HAND-WEAPON')
        .replace(/\branged\s+weapons?\b/gi, 'RANGED-WEAPON')
        .replace(/\bweapons?\b/gi, 'WEAPON')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return null;
    if (
        /\b(and|or|each|other|whose|except|from|to|may|named|search|card)\b/i.test(
            cleaned
        )
    ) {
        return null;
    }
    const filters = parseClassFilters(cleaned);
    if (filters.length === 0) return null;
    return [filters];
}

/**
 * While [Name] bears The One Ring or an artifact, each [classe] is strength ±N.
 * (Isildur Bearer of Heirlooms : chevaliers du Gondor +1.)
 */
function parseWhileBearingRingOrArtifactGroupAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While ([\w’'\-]+) bears The One Ring or an? ([^,]+), each ([\s\S]+?) is strength ([+-]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const name = match[1].trim();
        if (
            cardTitle &&
            name.toLowerCase() !== cardTitle.toLowerCase()
        ) {
            continue;
        }
        // Pour l’instant : uniquement « artifact » (type de carte).
        if (!/^artifact$/i.test(stripAbilityMarkup(match[2]).trim())) {
            continue;
        }
        const eachTarget = parseWhileEachClass(match[3]);
        if (!eachTarget) continue;
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearing-ring-artifact`,
            phases: [],
            trigger: {
                type: 'WHILE',
                bearing: { target: [['RING'], ['ARTIFACT']] },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While [self] bears / is bearing a [classe], [self] is strength ±N | Damage | fierce.
 */
function parseWhileBearingAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const subjectAlt = 'this minion|this companion|[^,]+?';
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+|fierce)\\.?)';

    const strengthRe = new RegExp(
        `While (${subjectAlt}) (?:bears|is bearing) (?:a|an) ([^,]+), ([^,]+?) is strength ([+-]\\d+)\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = strengthRe.exec(text)) !== null) {
        const bearer = parseWhileStrengthWho(match[1], cardTitle);
        if (!bearer || bearer !== 'SELF') continue;
        const bearing = parseWhileBearingClass(match[2]);
        if (!bearing) continue;
        const who = parseWhileStrengthWho(match[3], cardTitle);
        if (!who || who !== 'SELF') continue;
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearing`,
            phases: [],
            trigger: { type: 'WHILE', bearing: { target: bearing } },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const keywordRe = new RegExp(
        `While (${subjectAlt}) (?:bears|is bearing) (?:a|an) ([^,]+), ([^,]+?) is ${kwTail}`,
        'gi'
    );
    while ((match = keywordRe.exec(text)) !== null) {
        const bearer = parseWhileStrengthWho(match[1], cardTitle);
        if (!bearer || bearer !== 'SELF') continue;
        const bearing = parseWhileBearingClass(match[2]);
        if (!bearing) continue;
        const who = parseWhileStrengthWho(match[3], cardTitle);
        if (!who || who !== 'SELF') continue;
        const grant = parseWhileKeywordGrant(match[4]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-bearing`,
            phases: [],
            trigger: { type: 'WHILE', bearing: { target: bearing } },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/** « damage +1 » / « fierce » seuls — refuse and / each. */
function parseRevealOwnTopIfCultureAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Maneuver|Skirmish|Fellowship|Shadow|Regroup):?(?:<\/(?:keyword)>)?(?:\*\*)?\s*Reveal the top card of your draw deck\.\s*If it is an?\s+(?:<symbol>([^<]+)<\/symbol>|([\p{L}’'\-]+))\s+card,\s*([\p{Lu}][\p{L}'’\-]*(?:\s+[\p{Lu}][\p{L}'’\-]*)*)\s+is an?\s+((?:<keyword>[^<]*<\/keyword>|\*\*[^*]+\*\*|archer|fierce|muster|defender\s*\+\s*\d+|damage\s*\+\s*\d+)\.?)\s+until the regroup phase\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1].toUpperCase();
        const filters = parseClassFilters(match[2] || match[3] || '');
        const culture = filters.find((token) => VALID_CULTURES.has(token));
        if (!culture) continue;
        const who = stripAbilityMarkup(match[4]).replace(/\s+/g, ' ').trim();
        const title = (cardTitle || '').trim();
        if (!title || who.toLowerCase() !== title.toLowerCase()) continue;
        const grant = parseWhileKeywordGrant(match[5]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:reveal-own-top`,
            phases: [phase],
            cost: [],
            effects: [
                {
                    type: 'REVEAL_OWN_TOP',
                    count: 1,
                    keepOnTop: true,
                    ifCulture: culture,
                    thenKeyword: {
                        keyword: grant.keyword,
                        expiresAtPhase: 'REGROUP',
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

function parseWhileNamedAtSiteAndSpotKeywordAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|archer|fierce|muster|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+)\\.?)';
    const re = new RegExp(
        `While ([A-ZÀ-ŸÉ][^,]+?) is at an? ([^,]+?) site and you can spot another ([^,]+?), \\1 is an? ${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const atName = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const title = (cardTitle || '').trim();
        if (!title || atName.toLowerCase() !== title.toLowerCase()) continue;
        const siteKw = parseSiteLocationKeyword(match[2]);
        if (!siteKw) continue;
        const spotFilters = parseClassFilters(match[3]);
        if (spotFilters.length === 0) continue;
        const grant = parseWhileKeywordGrant(match[4]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-and-spot-kw`,
            phases: [],
            trigger: {
                type: 'WHILE',
                atSiteKeyword: siteKw,
                spot: [
                    {
                        count: 1,
                        target: [spotFilters],
                        excludeSource: true,
                    },
                ],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

function parseWhileAtSiteEachOtherYoursResistanceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While the fellowship is at an? ([^,]+?) site,\s*each of your other ((?:<symbol>[^<]+<\/symbol>\s*)?[\w’'\-]+(?:\s+[\w’'\-]+)*) is resistance\s*([+\-–−]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        if (!siteKw) continue;
        const filters = parseClassFilters(match[2]);
        if (filters.length === 0) continue;
        const value = parseInt(match[3].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-at-site-other-yours-res`,
            phases: [],
            trigger: { type: 'WHILE', atSiteKeyword: siteKw },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'RESISTANCE',
                    value,
                    target: [filters],
                    excludeSource: true,
                    yours: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

function parseExertSkirmishMinionPerOtherAssignedAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?Skirmish:?(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert ([A-ZÀ-ŸÉ][\w'’\-]+(?:\s+[A-ZÀ-ŸÉ][\w'’\-]+)*) to make a minion (?:he|she) is skirmishing strength\s*([+\-–−]\d+)\s+for each other companion assigned to a skirmish\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const who = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        const title = (cardTitle || '').trim();
        if (!title || who.toLowerCase() !== title.toLowerCase()) continue;
        const value = parseInt(match[2].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:exert-skirmish-per-assigned`,
            phases: ['SKIRMISH'],
            cost: [{ exert: [{ count: 1, target: 'SELF' }] }],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SKIRMISHING',
                    expiresAtPhase: 'SKIRMISH',
                    perSpot: {
                        target: [['COMPANION']],
                        assignedToSkirmish: true,
                        excludeSource: true,
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

function parseWhileKeywordGrant(
    raw: string
): { keyword: string } | null {
    const plain = stripAbilityMarkup(raw)
        .replace(/\*+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\.+$/, '');
    if (/\b(and|or|each)\b/i.test(plain)) return null;

    const damage = plain.match(/^damage\s*\+\s*(\d+)$/i);
    if (damage) {
        const n = parseInt(damage[1], 10);
        if (!Number.isFinite(n) || n <= 0 || n > 4) return null;
        return { keyword: `DAMAGE +${n}` };
    }
    const defender = plain.match(/^defender\s*\+\s*(\d+)$/i);
    if (defender) {
        const n = parseInt(defender[1], 10);
        if (!Number.isFinite(n) || n <= 0 || n > 4) return null;
        return { keyword: `DEFENDER +${n}` };
    }
    if (/^fierce$/i.test(plain)) return { keyword: 'FIERCE' };
    if (/^archer$/i.test(plain)) return { keyword: 'ARCHER' };
    if (/^muster$/i.test(plain)) return { keyword: 'MUSTER' };
    return null;
}

/**
 * While this minion is stacked on a site you control, besiegers are fierce.
 * (Gorgoroth Pillager — source empilée, pas en jeu.)
 */
function parseWhileStackedOnControlledSiteKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While this minion is stacked on a site you control,\s*([\s\S]+?)\s+are\s+(fierce|damage\s*\+\s*\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const whoRaw = stripAbilityMarkup(match[1]).replace(/\s+/g, ' ').trim();
        if (/\b(and|or|each|may)\b/i.test(whoRaw)) continue;
        const filters = parseClassFilters(whoRaw);
        if (filters.length === 0) continue;
        const grant = parseWhileKeywordGrant(match[2]);
        if (!grant) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-stacked`,
            phases: [],
            trigger: { type: 'WHILE', stackedOnControlledSite: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * The twilight cost of this minion is –N for each [classe] stacked on a site.
 * (Olog-hai — littéral : tout site, pas seulement contrôlé.)
 */
function parseTwilightCostPerStackedAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /The twilight cost of this minion is\s*[–\-−](\d+)\s+for each\s+([\s\S]+?)\s+stacked on a site\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const amount = parseInt(match[1], 10);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const filters = parseClassFilters(match[2]);
        if (filters.length === 0) continue;
        if (/\b(and|or|may)\b/i.test(stripAbilityMarkup(match[2]))) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:twilight-per-stacked`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value: -amount,
                    target: 'SELF',
                    perSpot: {
                        target: [filters],
                        stackedOnSites: true,
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * The cost of each artifact, possession, and [culture] tale played on NAME is -N.
 * (Frodo Reluctant Adventurer…)
 */
function parseCostPlayedOnNamedAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /The cost of each artifact,\s*possession,\s*and\s+((?:<symbol>[^<]+<\/symbol>\s*)+)tale\s+played on\s+([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?)\s+is\s*[–\-−](\d+)\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const amount = parseInt(match[3], 10);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const hostName = match[2].trim();
        if (
            cardTitle &&
            hostName.toLowerCase() !==
                cardTitle.replace(/^The\s+/i, '').toLowerCase() &&
            hostName.toLowerCase() !== cardTitle.toLowerCase()
        ) {
            continue;
        }
        const cultureFilters = parseClassFilters(`${match[1]} tale`);
        if (
            cultureFilters.length === 0 ||
            !cultureFilters.includes('TALE')
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:cost-played-on`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value: -amount,
                    target: [
                        ['ARTIFACT'],
                        ['POSSESSION'],
                        cultureFilters,
                    ],
                    playedOn: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * When there are N [culture] tokens here, discard this condition from play.
 * (Scouring of the Shire…)
 */
function parseWhenTokensHereDiscardSelfAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When there are (\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens? here,\s*discard this (?:condition|possession|card) from play\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        const culture = parseCultureTokenSpec(match[2]);
        if (!Number.isFinite(count) || count <= 0 || !culture) continue;
        if (culture === 'ANY' || culture === 'FREE_PEOPLES') continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:tokens-here-discard`,
            phases: [],
            trigger: {
                type: 'WHILE',
                tokensOnSelf: { culture, count },
            },
            cost: [],
            effects: [{ type: 'DISCARD', count: 1, target: 'SELF' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * If bearer is NAME, each time he/she wins a skirmish, you may remove a burden.
 * (Sting — clause Sam, hors Manœuvre Bilbo/Frodo.)
 */
function parseIfBearerWinsRemoveBurdenAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /If bearer is ([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?),\s*each time (?:he|she|it|bearer) wins a skirmish,\s*you may remove (a|an|one|\d+) burdens?\.?/giu;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const title = match[1].trim();
        if (!title || !isProperNameToken(title.split(/\s+/)[0] || '')) {
            continue;
        }
        const count = parseBurdenWord(match[2]);
        if (!count) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:if-bearer-wins-remove-burden`,
            phases: ['RESPONSE'],
            optional: true,
            requiresBearerTitles: [title],
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: 'BEARER',
            },
            cost: [],
            effects: [{ type: 'REMOVE_BURDENS', count }],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each time the Free Peoples player heals a companion, you may add a burden.
 * (Úlairë Enquëa…)
 */
function parseEachTimeFpHealsAddBurdenAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time the Free Peoples player heals a companion,\s*you may add (a|an|one|\d+) burdens?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const count = parseBurdenWord(match[1]);
        if (!count) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:fp-heal-add-burden`,
            phases: ['RESPONSE'],
            optional: true,
            responsePlayer: 'SHADOW',
            trigger: {
                type: 'HEAL',
                target: [['COMPANION']],
                byFreePeoples: true,
            },
            cost: [],
            effects: [{ type: 'ADD_BURDENS', count }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * The roaming penalty for each [classe] you play is -N.
 * (Éclaireurs Orques, Uglúk, Rues de Bree…) — ne touche que le +2 d’errance.
 */
function parseRoamingPenaltyAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /The roaming penalty for each\s+(.+?)\s+you play(?:\s+to\s+.+?)?\s+is\s*[–\-−](\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const amount = parseInt(match[2], 10);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const filters = parseClassFilters(match[1] || '');
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:roaming-penalty`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value: -amount,
                    target: [filters],
                    onlyIfRoaming: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * The twilight cost of your [culture] events is -N.
 * (Saruman's Ambition…) — passif en jeu sur les événements du propriétaire.
 */
function parseTwilightCostOfYourEventsAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /The twilight cost of your\s+((?:<symbol>[^<]+<\/symbol>\s*)+)events?\s+is\s*[–\-−](\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const amount = parseInt(match[2], 10);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const filters = parseClassFilters(`${match[1]} events`);
        if (filters.length === 0) continue;
        if (!filters.includes('EVENT')) continue;
        if (/\b(and|or|may|each|for)\b/i.test(stripAbilityMarkup(match[0]))) {
            continue;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:twilight-your-events`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value: -amount,
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each [phase] event you play is twilight cost –N.
 * (Orc Skulker…) — passif WHILE sur les événements de cette phase
 * joués par le propriétaire de la source.
 */
function parseEachPhaseEventTwilightCostAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each\s+(fellowship|shadow|maneuver|archery|assignment|skirmish|regroup)\s+event you play is twilight cost\s*[–\-−](\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const amount = parseInt(match[2], 10);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        const phase = match[1].toUpperCase();
        const filters = parseClassFilters(`${phase} event`);
        if (filters.length === 0) continue;
        if (!filters.includes('EVENT') || !filters.includes(phase)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:phase-event-twilight`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value: -amount,
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * All [classe] are strength +N for each [classe] stacked on a site.
 * (Troop Tower — littéral : tout site.)
 */
function parseStrengthPerStackedAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /All\s+([\s\S]+?)\s+are strength\s*\+\s*(\d+)\s+for each\s+([\s\S]+?)\s+stacked on a site\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/\b(and|or|may)\b/i.test(stripAbilityMarkup(match[0]))) continue;
        const beneficiaries = parseClassFilters(match[1]);
        const perFilters = parseClassFilters(match[3]);
        const value = parseInt(match[2], 10);
        if (
            beneficiaries.length === 0 ||
            perFilters.length === 0 ||
            !Number.isFinite(value) ||
            value === 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:str-per-stacked`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [beneficiaries],
                    perSpot: {
                        target: [perFilters],
                        stackedOnSites: true,
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each [classe] is strength +N at this site.
 * While the fellowship is at this site, skip the archery phase.
 * (Attaches site — Strong Arms, Spies of Saruman.)
 */
function parseWhileAtAttachedSiteAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const eachStrRe =
        /Each\s+([\s\S]+?)\s+is strength\s*([+-]\d+)\s+at this site\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = eachStrRe.exec(text)) !== null) {
        if (/\b(and|or|may)\b/i.test(stripAbilityMarkup(match[1]))) continue;
        const filters = parseClassFilters(match[1]);
        const value = parseInt(match[2], 10);
        if (filters.length === 0 || !Number.isFinite(value) || value === 0) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:at-attached-str`,
            phases: [],
            trigger: { type: 'WHILE', atAttachedSite: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const skipRe =
        /While the fellowship is at this site,\s*skip the archery phase\.?/gi;
    while ((match = skipRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:at-attached-skip`,
            phases: [],
            trigger: { type: 'WHILE', atAttachedSite: true },
            cost: [],
            effects: [{ type: 'SKIP_PHASE', phase: 'ARCHERY' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Wizard Storm / Neiges… : moves from this site → every companion must exert.
    const moveExertRe =
        /When the fellowship moves from this site,\s*every companion must exert\.?/gi;
    while ((match = moveExertRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:move-from-exert`,
            phases: [],
            trigger: { type: 'MOVES_FROM' },
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    all: true,
                    target: [['COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * While you can spot N burdens or N wounds on the Ring-bearer, X is fierce and Damage +1.
 * Credo : fragment sûr, deux effets MODIFY_KEYWORD.
 */
function parseWhileSpotBurdensOrRingBearerWoundsKeywordAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /While you can spot (\d+) burdens? or (\d+) wounds? on the Ring-bearer,\s*([^,]+?) is\s+([^.]+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const burdens = parseInt(match[1], 10);
        const wounds = parseInt(match[2], 10);
        if (
            !Number.isFinite(burdens) ||
            !Number.isFinite(wounds) ||
            burdens <= 0 ||
            wounds <= 0 ||
            burdens !== wounds
        ) {
            continue;
        }
        const who = parseWhileStrengthWho(match[3], cardTitle);
        if (!who) continue;

        const grantPlain = stripAbilityMarkup(match[4])
            .replace(/\*+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const grantMatch = grantPlain.match(
            /^fierce\s+and\s+damage\s*\+\s*(\d+)$/i
        );
        if (!grantMatch) continue;
        const damageN = parseInt(grantMatch[1], 10);
        if (!Number.isFinite(damageN) || damageN <= 0 || damageN > 4) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-burden-wound-kw`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spotBurdensOrRingBearerWounds: burdens,
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: 'FIERCE',
                    target: who,
                },
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: `DAMAGE +${damageN}`,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * While you can spot [classe|crépuscule], [self/bearer] is Damage +N | fierce.
 * Miroir force — un seul mot-clé, pas d’and.
 */
function parseWhileSpotKeywordAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+|fierce)\\.?)';

    const twilightRe = new RegExp(
        `While you can spot (\\d+) twilight tokens?, ([^,]+?) is ${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = twilightRe.exec(text)) !== null) {
        const who = parseWhileStrengthWho(match[2], cardTitle);
        if (!who) continue;
        const twilight = parseInt(match[1], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        const grant = parseWhileKeywordGrant(match[3]);
        if (!grant) continue;
        // « is fierce and Damage +1 » : le regex s’arrête trop tôt — on refuse
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-kw`,
            phases: [],
            trigger: { type: 'WHILE', spotTwilight: twilight },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // « is » ou « gains » (Théoden : gains muster).
    const classRe = new RegExp(
        `While you can spot ((?:a|an|\\d+) [^,.]+), ([^,]+?) (?:is|gains) (?:an?\\s+)?${kwTail}`,
        'gi'
    );
    while ((match = classRe.exec(text)) !== null) {
        if (/twilight tokens?/i.test(match[1])) continue;
        const spot = parseWhileSpotSubject(match[1]);
        if (!spot) continue;
        const who = parseWhileStrengthWho(match[2], cardTitle);
        if (!who) continue;
        const grant = parseWhileKeywordGrant(match[3]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-spot-kw`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spot: [{ count: spot.count, target: spot.target }],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: who,
                },
            ],
            source: who === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * Sites — famille sûre move :
 * « When the fellowship moves to/from this site|here|the site, … »
 * Auto (sans may / coût) : twilight fixe/scale, discard allies,
 * heal+exert résistance, wound each companion (regroup + région).
 */
function parseSiteMoveAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const siteRef = '(?:this site|here|the site)';
    let match: RegExpExecArray | null;

    const twilightRe = new RegExp(
        `When (?:the|your) fellowship moves (to|from) ${siteRef}, (remove|add) <symbol>twilight(\\d+)<\\/symbol>\\.`,
        'gi'
    );
    while ((match = twilightRe.exec(text)) !== null) {
        const sentence = match[0];
        if (
            /\b(may|spot|each|if|during|burden|threat|wound|discard|draw|heal)\b/i.test(
                sentence
            )
        ) {
            continue;
        }
        const direction =
            match[1].toLowerCase() === 'to' ? 'MOVES_TO' : 'MOVES_FROM';
        const op = match[2].toLowerCase();
        const count = parseInt(match[3], 10);
        if (!Number.isFinite(count) || count <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move`,
            phases: [],
            trigger: { type: direction },
            cost: [],
            effects: [
                op === 'add'
                    ? { type: 'ADD_TWILIGHT', count }
                    : { type: 'REMOVE_TWILIGHT', count },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(sentence),
        });
    }

    // Fortress of Orthanc : add twilightN for each companion over M.
    const twilightOverRe = new RegExp(
        `When (?:the|your) fellowship moves (to|from) ${siteRef}, add <symbol>twilight(\\d+)<\\/symbol> for each companion over (\\d+)\\.`,
        'gi'
    );
    while ((match = twilightOverRe.exec(text)) !== null) {
        const direction =
            match[1].toLowerCase() === 'to' ? 'MOVES_TO' : 'MOVES_FROM';
        const count = parseInt(match[2], 10);
        const over = parseInt(match[3], 10);
        if (
            !Number.isFinite(count) ||
            count <= 0 ||
            !Number.isFinite(over) ||
            over < 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-over`,
            phases: [],
            trigger: { type: direction },
            cost: [],
            effects: [
                {
                    type: 'ADD_TWILIGHT',
                    count,
                    perCompanionOver: over,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Fangorn Glade : add twilightN for each Free Peoples weapon.
    const twilightWeaponRe = new RegExp(
        `When (?:the|your) fellowship moves (to|from) ${siteRef}, add <symbol>twilight(\\d+)<\\/symbol> for each Free Peoples weapon\\.`,
        'gi'
    );
    while ((match = twilightWeaponRe.exec(text)) !== null) {
        const direction =
            match[1].toLowerCase() === 'to' ? 'MOVES_TO' : 'MOVES_FROM';
        const count = parseInt(match[2], 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-weapon`,
            phases: [],
            trigger: { type: direction },
            cost: [],
            effects: [
                {
                    type: 'ADD_TWILIGHT',
                    count,
                    perInPlay: [['FREE_PEOPLE', 'WEAPON']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const discardAlliesRe = new RegExp(
        `When (?:the|your) fellowship moves (to|from) ${siteRef}, discard each ally(?: from play)?\\.`,
        'gi'
    );
    while ((match = discardAlliesRe.exec(text)) !== null) {
        const direction =
            match[1].toLowerCase() === 'to' ? 'MOVES_TO' : 'MOVES_FROM';
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move`,
            phases: [],
            trigger: { type: direction },
            cost: [],
            effects: [{ type: 'DISCARD_ALL', target: [['ALLY']] }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Neekerbreekers’ Bog : heal rés. ≥ N et exert les autres.
    const healExertResRe = new RegExp(
        `When (?:the|your) fellowship moves (to|from) ${siteRef}, heal each character who has resistance (\\d+) or more and exert each other character\\.`,
        'gi'
    );
    while ((match = healExertResRe.exec(text)) !== null) {
        const direction =
            match[1].toLowerCase() === 'to' ? 'MOVES_TO' : 'MOVES_FROM';
        const minRes = parseInt(match[2], 10);
        if (!Number.isFinite(minRes) || minRes < 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-res`,
            phases: [],
            trigger: { type: direction },
            cost: [],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    all: true,
                    minResistance: minRes,
                    target: [['CHARACTER']],
                },
                {
                    type: 'EXERT',
                    count: 1,
                    all: true,
                    // « each other » = résistance ≤ N−1 (séides exclus :
                    // pas de caractéristique résistance).
                    maxResistance: Math.max(0, minRes - 1),
                    target: [['CHARACTER']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Hobbiton Market : moves from → wound each minion that is not a lurker.
    const woundNonLurkerRe = new RegExp(
        `When (?:the|your) fellowship moves from ${siteRef}, wound each minion that is not a lurker\\.`,
        'gi'
    );
    while ((match = woundNonLurkerRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-non-lurker`,
            phases: [],
            trigger: { type: 'MOVES_FROM' },
            cost: [],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    all: true,
                    target: [['MINION']],
                    excludeKeywords: ['LURKER'],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Crags of Emyn Muil : region N + regroup → wound each companion.
    const cragsRe =
        /If this site is in region (\d+) when the fellowship moves from (?:it|here|this site) during the regroup phase, wound each companion\./gi;
    while ((match = cragsRe.exec(text)) !== null) {
        const region = parseInt(match[1], 10);
        if (region !== 1 && region !== 2 && region !== 3) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-crags`,
            phases: [],
            trigger: {
                type: 'MOVES_FROM',
                duringRegroup: true,
                siteRegion: region,
            },
            cost: [],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    all: true,
                    target: [['COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Falls of Rauros : moves to, région N → le FP place une carte de sa
    // pile de mort hors jeu (obligatoire, choix FP à l’arrivée).
    const fallsRaurosRe = new RegExp(
        `When (?:the|your) Fellowship moves to ${siteRef} in region (\\d+), the Free Peoples player places a card from the dead pile out of play\\.`,
        'gi'
    );
    while ((match = fallsRaurosRe.exec(text)) !== null) {
        const region = parseInt(match[1], 10);
        if (region !== 1 && region !== 2 && region !== 3) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-dead-pile-rfg`,
            phases: [],
            optional: false,
            trigger: { type: 'MOVES_TO', siteRegion: region },
            cost: [],
            effects: [{ type: 'REMOVE_DEAD_PILE_CARD_FROM_GAME' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Abandoned Mine Shaft : not region N + regroup → add a burden.
    const mineShaftRe =
        /If this site is not in region (\d+) when the fellowship moves from (?:it|here|this site) during the regroup phase, add a burden\./gi;
    while ((match = mineShaftRe.exec(text)) !== null) {
        const region = parseInt(match[1], 10);
        if (region !== 1 && region !== 2 && region !== 3) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-mine`,
            phases: [],
            trigger: {
                type: 'MOVES_FROM',
                duringRegroup: true,
                unlessSiteRegion: region,
            },
            cost: [],
            effects: [{ type: 'ADD_BURDENS', count: 1 }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Gate of Mordor : twilight × cultures spotées.
    const twilightCultureRe = new RegExp(
        `(?:When|Each time) the fellowship moves to ${siteRef}, add <symbol>twilight(\\d+)<\\/symbol> for each culture you can spot\\.`,
        'gi'
    );
    while ((match = twilightCultureRe.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-culture`,
            phases: [],
            trigger: { type: 'MOVES_TO' },
            cost: [],
            effects: [
                {
                    type: 'ADD_TWILIGHT',
                    count,
                    perDistinctCulture: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // City Gates : threat (or N if hunter minion) × companions over M.
    const cityGatesRe = new RegExp(
        `When the [Ff]ellowship moves to ${siteRef}, add a threat \\(or (\\d+) if you can spot a hunter minion\\) for each companion over (\\d+)\\.`,
        'gi'
    );
    while ((match = cityGatesRe.exec(text)) !== null) {
        const orCount = parseInt(match[1], 10);
        const over = parseInt(match[2], 10);
        if (
            !Number.isFinite(orCount) ||
            orCount <= 0 ||
            !Number.isFinite(over) ||
            over < 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-city-gates`,
            phases: [],
            trigger: { type: 'MOVES_TO' },
            cost: [],
            effects: [
                {
                    type: 'ADD_THREATS',
                    count: 1,
                    perCompanionOver: over,
                    countIfSpot: {
                        target: [['HUNTER', 'MINION']],
                        count: orCount,
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Doorway to Doom : each player wounds N of his or her characters.
    const doorwayWoundRe = new RegExp(
        `When the fellowship moves to ${siteRef}, each player wounds (\\d+|two|three) of (?:his or her|their) characters\\.`,
        'gi'
    );
    while ((match = doorwayWoundRe.exec(text)) !== null) {
        const raw = match[1].toLowerCase();
        const count =
            raw === 'two' ? 2 : raw === 'three' ? 3 : parseInt(raw, 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-doorway-wound`,
            phases: [],
            trigger: { type: 'MOVES_TO' },
            cost: [],
            effects: [
                {
                    type: 'WOUND',
                    count,
                    eachOwner: true,
                    target: [['CHARACTER']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Westemnet Village : le FP blesse un compagnon pour chaque allié en jeu
    // (assignation par le FP, comme Doorway mais compagnons seuls).
    const westemnetWoundRe = new RegExp(
        `When the fellowship moves to ${siteRef}, the Free Peoples player wounds a companion for each ally\\.`,
        'gi'
    );
    while ((match = westemnetWoundRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-westemnet-wound`,
            phases: [],
            trigger: { type: 'MOVES_TO' },
            cost: [],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    perAlly: true,
                    target: [['COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Moria Guardroom : moves from → tu peux désigner un Nain pour piocher N.
    const guardroomRe = new RegExp(
        `When your fellowship moves from ${siteRef}, you may spot (?:a|an) ([A-Za-z-]+) to draw (\\d+) cards?\\.`,
        'gi'
    );
    while ((match = guardroomRe.exec(text)) !== null) {
        const drawCount = parseInt(match[2], 10);
        if (!Number.isFinite(drawCount) || drawCount <= 0) continue;
        const raceFilters = parseClassFilters(match[1].trim());
        if (raceFilters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-guardroom-draw`,
            phases: [],
            optional: true,
            responsePlayer: 'FREE_PEOPLE',
            trigger: { type: 'MOVES_FROM' },
            cost: [
                {
                    spot: [
                        {
                            count: 1,
                            target: [raceFilters],
                            mode: 'DESIGNATION',
                        },
                    ],
                },
            ],
            effects: [{ type: 'DRAW', count: drawCount }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Osgiliath Reclaimed : moves from → tu peux désigner N fardeaux pour
    // en retirer un.
    const osgiliathRe = new RegExp(
        `When the fellowship moves from ${siteRef}, the Free Peoples player may spot (\\d+) burdens? to remove (?:a|one) burden\\.`,
        'gi'
    );
    while ((match = osgiliathRe.exec(text)) !== null) {
        const spotBurdens = parseInt(match[1], 10);
        if (!Number.isFinite(spotBurdens) || spotBurdens <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-osgiliath-burdens`,
            phases: [],
            optional: true,
            responsePlayer: 'FREE_PEOPLE',
            trigger: { type: 'MOVES_FROM' },
            cost: [{ spotBurdens }],
            effects: [{ type: 'REMOVE_BURDENS', count: 1 }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Crossroads : regroup → FP may heal a companion of each culture.
    const crossroadsHealRe = new RegExp(
        `When the fellowship moves to ${siteRef} during the regroup phase, the Free Peoples player may heal a companion of each culture\\.`,
        'gi'
    );
    while ((match = crossroadsHealRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-crossroads`,
            phases: [],
            optional: true,
            responsePlayer: 'FREE_PEOPLE',
            trigger: { type: 'MOVES_TO', duringRegroup: true },
            cost: [],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    onePerCulture: true,
                    target: [['COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Morannon Plains : each player may reinforce a culture token.
    const morannonReinforceRe = new RegExp(
        `When the fellowship moves to ${siteRef}, each player may reinforce a culture token\\.`,
        'gi'
    );
    while ((match = morannonReinforceRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-morannon`,
            phases: [],
            optional: true,
            eachPlayerMay: true,
            trigger: { type: 'MOVES_TO' },
            cost: [],
            effects: [
                {
                    type: 'REINFORCE_CULTURE_TOKEN',
                    culture: 'ANY',
                    count: 1,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Mithlond : each player heals each of his or her characters.
    const mithlondRe = new RegExp(
        `When the fellowship moves to ${siteRef}, each player heals each of (?:his or her|their) characters\\.`,
        'gi'
    );
    while ((match = mithlondRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-mithlond`,
            phases: [],
            trigger: { type: 'MOVES_TO' },
            cost: [],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    all: true,
                    target: [['CHARACTER']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Imladris : if sanctuary → remove N burdens.
    const imladrisRe = new RegExp(
        `When the fellowship moves to ${siteRef}, if it is a sanctuary, remove (\\d+) burdens?\\.`,
        'gi'
    );
    while ((match = imladrisRe.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-imladris`,
            phases: [],
            trigger: { type: 'MOVES_TO', requiresSanctuary: true },
            cost: [],
            effects: [{ type: 'REMOVE_BURDENS', count }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // City of Kings / Caves of Aglarond : regroup → FP may draw / remove burdens.
    const optionalRegroupRe = new RegExp(
        `When the fellowship moves to ${siteRef} during the regroup phase, the Free Peoples player may (draw a card|remove (\\d+) burdens?)\\.`,
        'gi'
    );
    while ((match = optionalRegroupRe.exec(text)) !== null) {
        let effect: Record<string, unknown>;
        if (/^draw/i.test(match[1])) {
            effect = { type: 'DRAW', count: 1 };
        } else {
            const count = parseInt(match[2], 10);
            if (!Number.isFinite(count) || count <= 0) continue;
            effect = { type: 'REMOVE_BURDENS', count };
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-optional`,
            phases: [],
            optional: true,
            responsePlayer: 'FREE_PEOPLE',
            trigger: { type: 'MOVES_TO', duringRegroup: true },
            cost: [],
            effects: [effect],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Valley of the Silverlode : may heal each Hobbit companion.
    const valleyHealHobbitsRe = new RegExp(
        `When (?:your|the) fellowship moves to ${siteRef}, you may heal each Hobbit companion\\.`,
        'gi'
    );
    while ((match = valleyHealHobbitsRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-heal-hobbits`,
            phases: [],
            optional: true,
            responsePlayer: 'FREE_PEOPLE',
            trigger: { type: 'MOVES_TO' },
            cost: [],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    all: true,
                    target: [['HOBBIT', 'COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Courtyard Parapet : le premier joueur Ombre peut défausser N cartes → fardeau.
    const optionalShadowDiscardBurdenRe = new RegExp(
        `When the fellowship moves to ${siteRef}, the first Shadow player may discard (\\d+) cards? from hand to add a burden\\.`,
        'gi'
    );
    while ((match = optionalShadowDiscardBurdenRe.exec(text)) !== null) {
        const discardCount = parseInt(match[1], 10);
        if (!Number.isFinite(discardCount) || discardCount <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-move-shadow-discard-burden`,
            phases: [],
            optional: true,
            responsePlayer: 'SHADOW',
            trigger: { type: 'MOVES_TO' },
            cost: [{ discardFromHand: discardCount }],
            effects: [{ type: 'ADD_BURDENS', count: 1 }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * At the start of the [phase] phase, you may discard a [culture] card from hand
 * to heal a [culture] companion. (Halbarad…)
 */
function parseStartOfPhaseDiscardCultureHealAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of the (\w+) phase,\s*you may discard (?:a|an)\s+((?:<symbol>[^<]+<\/symbol>\s*)+)cards? from hand to heal (?:a|an)\s+((?:<symbol>[^<]+<\/symbol>\s*)+)companions?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phaseName = match[1].toUpperCase();
        const startPhase = `START_OF_${phaseName}`;
        const discardFilters = parseClassFilters(`${match[2]} card`);
        const healFilters = parseClassFilters(`${match[3]} companion`);
        if (discardFilters.length === 0 || healFilters.length === 0) continue;
        if (!healFilters.includes('COMPANION')) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-discard-heal`,
            phases: [startPhase],
            optional: true,
            cost: [
                {
                    discardFromHand: 1,
                    discardFromHandFilters: [discardFilters],
                },
            ],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    target: [healFilters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * At the start of the [phase] phase, if you have N or more cards in hand,
 * you may spot X and discard your hand to add twilightY.
 * (Oath Sworn 11R91 — fragment sûr.)
 */
function parseStartOfPhaseDiscardHandTwilightAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of the (\w+) phase,\s*if you have (\d+) or more cards in hand,\s*you may spot ((?:a|an|\d+)\s+[^,.]+?)\s+and discard your hand to add <symbol>twilight(\d+)<\/symbol>\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phaseName = match[1].toUpperCase();
        const startPhase = `START_OF_${phaseName}`;
        const minHand = parseInt(match[2], 10);
        const twilight = parseInt(match[4], 10);
        if (
            !Number.isFinite(minHand) ||
            minHand <= 0 ||
            !Number.isFinite(twilight) ||
            twilight <= 0
        ) {
            continue;
        }
        const spot = parseWhileSpotSubject(match[3]);
        if (!spot) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-discard-hand`,
            phases: [startPhase],
            optional: true,
            cost: [
                {
                    spotHand: minHand,
                    spot: [
                        {
                            count: spot.count,
                            target: spot.target,
                        },
                    ],
                    discardEntireHand: true,
                },
            ],
            effects: [{ type: 'ADD_TWILIGHT', count: twilight }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Parse abilities pour Type=SITE.
 * Ne réutilise pas parseAbilities entier : familles élargies une par une.
 */
/**
 * Site Regroup: Exert your Gollum or your Sméagol to play the fellowship's next site.
 */
function parseSiteRegroupPlayNextSiteAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?Regroup:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert ([\s\S]+?) to play the fellowship[''\u2019]?s next site\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const subject = parseExertSubject(match[1].trim());
        if (!subject) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-play-next`,
            phases: ['REGROUP'],
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: subject.target,
                            ...(subject.mode ? { mode: subject.mode } : {}),
                        },
                    ],
                },
            ],
            effects: [{ type: 'PLAY_NEXT_SITE', from: 'SITES_DECK' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * When you play this companion, you may play the fellowship's next site.
 * (Ranger of Westernesse…)
 */
function parseWhenPlayedMayPlayNextSiteAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When you play this(?:\s+companion)?,\s*you may play the fellowship[''\u2019]?s next site\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-play-next-site`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [{ type: 'PLAY_NEXT_SITE', from: 'SITES_DECK' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Phase: If Name / this companion is at a [terrain] site, exert him/it to play
 * the fellowship's next site. (Madril…)
 */
function parsePhaseAtSiteExertPlayNextSiteAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const phaseTok =
        '(?:\\*\\*|<(?:keyword)>)(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?(?:\\s*</(?:keyword)>)?(?:\\*\\*)?';
    const nameTok =
        '([A-ZÀ-Ÿ][a-zà-ÿéèêëàâäùûüôöîïç\'’-]+|this companion|this minion)';
    const re = new RegExp(
        `${phaseTok}\\s*If\\s+${nameTok}\\s+is at an?\\s+([^,]+?)\\s+site,\\s*exert\\s+(?:him|her|it)\\s+to play the fellowship[''\\u2019]?s next site\\.`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = (match[1] || '').toUpperCase();
        const whoRaw = (match[2] || '').trim();
        const siteKw = parseSiteLocationKeyword(match[3] || '');
        if (!phase || !siteKw) continue;
        const isThis = /^this (?:companion|minion)$/i.test(whoRaw);
        if (!isThis) {
            if (!isProperNameToken(whoRaw)) continue;
            // Nom propre : uniquement sur la carte du même titre.
            if (
                !cardTitle ||
                whoRaw.toLowerCase() !== cardTitle.toLowerCase()
            ) {
                continue;
            }
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:phase-at-site-play-next`,
            phases: [phase],
            cost: [
                {
                    exert: [{ count: 1, target: 'SELF' }],
                },
            ],
            requiresAtSiteKeyword: siteKw,
            effects: [{ type: 'PLAY_NEXT_SITE', from: 'SITES_DECK' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Skirmish: If this minion is at a [terrain] site, exert it to exert a companion
 * it is skirmishing. (Unyielding Goblin…)
 */
function parseSkirmishAtSiteExertExertSkirmishingAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?Skirmish:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*If this minion is at an?\s+([^,]+?)\s+site,\s*exert it to exert a companion it is skirmishing\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1] || '');
        if (!siteKw) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:skirmish-at-site-exert-skirmishing`,
            phases: ['SKIRMISH'],
            cost: [
                {
                    exert: [{ count: 1, target: 'SELF' }],
                },
            ],
            requiresAtSiteKeyword: siteKw,
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: 'SKIRMISHING',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * The fellowship's current site gains underground.
 * (Skulking Goblin…)
 */
function parseCurrentSiteGainsKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /The fellowship[''\u2019]?s current site gains\s+(?:\*\*|<(?:keyword)>)?([A-Za-z][A-Za-z-]*)\.?(?:\*\*|<\/(?:keyword)>)?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1] || '');
        if (!siteKw) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:current-site-gains`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'GRANT_SITE_KEYWORD',
                    keyword: siteKw,
                    currentSite: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * When you play this possession, you may exert a companion.
 * (Orc Hammer…)
 */
function parseWhenPlayedMayExertCompanionAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /When you play this(?:\s+possession)?,\s*you may exert a companion\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may-exert-companion`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: [['COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Long Battle Bow… : you may make the Free Peoples player exert his or her man.
    // Le FP choisit et affaiblit (pas le joueur qui pose la carte).
    const fpManRe =
        /When you play this(?:\s+possession)?,\s*you may make the Free Peoples player exert (?:a |his or her |their )?man\.?/gi;
    while ((match = fpManRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may-fp-exert-man`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: [['MAN']],
                    chooser: 'FREE_PEOPLE',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Bearer is an Archer / Bearer is fierce. (Long Battle Bow…)
 * Mot-clé permanent tant que l’attachement est en jeu.
 */
function parseBearerIsKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+|fierce|archer|muster)\\.?)';
    const re = new RegExp(`Bearer is an?\\s+${kwTail}`, 'gi');
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const grant = parseWhileKeywordGrant(match[1]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:bearer-is-kw`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'BEARER',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Make an [culture] minion strength +N for each underground site you can spot.
 * (Conquered Halls…) — event, phase = colonne Class.
 */
function parseStandaloneMakePerSiteKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Make\s+(?:a|an)\s+([\s\S]+?)\s+strength\s*\+\s*(\d+)\s+for each\s+([a-z-]+)\s+site you can spot\.?$/i
    );
    if (!match) return [];
    if (/\b(and|or|each)\b/i.test(match[1])) return [];
    const filters = parseClassFilters(match[1]);
    if (filters.length === 0) return [];
    const value = parseInt(match[2], 10);
    if (!Number.isFinite(value) || value <= 0) return [];
    const siteKw = parseSiteLocationKeyword(match[3] || '');
    if (!siteKw) return [];
    return [
        {
            id: `${cardId || 'ability'}:0:make-per-site-kw`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                    expiresAtPhase: 'SKIRMISH',
                    perSpotSiteKeyword: { keyword: siteKw },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * « For each dwelling and forest site on the adventure path, make a Hobbit strength +1. »
 * (Concerning Hobbits…) — compte chaque site matchant au moins un terrain.
 */
function parseForEachPathSiteKeywordsMakeStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const multiTerrain =
        '[\\w-]+(?:\\s*,\\s*[\\w-]+)*(?:\\s+(?:and|or)\\s+[\\w-]+)+';
    const match = working.match(
        new RegExp(
            `^For each (${multiTerrain}) site on the adventure path,\\s*make\\s+(?:a|an)\\s+([\\s\\S]+?)\\s+strength\\s*\\+\\s*(\\d+)\\.?$`,
            'i'
        )
    );
    if (!match) return [];
    if (/\b(and|or|each|who|whose)\b/i.test(match[2])) return [];
    const terrains = match[1]
        .split(/,|\band\b|\bor\b/i)
        .map((t) => parseSiteLocationKeyword(t.trim()))
        .filter((t): t is string => Boolean(t));
    if (terrains.length < 2) return [];
    const filters = parseClassFilters(match[2]);
    if (filters.length === 0) return [];
    const value = parseInt(match[3], 10);
    if (!Number.isFinite(value) || value <= 0) return [];
    return [
        {
            id: `${cardId || 'ability'}:0:for-each-path-terrains`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                    expiresAtPhase: 'SKIRMISH',
                    perSpotSiteKeywords: { keywords: terrains },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * « Each time [Name|this minion] wins a skirmish, you may play the fellowship's next site. »
 * (Úlairë Toldëa…)
 */
function parseWinsSkirmishPlayNextSiteAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*you may play the fellowship[''\u2019]?s next site\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:wins-play-next-site`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [],
            effects: [{ type: 'PLAY_NEXT_SITE', from: 'SITES_DECK' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Each time your Wraith minion wins a skirmish, you may discard this
 * condition to discard a Free Peoples condition from play. »
 * (Dark Wings…)
 */
function parseWinsSkirmishDiscardSelfDiscardFpConditionAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time ([\s\S]+?) wins a skirmish,\s*you may discard this(?:\s+(?:condition|possession|card))?\s+to discard (?:a|an) Free Peoples condition(?:\s+from play)?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const winnerParsed = parseWinsSkirmishWinner(
            match[1].trim(),
            cardTitle
        );
        if (!winnerParsed) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:wins-discard-self-fp-cond`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: winnerParsed.winner,
                ...(winnerParsed.yours ? { yours: true } : {}),
            },
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'DISCARD',
                    count: 1,
                    target: [['FREE_PEOPLES', 'CONDITION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Each time a companion is killed in a skirmish involving a Nazgûl, add a burden. »
 * (Drawn to its Power…)
 */
function parseCompanionKilledInSkirmishInvolvingBurdenAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    const re =
        /Each time a companion is killed in a skirmish involving (?:a|an)\s+([\s\S]+?),\s*add (a|an|one|\d+) burdens?\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        const filters = parseClassFilters(match[1].trim());
        if (filters.length === 0) continue;
        const n = parseBurdenWord(match[2]);
        if (!n) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:dies-involving-burden`,
            phases: ['RESPONSE'],
            optional: false,
            trigger: {
                type: 'CHARACTER_DIES',
                target: [['COMPANION']],
                involving: [filters],
            },
            cost: [],
            effects: [{ type: 'ADD_BURDENS', count: n }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * At the start of the maneuver phase, the Free Peoples player must add a burden
 * or discard N cards from hand. (Pelennor Flat…)
 */
function parseSiteStartOfManeuverFpChoiceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    const re =
        /At the start of the maneuver phase,\s*the Free Peoples player must add a burden or discard (\d+|a|one|two|three)\s+cards? from hand\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        const discardCount = parseBurdenWord(match[1]);
        if (!discardCount) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-start-maneuver-fp`,
            phases: ['START_OF_MANEUVER'],
            cost: [],
            effects: [
                {
                    type: 'CHOOSE_ONE',
                    chooser: 'FREE_PEOPLE',
                    options: [
                        {
                            label: 'Ajouter un fardeau',
                            effects: [{ type: 'ADD_BURDENS', count: 1 }],
                        },
                        {
                            label: `Défausser ${discardCount} carte${discardCount > 1 ? 's' : ''} de sa main`,
                            effects: [
                                {
                                    type: 'DISCARD_FROM_HAND',
                                    count: discardCount,
                                },
                            ],
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

export function parseSiteAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] | undefined {
    if (!text) return undefined;
    const abilities: Record<string, unknown>[] = [];
    parseSiteMoveAbilities(text, cardId).forEach((ability, index) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${index}:site-move`,
        });
    });
    parseSiteForbidSkirmishAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-forbid-skirmish`,
        });
    });
    parseSiteEachKeywordAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-each-kw`,
        });
    });
    parseSiteRegroupPlayNextSiteAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-play-next`,
        });
    });
    parseSiteArcheryTotalAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-archery`,
        });
    });
    parseSiteBearingHandWeaponKeywordAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}:site-bearing-hw`,
            });
        }
    );
    parseSiteStartOfManeuverFpChoiceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}:site-start-maneuver`,
            });
        }
    );
    parseSiteStartOfFellowshipAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-start-fp`,
        });
    });
    parseSiteStartOfRegroupAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-start-regroup`,
        });
    });
    parseSiteEachTwilightCostAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-each-twilight`,
        });
    });
    parseSiteGainsAmbushAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-gains-ambush`,
        });
    });
    parseSiteAssignLimitAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-assign-limit`,
        });
    });
    parseSiteSkirmishingMinionsStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}:site-skirmish-str`,
            });
        }
    );
    parseSitePhaseAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-phase`,
        });
    });
    parseSiteEachTimeAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-each-time`,
        });
    });
    parseSiteMountDoomAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-mount-doom`,
        });
    });
    parseSiteEachHunterStrengthAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-hunter-str`,
        });
    });
    parseSiteNamedTwilightCostAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-named-twilight`,
        });
    });
    parseRoamingPenaltyAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-roaming-penalty`,
        });
    });
    parseSitePassiveRestAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}:site-passive-rest`,
        });
    });
    return abilities.length > 0 ? abilities : undefined;
}

/**
 * Each time (sites set 11+) :
 * Slag Mounds (companion killed → burden) ; Heights (Gandalf wins → may discard) ;
 * Starkhorn (Dwarf wins → may draw).
 * Trollshaw : YOU_PLAY optionnel « on your companion ».
 */
function parseSiteEachTimeAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();

    let match: RegExpExecArray | null;

    // Trollshaw Forest : « Each time you play an artifact or possession on
    // your companion, you may draw a card. »
    const youPlayDrawRe =
        /Each time you play (?:a|an)\s+(.+?)\s+on your companion,\s*you may draw (a|an|one|\d+) cards?\./gi;
    while ((match = youPlayDrawRe.exec(plain)) !== null) {
        const playedRaw = match[1].trim();
        const playedFilters = playedRaw
            .split(/\s+or\s+/i)
            .map((part) => parseClassFilters(part.trim()))
            .filter((filters) => filters.length > 0);
        if (playedFilters.length === 0) continue;
        const n = parseBurdenWord(match[2]);
        if (!n) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-you-play-draw`,
            phases: ['RESPONSE'],
            optional: true,
            responsePlayer: 'FREE_PEOPLE',
            trigger: {
                type: 'YOU_PLAY',
                played: playedFilters,
                onCompanion: true,
            },
            cost: [],
            effects: [{ type: 'DRAW', count: n }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const killedRe =
        /Each time a companion is killed,\s*add (a|an|one|\d+) burdens?\./gi;
    while ((match = killedRe.exec(plain)) !== null) {
        const n = parseBurdenWord(match[1]);
        if (!n) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-dies-burden`,
            phases: ['RESPONSE'],
            optional: false,
            trigger: {
                type: 'CHARACTER_DIES',
                target: [['COMPANION']],
            },
            cost: [],
            effects: [{ type: 'ADD_BURDENS', count: n }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const heightsRe =
        /Each time a\s+(.+?)\s+wins a skirmish,\s*the Free Peoples player may discard a condition from play\./gi;
    while ((match = heightsRe.exec(text)) !== null) {
        const filters = parseClassFilters(match[1].trim());
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-wins-discard`,
            phases: ['RESPONSE'],
            optional: true,
            responsePlayer: 'FREE_PEOPLE',
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: [filters],
            },
            cost: [],
            effects: [
                {
                    type: 'DISCARD',
                    count: 1,
                    target: [['CONDITION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Starkhorn : « Each time your Dwarf wins a skirmish, you may draw a card. »
    // « you » sur site = Peuples Libres (CR).
    const winsDrawRe =
        /Each time (?:your\s+)?(.+?)\s+wins a skirmish,\s*you may draw (a|an|one|\d+) cards?\./gi;
    while ((match = winsDrawRe.exec(text)) !== null) {
        const filters = parseClassFilters(match[1].trim());
        if (filters.length === 0) continue;
        const n = parseBurdenWord(match[2]);
        if (!n) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-wins-draw`,
            phases: ['RESPONSE'],
            optional: true,
            responsePlayer: 'FREE_PEOPLE',
            trigger: {
                type: 'WINS_SKIRMISH',
                winner: [filters],
            },
            cost: [],
            effects: [{ type: 'DRAW', count: n }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Isengard Ruined : each time a follower is transferred → Shadow may exert companion ×2.
    // CSV : typo « transfered » — on accepte les deux orthographes (pas de rustine CSV).
    const ruinedRe =
        /Each time a follower is transferr?ed to a character,\s*the first Shadow player may exert a companion twice\./gi;
    while ((match = ruinedRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-follower-transfer`,
            phases: ['RESPONSE'],
            optional: true,
            responsePlayer: 'SHADOW',
            trigger: { type: 'FOLLOWER_TRANSFERRED' },
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 2,
                    target: [['COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * Mount Doom : Until the end of the game, sites in this region cannot be replaced.
 * Actif dès que le site est sur le chemin (Legacy Ruling 3).
 */
function parseSiteMountDoomAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    const re =
        /Until the end of the game,\s*sites in this region cannot be replaced\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-mount-doom`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'CANNOT_REPLACE_SITE',
                    player: 'ALL',
                    scope: 'SOURCE_REGION',
                    activeOnPath: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Westfold Village… : Each hunter character is strength +N.
 */
function parseSiteEachHunterStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each hunter (character|companion|minion) is strength ([+-]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const who = match[1].toUpperCase();
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        const target =
            who === 'CHARACTER'
                ? [['HUNTER']]
                : [['HUNTER', who]];
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-hunter-str`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Bridge of Khazad-dûm : The Balrog is twilight cost –N.
 * Nom propre uniquement (titre entier, ex. « The Balrog »).
 */
function parseSiteNamedTwilightCostAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text)
        .replace(/\*\*/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    // Titre propre en tête de phrase (pas « Each companion… »).
    const re =
        /(?:^|[.]\s+)((?:The\s+)?[A-ZÀ-ŸÉ][A-Za-zÀ-ÿ'’\-]*(?:\s+[A-ZÀ-ŸÉ][A-Za-zÀ-ÿ'’\-]*)*) is twilight cost ([+–\-−]\d+)\.?/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(plain)) !== null) {
        const name = match[1].trim();
        if (/^(Each|A|An|Your)\b/.test(name)) continue;
        if (/\b(companion|minion|character|hunter|orc)\b/i.test(name)) {
            continue;
        }
        const value = parseInt(match[2].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-named-twilight`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value,
                    target: [[name]],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]).replace(/^\.\s*/, ''),
        });
    }
    return found;
}

/**
 * Capacités de phase actives sur sites (set 11+) :
 * Ettenmoors (Skirmish exert → force) ; Watch-tower (Maneuver discard random) ;
 * Emyn Muil (Maneuver → fierce).
 * Pas encore : Dol Guldur (choix condition par les PL) ; play Nazgûl / –N.
 */
function parseSitePhaseAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    const ettenmoorsRe =
        /(?:\*\*|<(?:keyword)>)?Skirmish:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert your character\s*\(except an enduring character\),?\s*to make it strength \+(\d+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = ettenmoorsRe.exec(text)) !== null) {
        const value = parseInt(match[1], 10);
        if (!Number.isFinite(value) || value <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-skirmish`,
            phases: ['SKIRMISH'],
            cost: [
                {
                    exert: [
                        {
                            count: 1,
                            target: [['CHARACTER']],
                            mode: 'DESIGNATION',
                            excludeKeywords: ['ENDURING'],
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'COST_TARGET',
                    expiresAtPhase: 'SKIRMISH',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const watchTowerRe =
        /(?:\*\*|<(?:keyword)>)?Maneuver:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert your\s+(.+?)\s+to discard a card at random from the Free Peoples player's hand\./gi;
    while ((match = watchTowerRe.exec(text)) !== null) {
        // parseClassFilters garde les <symbol> ; parseExertSubject les efface.
        const filters = parseClassFilters(match[1].trim());
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-maneuver`,
            phases: ['MANEUVER'],
            cost: [
                {
                    exert: [
                        {
                            count: 1,
                            target: [filters],
                            mode: 'DESIGNATION',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'DISCARD_FROM_HAND',
                    count: 1,
                    atRandom: true,
                    whose: 'FREE_PEOPLES',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Wold Battlefield : Exert your Man (except enduring) → damage +1.
    const woldRe =
        /(?:\*\*|<(?:keyword)>)?Skirmish:?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert your Man\s*\(except an enduring Man\),?\s*to make him or her\s+(?:\*\*|<(?:keyword)>)?damage\s*\+\s*1\.?(?:\*\*|<\/(?:keyword)>)?/gi;
    // Aussi « **Plains. Skirmish:** Exert… » (phase dans le même gras).
    const woldInlineRe =
        /Skirmish:?\s*(?:\*\*)?\s*Exert your Man\s*\(except an enduring Man\),?\s*to make him or her\s+(?:\*\*)?damage\s*\+\s*1\.?(?:\*\*)?/gi;
    const pushWold = (raw: string) => {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-wold`,
            phases: ['SKIRMISH'],
            cost: [
                {
                    exert: [
                        {
                            count: 1,
                            target: [['MAN']],
                            mode: 'DESIGNATION',
                            excludeKeywords: ['ENDURING'],
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_KEYWORD',
                    keyword: 'DAMAGE +1',
                    target: 'COST_TARGET',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(raw),
        });
    };
    while ((match = woldRe.exec(text)) !== null) {
        pushWold(match[0]);
    }
    if (found.every((a) => !String(a.id).includes('site-phase-wold'))) {
        while ((match = woldInlineRe.exec(text)) !== null) {
            pushWold(match[0]);
        }
    }

    // Shores of Nen Hithoel : Shadow: Spot 5 orc Orcs → prevent move again.
    const shoresRe =
        /Shadow:?\s*(?:<\/keyword>)?(?:\*\*)?\s*Spot\s+(\d+)\s+((?:<symbol>[^<]+<\/symbol>\s*)+)Orcs?\s+to prevent the fellowship from moving again this turn\.?/gi;
    while ((match = shoresRe.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        if (!Number.isFinite(count) || count <= 0) continue;
        // Le symbole suffit (évite ORC×2 via « Orc » collé après).
        const filters = parseClassFilters(match[2].trim());
        if (filters.length === 0) continue;
        if (!filters.includes('ORC')) filters.push('ORC');
        if (!filters.includes('MINION')) filters.push('MINION');
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-prevent-move`,
            phases: ['SHADOW'],
            // Toaster Ombre (pas de projection) — entorse UX, voir sitePhaseAbility.
            optional: true,
            responsePlayer: 'SHADOW',
            cost: [
                {
                    spot: [
                        {
                            count,
                            target: [filters],
                        },
                    ],
                },
            ],
            effects: [{ type: 'PREVENT_MOVE_AGAIN' }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Slopes of Orodruin : Shadow: Remove N twilight and discard N FP cards from hand → draw.
    const slopesDrawRe =
        /Shadow:?\s*(?:<\/keyword>)?(?:\*\*)?\s*Remove\s+(?:<symbol>twilight(\d+)<\/symbol>|(\d+)\s+twilight)\s+and discard\s+(\d+)\s+Free Peoples cards? from hand to draw a card\.?/gi;
    while ((match = slopesDrawRe.exec(text)) !== null) {
        const twilight = parseInt(match[1] || match[2], 10);
        const discardCount = parseInt(match[3], 10);
        if (
            !Number.isFinite(twilight) ||
            twilight <= 0 ||
            !Number.isFinite(discardCount) ||
            discardCount <= 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-slopes`,
            phases: ['SHADOW'],
            optional: true,
            responsePlayer: 'SHADOW',
            cost: [
                {
                    removeTwilight: twilight,
                    discardFromHand: discardCount,
                    discardFromHandKind: 'FREE_PEOPLE',
                },
            ],
            effects: [{ type: 'DRAW', count: 1 }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Dol Guldur : Regroup: Exert your minion and remove a threat → FP discard condition.
    const dolGuldurRe =
        /Regroup:?\s*(?:<\/keyword>)?(?:\*\*)?\s*Exert your minion and remove a threat to make the Free Peoples player discard one of his or her conditions\.?/gi;
    while ((match = dolGuldurRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-dol-guldur`,
            phases: ['REGROUP'],
            optional: true,
            responsePlayer: 'SHADOW',
            cost: [
                {
                    exert: [
                        {
                            count: 1,
                            target: [['MINION']],
                            mode: 'DESIGNATION',
                        },
                    ],
                    removeThreats: 1,
                },
            ],
            effects: [
                {
                    type: 'DISCARD',
                    count: 1,
                    target: [['CONDITION', 'FREE_PEOPLE']],
                    chooser: 'FREE_PEOPLE',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Northern Pelennor : Shadow: Make your lurker minion lose lurker until regroup.
    const pelennorLurkerRe =
        /Shadow:?\s*(?:<\/keyword>)?(?:\*\*)?\s*Make your lurker minion lose\s*(?:\*\*|<keyword>)?lurker(?:\*\*|<\/keyword>)?\s*until the regroup phase\.?/gi;
    while ((match = pelennorLurkerRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-lose-lurker`,
            phases: ['SHADOW'],
            cost: [
                {
                    spot: [
                        {
                            count: 1,
                            target: [['LURKER', 'MINION']],
                            mode: 'DESIGNATION',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'SUPPRESS_KEYWORD',
                    keyword: 'LURKER',
                    target: 'COST_TARGET',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Famille « Shadow: play… » : jouer une carte fait partie de l’action.
    const shadowPlayPrefix = 'Shadow:?\\s*(?:<\\/keyword>)?(?:\\*\\*)?\\s*';

    // The Angle : jouer un Nazgûl (ou repérer N compagnons et défausser
    // M cartes de ta main) pour piocher. Deux modes = deux capacités.
    const angleRe = new RegExp(
        `${shadowPlayPrefix}Play a Nazg(?:û|u)l \\(or spot (\\d+) companions and discard (\\d+) cards? from hand\\) to draw (a|an|one|two|\\d+) cards?\\.`,
        'gi'
    );
    while ((match = angleRe.exec(text)) !== null) {
        const spotCount = parseInt(match[1], 10);
        const discardCount = parseInt(match[2], 10);
        const drawCount = parseBurdenWord(match[3]);
        if (
            !Number.isFinite(spotCount) ||
            spotCount <= 0 ||
            !Number.isFinite(discardCount) ||
            discardCount <= 0 ||
            !drawCount
        ) {
            continue;
        }
        const text = stripAbilityMarkup(match[0]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-angle-play`,
            phases: ['SHADOW'],
            responsePlayer: 'SHADOW',
            cost: [],
            effects: [
                { type: 'PLAY_FROM_HAND', target: [['NAZGUL']] },
                { type: 'DRAW', count: drawCount },
            ],
            source: 'SELF',
            text,
        });
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-angle-discard`,
            phases: ['SHADOW'],
            responsePlayer: 'SHADOW',
            cost: [
                {
                    spot: [
                        {
                            count: spotCount,
                            target: [['COMPANION']],
                            mode: 'CONDITION',
                        },
                    ],
                    discardFromHand: discardCount,
                },
            ],
            effects: [{ type: 'DRAW', count: drawCount }],
            source: 'SELF',
            text,
        });
    }

    // Buckland Homestead : jouer un Nazgûl pour défausser une situation en jeu.
    const bucklandRe = new RegExp(
        `${shadowPlayPrefix}Play a Nazg(?:û|u)l to discard a condition from play\\.`,
        'gi'
    );
    while ((match = bucklandRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-buckland`,
            phases: ['SHADOW'],
            responsePlayer: 'SHADOW',
            cost: [],
            effects: [
                { type: 'PLAY_FROM_HAND', target: [['NAZGUL']] },
                { type: 'DISCARD', count: 1, target: [['CONDITION']] },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Expanding Marshland : si (séides + crépuscule) ≤ N, jouer un séide à −M.
    const marshlandRe = new RegExp(
        `${shadowPlayPrefix}If the total number of minions and twilight tokens is (\\d+) or fewer, play a minion at twilight cost\\s*[-–—−](\\d+)\\.`,
        'gi'
    );
    while ((match = marshlandRe.exec(text)) !== null) {
        const maxTotal = parseInt(match[1], 10);
        const reduce = parseInt(match[2], 10);
        if (
            !Number.isFinite(maxTotal) ||
            maxTotal < 0 ||
            !Number.isFinite(reduce) ||
            reduce <= 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-marshland`,
            phases: ['SHADOW'],
            responsePlayer: 'SHADOW',
            requiresMinionsPlusTwilightAtMost: maxTotal,
            cost: [],
            effects: [
                {
                    type: 'PLAY_FROM_HAND',
                    target: [['MINION']],
                    twilightReduce: reduce,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Woody-End : retirer N fardeau(x) pour jouer un Nazgûl depuis la défausse.
    const woodyEndRe = new RegExp(
        `${shadowPlayPrefix}Remove (a|an|one|two|\\d+) burdens? to play a Nazg(?:û|u)l from your discard pile\\.`,
        'gi'
    );
    while ((match = woodyEndRe.exec(text)) !== null) {
        const burdens = parseBurdenWord(match[1]);
        if (!burdens) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-woody-end`,
            phases: ['SHADOW'],
            responsePlayer: 'SHADOW',
            cost: [{ removeBurdens: burdens }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    from: 'DISCARD',
                    target: [['NAZGUL']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Emyn Muil : Maneuver: Remove <twilightN> and exert your minion that is
    // not fierce to make that minion fierce until the regroup phase.
    const emynRe =
        /Maneuver:?\s*(?:<\/keyword>)?(?:\*\*)?\s*Remove\s*<symbol>twilight(\d+)<\/symbol>\s+and\s+exert\s+your\s+(.+?)\s+that\s+is\s+not\s+([A-Za-z-]+)\s+to\s+make\s+(?:that|the)\s+[A-Za-z-]+\s+(?:\*\*|<keyword>)?([A-Za-z-]+)(?:\*\*|<\/keyword>)?\s+until\s+the\s+regroup\s+phase\.?/gi;
    while ((match = emynRe.exec(text)) !== null) {
        const twilight = parseInt(match[1], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        const filters = parseClassFilters(match[2].trim());
        if (filters.length === 0) continue;
        const excluded = normalizeParsedKeyword(match[3]);
        const granted = normalizeParsedKeyword(match[4]);
        // « not fierce … make fierce » : même mot-clé des deux côtés.
        if (!excluded || !granted || excluded !== granted) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-phase-maneuver-keyword`,
            phases: ['MANEUVER'],
            cost: [
                {
                    removeTwilight: twilight,
                    exert: [
                        {
                            count: 1,
                            target: [filters],
                            mode: 'DESIGNATION',
                            excludeKeywords: [excluded],
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_KEYWORD',
                    keyword: granted,
                    target: 'COST_TARGET',
                    expiresAtPhase: 'REGROUP',
                },
            ],
            source: 'SELF',
            // Garder « twilightN » lisible (stripAbilityMarkup efface le symbole).
            text: match[0]
                .replace(/<[^>]+>/g, (tag) =>
                    /^<symbol>$/i.test(tag) || /^<\/symbol>$/i.test(tag)
                        ? ''
                        : ' '
                )
                .replace(/\*\*/g, '')
                .replace(/\s+/g, ' ')
                .replace(/\s+\./g, '.')
                .trim(),
        });
    }

    return found;
}

/**
 * Passifs sites (reste 12–18) : Fords / Great Gates / Nurn / Streets / Redhorn.
 */
function parseSitePassiveRestAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text).replace(/\*\*/g, ' ');
    let match: RegExpExecArray | null;

    // Fords of Isen
    const fordsRe =
        /Each character is strength ([+-]\d+) for each card borne by that character\.?/gi;
    while ((match = fordsRe.exec(plain)) !== null) {
        const value = parseInt(match[1], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-fords`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [['CHARACTER']],
                    perBorneCards: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // The Great Gates
    const gatesRe =
        /While a player can spot more companions than minions, each minion is strength ([+-]\d+)\.?/gi;
    while ((match = gatesRe.exec(plain)) !== null) {
        const value = parseInt(match[1], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-great-gates`,
            phases: [],
            trigger: { type: 'WHILE', moreCompanionsThanMinions: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [['MINION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Nurn
    const nurnRe =
        /While you control this site, each of your hunter minions is strength ([+-]\d+)\.?/gi;
    while ((match = nurnRe.exec(plain)) !== null) {
        const value = parseInt(match[1], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-nurn`,
            phases: [],
            trigger: { type: 'WHILE', controlThisSite: true },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [['HUNTER', 'MINION']],
                    ownerIsSiteController: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Chamber of Mazarbul : « The Free Peoples player may transfer Free
    // Peoples artifacts and possessions at no twilight cost. »
    if (
        /The Free Peoples player may transfer Free Peoples artifacts and possessions at no twilight cost\.?/i.test(
            plain
        )
    ) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-chamber`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'FREE_FP_ATTACHMENT_TRANSFER',
                    target: [['ARTIFACT'], ['POSSESSION']],
                },
            ],
            source: 'SELF',
            text: 'The Free Peoples player may transfer Free Peoples artifacts and possessions at no twilight cost.',
        });
    }

    // Harrowdale : « Until the regroup phase, each minion skirmishing a
    // <culture> companion loses <keyword> and cannot gain <keyword>. »
    // En Standard, « jusqu’au regroupement » = tant qu’on est sur le site :
    // le tour acharné se rejoue à chaque site. Passif de suppression
    // conditionnelle, lu au calcul des mots-clés.
    const harrowdaleRe =
        /Until the regroup phase,\s*each minion skirmishing a\s+(.+?)\s+companion loses\s+([A-Za-z-]+)\s+and cannot gain\s+([A-Za-z-]+)\.?/gi;
    while ((match = harrowdaleRe.exec(plain)) !== null) {
        const loseKw = match[2].trim().toUpperCase();
        const gainKw = match[3].trim().toUpperCase();
        if (!loseKw || loseKw !== gainKw) continue;
        // Filtre d’adversaire : culture / race en MAJUSCULES (les filtres
        // de culture du convertisseur sont normalisés en capitales).
        const opponentFilters = parseClassFilters(match[1].trim()).map(
            (filter) => filter.toUpperCase()
        );
        if (opponentFilters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-harrowdale`,
            phases: [],
            trigger: {
                type: 'WHILE',
                skirmishing: { target: [opponentFilters] },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: loseKw,
                    target: [['MINION']],
                    suppress: true,
                    skirmishingHostedByEffect: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Streets of Bree
    if (
        /While the fellowship is at this site, followers cannot be transferred to a character\.?/i.test(
            plain
        )
    ) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-streets`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [{ type: 'FORBID_FOLLOWER_TRANSFER' }],
            source: 'SELF',
            text: 'While the fellowship is at this site, followers cannot be transferred to a character.',
        });
    }

    // Redhorn Pass
    if (
        /Culture tokens cannot be added, removed, or reinforced\.?/i.test(plain)
    ) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-redhorn`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [{ type: 'FORBID_CULTURE_TOKEN_CHANGES' }],
            source: 'SELF',
            text: 'Culture tokens cannot be added, removed, or reinforced.',
        });
    }

    // Steward's Tomb
    if (
        /Wounds cannot be prevented or healed\.?\s*Burdens cannot be removed\.?/i.test(
            plain
        )
    ) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-stewards-tomb`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                { type: 'FORBID_HEAL' },
                { type: 'FORBID_WOUND_PREVENTION' },
                { type: 'FORBID_REMOVE_BURDENS' },
            ],
            source: 'SELF',
            text: 'Wounds cannot be prevented or healed. Burdens cannot be removed.',
        });
    }

    // Foot of Mount Doom : défausse → retiré du jeu.
    if (
        /Each card that is about to be placed into the discard pile is removed from the game instead\.?/i.test(
            plain
        )
    ) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-foot-mount-doom`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [{ type: 'REMOVE_FROM_GAME_INSTEAD_OF_DISCARD' }],
            source: 'SELF',
            text: 'Each card that is about to be placed into the discard pile is removed from the game instead.',
        });
    }

    // Breeding pit of Isengard : first hunter minion each Shadow phase −N.
    const breedingRe =
        /The twilight cost of the first hunter minion played each Shadow phase is\s*[–\-−](\d+)\.?/gi;
    while ((match = breedingRe.exec(plain)) !== null) {
        const value = -parseInt(match[1], 10);
        if (!Number.isFinite(value) || value >= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-breeding-pit`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value,
                    target: [['HUNTER', 'MINION']],
                    firstHunterMinionEachShadowPhase: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Hill of Sight : While spot 3 minions (or 6 companions) → unbound −N resistance.
    const hillRe =
        /While you can spot (\d+) minions? \(or (\d+) companions?\),\s*each unbound companion is resistance\s*([+\-–−]\d+)\.?/gi;
    while ((match = hillRe.exec(plain)) !== null) {
        const minions = parseInt(match[1], 10);
        const companions = parseInt(match[2], 10);
        const value = parseInt(match[3].replace(/[–−]/g, '-'), 10);
        if (
            !Number.isFinite(minions) ||
            minions <= 0 ||
            !Number.isFinite(companions) ||
            companions <= 0 ||
            !Number.isFinite(value) ||
            value === 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-hill-of-sight`,
            phases: [],
            trigger: {
                type: 'WHILE',
                spotAny: [
                    { count: minions, target: [['MINION']] },
                    { count: companions, target: [['COMPANION']] },
                ],
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'RESISTANCE',
                    value,
                    target: [['UNBOUND', 'COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Rohan Uplands : during archery, [culture] minions cannot take wounds.
    const uplandsArcheryRe =
        /During the archery phase,\s*((?:<symbol>[^<]+<\/symbol>\s*)+)minions cannot take wounds\.?/gi;
    while ((match = uplandsArcheryRe.exec(text)) !== null) {
        const filters = parseClassFilters(match[1].trim());
        if (filters.length === 0) continue;
        if (!filters.includes('MINION')) filters.push('MINION');
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-forbid-archery`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'FORBID_ARCHERY_WOUNDS',
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Doors of Durin : majority race companions strength −1 (until regroup ≈ site WHILE).
    const doorsRe =
        /Each companion of a race that has the most companions is strength\s*([+\-–−]\d+)(?:\s+until the regroup phase)?\.?/gi;
    while ((match = doorsRe.exec(plain)) !== null) {
        const value = parseInt(match[1].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-doors-of-durin`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [['COMPANION']],
                    majorityRaceCompanions: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * Début de fellowship (sites) — optional may :
 * heal N ; play from deck ; add burden / exert → play from deck.
 * « your » ou « the » fellowship phase (East Wall). Exert N → distinctTargets.
 * Pas encore : pile de mort (Pinnacle).
 */
function parseSiteStartOfFellowshipAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    // Garder le contenu des <symbol> (cultures) : stripAbilityMarkup les efface.
    const plain = text
        .replace(
            /<symbol>([^<]+)<\/symbol>/gi,
            (_, content: string) => ` ${String(content).toUpperCase()} `
        )
        .replace(/<\/?(?:keyword)[^>]*>/gi, '')
        .replace(/\*\*/g, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const healRe =
        /At the start of (?:your|the) fellowship phase,\s*you may heal (\d+|a|one|two|three)\s+([^.,]+?)\./gi;
    let match: RegExpExecArray | null;
    while ((match = healRe.exec(plain)) !== null) {
        const n = parseBurdenWord(match[1]);
        if (!n) continue;
        const filters = parseClassFilters(match[2]);
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-start-fp-heal`,
            phases: ['START_OF_FELLOWSHIP'],
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    ...(n > 1 ? { multiCount: n } : {}),
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const burdenPlayRe =
        /At the start of (?:your|the) fellowship phase,\s*you may add a burden to play (?:a|an)\s+(.+?)\s+from your draw deck\.?/gi;
    while ((match = burdenPlayRe.exec(plain)) !== null) {
        const filters = parseClassFilters(match[1]);
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-start-fp-burden-play`,
            phases: ['START_OF_FELLOWSHIP'],
            optional: true,
            cost: [{ addBurdens: 1 }],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    target: [filters],
                    from: 'DECK',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Pinnacle of Zirakzigil : début de FP — affaiblir N compagnons (distincts)
    // pour jouer un personnage d’une race donnée depuis la pile de mort.
    const deadPilePlayRe =
        /At the start of (?:your|the) fellowship phase,\s*you may exert (.+?) to play (?:a|an)\s+(.+?)\s+from your dead pile\.?/gi;
    while ((match = deadPilePlayRe.exec(plain)) !== null) {
        const subject = parseExertSubject(match[1].trim());
        if (!subject) continue;
        const playFilters = parseClassFilters(match[2]);
        if (playFilters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-start-fp-dead-pile-play`,
            phases: ['START_OF_FELLOWSHIP'],
            optional: true,
            cost: [
                {
                    exert: [exertSelectorFromSubject(subject)],
                },
            ],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    target: [playFilters],
                    from: 'DEAD_PILE',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const exertPlayRe =
        /At the start of (?:your|the) fellowship phase,\s*you may exert (.+?) to play (?:a|an)\s+(.+?)\s+from your draw deck\.?/gi;
    while ((match = exertPlayRe.exec(plain)) !== null) {
        const subject = parseExertSubject(match[1].trim());
        if (!subject) continue;
        const playFilters = parseClassFilters(match[2]);
        if (playFilters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-start-fp-exert-play`,
            phases: ['START_OF_FELLOWSHIP'],
            optional: true,
            cost: [
                {
                    exert: [exertSelectorFromSubject(subject)],
                },
            ],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    target: [playFilters],
                    from: 'DECK',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const playRe =
        /At the start of (?:your|the) fellowship phase,\s*you may play (?:a|an)\s+(.+?)\s+from your draw deck\.?/gi;
    while ((match = playRe.exec(plain)) !== null) {
        // Éviter de re-matcher les clauses déjà couvertes (burden / exert).
        const before = plain.slice(Math.max(0, match.index - 40), match.index);
        if (/\b(exert|burden)\b/i.test(before)) continue;
        const filters = parseClassFilters(match[1]);
        if (filters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-start-fp-play`,
            phases: ['START_OF_FELLOWSHIP'],
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    target: [filters],
                    from: 'DECK',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/**
 * At the start of each of your turns, you may heal another companion who has the Aragorn signet.
 * (Aragorn 1P365 — début de compagnie optionnel.)
 */
function parseStartOfEachTurnHealAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of each of your turns,\s*you may heal (another\s+[^.,]+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const subject = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!subject || !Array.isArray(subject.target)) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-turn-heal`,
            phases: ['START_OF_FELLOWSHIP'],
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    target: subject.target,
                    ...(subject.excludeSource ? { excludeSource: true } : {}),
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * At the start of each fellowship phase, you may add twilightN to reinforce
 * a [culture] token. (Tradesman From Lebennin…)
 */
function parseStartOfFellowshipReinforceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /At the start of each fellowship phase,\s*you may add\s*<symbol>twilight(\d+)<\/symbol>\s+to reinforce (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const twilight = parseInt(match[1], 10);
        const count = parseCultureTokenCount(match[2]);
        const culture = parseCultureTokenSpec(match[3]);
        if (
            !Number.isFinite(twilight) ||
            twilight <= 0 ||
            !count ||
            !culture
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:start-fp-reinforce`,
            phases: ['START_OF_FELLOWSHIP'],
            optional: true,
            cost: [{ addTwilight: twilight }],
            effects: [
                {
                    type: 'REINFORCE_CULTURE_TOKEN',
                    culture,
                    count,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Isenwash : At the start of the regroup phase, each Shadow player may
 * exert a minion to exert a companion.
 */
function parseSiteStartOfRegroupAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    const isenwashRe =
        /At the start of the regroup phase,\s*each Shadow player may exert a minion to exert a companion\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = isenwashRe.exec(plain)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-start-regroup-isenwash`,
            phases: ['START_OF_REGROUP'],
            optional: true,
            responsePlayer: 'SHADOW',
            cost: [
                {
                    exert: [
                        {
                            count: 1,
                            target: [['MINION']],
                            mode: 'DESIGNATION',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: [['COMPANION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * The minion archery total is +N for each companion in the fellowship over M.
 * (Anduin Banks…)
 */
function parseSiteArcheryTotalAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const overRe =
        /The minion archery total is \+(\d+) for each companion in the fellowship over (\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = overRe.exec(text)) !== null) {
        const value = parseInt(match[1], 10);
        const over = parseInt(match[2], 10);
        if (
            !Number.isFinite(value) ||
            value <= 0 ||
            !Number.isFinite(over) ||
            over < 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-archery-over`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_ARCHERY_TOTAL',
                    side: 'SHADOW',
                    value,
                    perCompanionOver: over,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    // North Undeep / Anduin River : The minion|fellowship archery total is –3.
    // Ne pas matcher le préfixe de « +N for each companion… » (Anduin Banks).
    const flatRe =
        /The (minion|fellowship) archery total is\s*([+−–-])\s*(\d+)\.?(?!\s*for each companion)/gi;
    while ((match = flatRe.exec(text)) !== null) {
        if (/for each companion/i.test(match[0])) continue;
        const side = /^fellowship$/i.test(match[1]) ? 'FREE_PEOPLE' : 'SHADOW';
        const sign = match[2] === '+' ? 1 : -1;
        const n = parseInt(match[3], 10);
        if (!Number.isFinite(n) || n <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-archery-flat`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_ARCHERY_TOTAL',
                    side,
                    value: sign * n,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each character bearing a hand weapon is Damage +N / strength +N.
 * (Moria Stairway / Helm's Gate…)
 */
function parseSiteBearingHandWeaponKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|damage\\s*\\+\\s*\\d+)\\.?)';
    const kwRe = new RegExp(
        `Each (?:character|(?:companion and minion)) bearing (?:a )?hand weapons? is\\s+${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = kwRe.exec(text)) !== null) {
        const grant = parseWhileKeywordGrant(match[1]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-bearing-hw`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: [['CHARACTER']],
                    bearing: [['HAND-WEAPON']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    const strRe =
        /Each (?:character|(?:companion and minion)) bearing (?:a )?hand weapons? is strength ([+-]\d+)\.?/gi;
    while ((match = strRe.exec(text)) !== null) {
        const value = parseInt(match[1], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-bearing-hw-str`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [['CHARACTER']],
                    bearing: [['HAND-WEAPON']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each companion is twilight cost +N. (East Road…)
 */
function parseSiteEachTwilightCostAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each (companion|minion) is twilight cost ([+-]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const who = match[1].toUpperCase();
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-each-twilight`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'TWILIGHT_COST',
                    value,
                    target: [[who]],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each [classe] minion gains ambush twilightN. (Pelennor Fields…)
 */
function parseSiteGainsAmbushAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each\s+([\s\S]+?)\s+gains\s+(?:<keyword>)?Ambush(?:<\/keyword>)?\s*(?:<symbol>)?twilight(\d+)(?:<\/symbol>)?\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const eachTarget = parseWhileEachClass(match[1]);
        if (!eachTarget) continue;
        const n = parseInt(match[2], 10);
        if (!Number.isFinite(n) || n <= 0 || n > 5) continue;
        // AMBUSH 4 n’existe pas dans le type — n’émettre que 1/2/3/5.
        if (n !== 1 && n !== 2 && n !== 3 && n !== 5) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-gains-ambush`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: `AMBUSH ${n}`,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * No more than N minion(s) can/may be assigned to each skirmish.
 * (Caras Galadhon…)
 */
function parseSiteAssignLimitAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /No more than (\d+|one) minions? (?:can|may) be assigned to each skirmish\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const n =
            /^one$/i.test(match[1]) ? 1 : parseInt(match[1], 10);
        if (!Number.isFinite(n) || n < 1) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-assign-limit`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'LIMIT_ASSIGN_MINIONS',
                    count: n,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Each unbound companion skirmishing more than N minion is strength +M.
 * (Flats of Rohan…)
 */
function parseSiteSkirmishingMinionsStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each (unbound companion) skirmishing more than (\d+) minions? is strength ([+-]\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const filters = parseClassFilters(match[1]);
        if (filters.length === 0) continue;
        const moreThan = parseInt(match[2], 10);
        const value = parseInt(match[3], 10);
        if (
            !Number.isFinite(moreThan) ||
            moreThan < 0 ||
            !Number.isFinite(value) ||
            value === 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-skirmish-str`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                    skirmishingMinionsAtLeast: moreThan + 1,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Site : Each [classe] is defender +N / fierce / Damage +N.
 * (Window on the West — unwounded gondor Man → defender +1.)
 */
function parseSiteEachKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+|fierce)\\.?)';
    const re = new RegExp(`Each\\s+([\\s\\S]+?)\\s+is\\s+${kwTail}`, 'gi');
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        if (/\b(and|or|may|at this site)\b/i.test(stripAbilityMarkup(match[1]))) {
            continue;
        }
        const eachTarget = parseWhileEachClass(match[1]);
        if (!eachTarget) continue;
        const grant = parseWhileKeywordGrant(match[2]);
        if (!grant) continue;
        const after = stripAbilityMarkup(
            text.slice(match.index + match[0].length)
        ).trim();
        if (/^and\b/i.test(after)) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:site-each-kw`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: eachTarget,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}


/**
 * Spot Name or Name to make a A, B or C strength +N.
 * (Hobbitses Are Dead…) — event sans marqueur de phase (phases carte).
 */
function parseSpotOrMakeStrengthEventAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:^|[.!?]\s*)Spot\s+([\s\S]+?)\s+to make\s+(a\s+[\s\S]+?)\s+strength\s*\+\s*(\d+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        // Ne pas croiser les capacités déjà marquées Fellowship/Skirmish…
        const before = text.slice(Math.max(0, match.index - 40), match.index);
        if (
            /<(?:keyword)>(?:Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup)/i.test(
                before
            ) ||
            /\*\*(?:Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup)/i.test(
                before
            )
        ) {
            continue;
        }
        const spotSubject = parseExertSubject(match[1].trim());
        if (!spotSubject || !Array.isArray(spotSubject.target)) continue;
        const value = parseInt(match[3], 10);
        if (!Number.isFinite(value) || value <= 0) continue;

        const makePlain = stripAbilityMarkup(match[2])
            .replace(/\s+/g, ' ')
            .trim();
        // « a Nazgûl, sauron minion or gollum minion »
        const article = makePlain.match(/^a\s+(.+)$/i);
        if (!article) continue;
        const body = article[1];
        const parts = body
            .split(/\s*(?:,|\bor\b)\s*/i)
            .map((p) => p.trim())
            .filter(Boolean);
        if (parts.length < 2) continue;
        const branches: string[][] = [];
        for (const part of parts) {
            const filters = parseClassFilters(part);
            if (filters.length === 0) {
                branches.length = 0;
                break;
            }
            branches.push(filters);
        }
        if (branches.length < 2) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:spot-or-make-str`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: spotSubject.count,
                            target: spotSubject.target,
                            // Repérer Gollum / Sméagol = condition, pas une
                            // désignation (le clic va au séide à renforcer).
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: branches,
                    expiresAtPhase: 'SKIRMISH',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Each unbound Hobbit is strength +1 for each vitality over 3 he or she has. »
 * (Everyone Knows…) — passif WHILE, bonus = vitalité − seuil.
 */
function parseEachVitalityOverStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each\s+([\s\S]+?)\s+is strength\s*\+(\d+)\s+for each vitality over\s+(\d+)\s+(?:he or she|he|she|it|they)\s+has\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const eachTarget = parseWhileEachClass(match[1]);
        if (!eachTarget) continue;
        const value = parseInt(match[2], 10);
        const over = parseInt(match[3], 10);
        if (
            !Number.isFinite(value) ||
            value <= 0 ||
            !Number.isFinite(over) ||
            over < 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:vit-over-str`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: eachTarget,
                    perVitalityOver: over,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Each unbound companion is resistance –2 for each wound he or she has. »
 * (Uruk Desecrator…)
 */
function parseEachWoundsResistanceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each\s+([\s\S]+?)\s+is resistance\s*[–\-−](\d+)\s+for each wound\s+(?:he or she|he|she|it|they)\s+has\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const eachTarget = parseWhileEachClass(match[1]);
        if (!eachTarget) continue;
        const amount = parseInt(match[2], 10);
        if (!Number.isFinite(amount) || amount <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:each-wounds-res`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'RESISTANCE',
                    value: -amount,
                    target: eachTarget,
                    perWounds: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « This minion is strength +N and Damage +1 for each Free Peoples culture
 * that you can spot over M. » (Agents of Orthanc…)
 */
function parseFpCultureOverStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const re =
        /(?:^|[.!?]\s*)This minion is strength \+(\d+) and Damage \+1\.?\s*for each Free Peoples culture that you can spot over (\d+)\.?/gi;
    const found: Record<string, unknown>[] = [];
    let match: RegExpExecArray | null;
    while ((match = re.exec(working)) !== null) {
        const value = parseInt(match[1], 10);
        const over = parseInt(match[2], 10);
        if (
            !Number.isFinite(value) ||
            value <= 0 ||
            !Number.isFinite(over) ||
            over < 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:fp-culture-over`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: 'SELF',
                    perDistinctFpCultureOver: over,
                },
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: 'DAMAGE +1',
                    target: 'SELF',
                    perDistinctFpCultureOver: over,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Passifs « X is strength +N for each … you can spot » / « for each of these races ».
 * Trigger WHILE vide (vrai en jeu). Refuse wound/assigned/discarded/control/skirmish.
 */
function parseForEachStrengthAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const refuse =
        /\b(wound|assigned|discarded|control|skirmish|twilight|burden|site|bearing|over|less|more than)\b/i;

    // Source CSV : <keyword>…</keyword>, <br>, <i> rappels. On normalise les
    // frontières de phrase sans toucher aux <symbol> (filtres culture).
    // Les rappels Muster / Archerie entre parenthèses (hors <i>) cassent
    // sinon le découpage « . Lurtz is strength… ».
    const working = text
        .replace(/<i>[\s\S]*?<\/i>/gi, ' ')
        .replace(/\(\s*At the start of[^)]*\)/gi, ' ')
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    const resolveWho = (
        raw: string
    ): 'SELF' | 'BEARER' | string[][] | null => {
        const who = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
        if (/^this (?:minion|companion)$/i.test(who)) return 'SELF';
        if (/^bearer$/i.test(who)) return 'BEARER';
        const title = (cardTitle || '').trim();
        if (title && who.toLowerCase() === title.toLowerCase()) return 'SELF';
        if (/^(?:the )?ring-bearer$/i.test(who)) return [['RING-BEARER']];
        if (/^[A-ZÀ-ŸÉ]/.test(who) && !/\b(and|or|each)\b/i.test(who)) {
            return [[who]];
        }
        return null;
    };

    const normalizeRace = (raw: string): string | null => {
        const cleaned = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
        if (!cleaned) return null;
        const lower = cleaned.toLowerCase();
        if (/^hobbits?$/.test(lower)) return 'HOBBIT';
        if (/^dwarves$|^dwarf$/.test(lower)) return 'DWARF';
        if (/^elves$|^elf$/.test(lower)) return 'ELF';
        if (/^men$|^man$/.test(lower)) return 'MAN';
        if (/^orcs?$/.test(lower)) return 'ORC';
        if (/^ents?$/.test(lower)) return 'ENT';
        if (/^wizards?$/.test(lower)) return 'WIZARD';
        if (/^uruk-hai$/.test(lower)) return 'URUK-HAI';
        return null;
    };

    const racesRe =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for (?:each|every) of these races you can spot in the fellowship:\s*([^.]+)\./gi;
    let match: RegExpExecArray | null;
    while ((match = racesRe.exec(working)) !== null) {
        if (refuse.test(match[0])) continue;
        const target = resolveWho(match[1]);
        if (!target) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value <= 0) continue;
        const raceParts = stripAbilityMarkup(match[3])
            .replace(/\band\b/gi, ',')
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean);
        const races: string[] = [];
        for (const part of raceParts) {
            const race = normalizeRace(part);
            if (!race) {
                races.length = 0;
                break;
            }
            if (!races.includes(race)) races.push(race);
        }
        if (races.length === 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:for-each-races`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                    perDistinctRace: { races, inFellowship: true },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // While you cannot spot N threats, X is strength +M for each threat [you can spot].
    const perThreatRe =
        /(?:^|[.!?]\s*)While you cannot spot\s+(\d+)\s+threats?,\s*((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for (?:each|every) threat(?:s)?(?: you can spot)?\.?/gi;
    while ((match = perThreatRe.exec(working)) !== null) {
        const cannotSpot = parseInt(match[1], 10);
        const target = resolveWho(match[2]);
        const value = parseInt(match[3], 10);
        if (
            !target ||
            !Number.isFinite(cannotSpot) ||
            cannotSpot <= 0 ||
            !Number.isFinite(value) ||
            value <= 0
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:while-cannot-threats-per-threat`,
            phases: [],
            trigger: {
                type: 'WHILE',
                cannotSpotThreats: cannotSpot,
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                    perThreats: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // X is strength +M for each threat you can spot. (Threatening Guide…)
    const plainPerThreatRe =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for (?:each|every) threat(?:s)?(?: you can spot)?\.?/gi;
    while ((match = plainPerThreatRe.exec(working)) !== null) {
        if (/While you cannot spot/i.test(match[0])) continue;
        const target = resolveWho(match[1]);
        const value = parseInt(match[2], 10);
        if (!target || !Number.isFinite(value) || value <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:for-each-threat`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                    perThreats: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const eachRe =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+) for (?:each|every) (other )?(?:a |an )?([^,.]+?) you (?:can )?spot(?: \(limit \+(\d+)\))?\./gi;
    while ((match = eachRe.exec(working)) !== null) {
        if (/for (?:each|every) of these races/i.test(match[0])) continue;
        if (/\bthreat\b/i.test(match[0])) continue;
        if (refuse.test(match[0])) continue;
        const target = resolveWho(match[1]);
        if (!target) continue;
        const value = parseInt(match[2], 10);
        if (!Number.isFinite(value) || value <= 0) continue;
        const excludeSource = Boolean(match[3]);
        const spotRaw = match[4].trim();
        if (/\b(and|or|who|whose|that|with|from|to|may)\b/i.test(spotRaw)) {
            continue;
        }
        const filters = parseClassFilters(spotRaw);
        if (filters.length === 0) continue;
        const limit = match[5] ? parseInt(match[5], 10) : undefined;
        if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0)) {
            continue;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:for-each-spot`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                    perSpot: {
                        target: [filters],
                        ...(excludeSource ? { excludeSource: true } : {}),
                        ...(limit !== undefined ? { limit } : {}),
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // « For each other Nazgûl you can spot, The Witch-king is strength +2. »
    // Miroir de eachRe avec l’ordre des mots inversé.
    const leadEachRe =
        /(?:^|[.!?]\s*)For (?:each|every) (other )?(?:a |an )?([^,.]+?) you (?:can )?spot,\s*((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is strength \+(\d+)(?: \(limit \+(\d+)\))?\./gi;
    while ((match = leadEachRe.exec(working)) !== null) {
        if (refuse.test(match[0])) continue;
        const excludeSource = Boolean(match[1]);
        const spotRaw = match[2].trim();
        if (/\b(and|or|who|whose|that|with|from|to|may)\b/i.test(spotRaw)) {
            continue;
        }
        const filters = parseClassFilters(spotRaw);
        if (filters.length === 0) continue;
        const target = resolveWho(match[3]);
        if (!target) continue;
        const value = parseInt(match[4], 10);
        if (!Number.isFinite(value) || value <= 0) continue;
        const limit = match[5] ? parseInt(match[5], 10) : undefined;
        if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0)) {
            continue;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:for-each-spot-lead`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'STRENGTH',
                    value,
                    target,
                    perSpot: {
                        target: [filters],
                        ...(excludeSource ? { excludeSource: true } : {}),
                        ...(limit !== undefined ? { limit } : {}),
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // X is resistance ±N for each Y you can spot. (Boromir…)
    const resistEachRe =
        /(?:^|[.!?]\s*)((?:This (?:minion|companion)|Bearer|[A-ZÀ-ŸÉ][^,.]*?)) is resistance\s*([+\-–−]\d+)\s+for (?:each|every) (other )?(?:a |an )?([^,.]+?) you (?:can )?spot(?: \(limit \+(\d+)\))?\.?/gi;
    while ((match = resistEachRe.exec(working)) !== null) {
        if (refuse.test(match[0])) continue;
        const target = resolveWho(match[1]);
        if (!target) continue;
        const value = parseInt(match[2].replace(/[–−]/g, '-'), 10);
        if (!Number.isFinite(value) || value === 0) continue;
        const excludeSource = Boolean(match[3]);
        const spotRaw = match[4].trim();
        if (/\b(and|or|who|whose|that|with|from|to|may)\b/i.test(spotRaw)) {
            continue;
        }
        const filters = parseClassFilters(spotRaw);
        if (filters.length === 0) continue;
        const limit = match[5] ? parseInt(match[5], 10) : undefined;
        if (limit !== undefined && (!Number.isFinite(limit) || limit <= 0)) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:resist-for-each-spot`,
            phases: [],
            trigger: { type: 'WHILE' },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_STAT',
                    stat: 'RESISTANCE',
                    value,
                    target,
                    perSpot: {
                        target: [filters],
                        ...(excludeSource ? { excludeSource: true } : {}),
                        ...(limit !== undefined ? { limit } : {}),
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

/** `<symbol>dwarven</symbol>` / Free Peoples / culture → CultureTokenSpec. */
function parseCultureTokenSpec(raw: string): string | null {
    const cleaned = stripAbilityMarkup(raw).replace(/\s+/g, ' ').trim();
    if (!cleaned) return null;
    if (/^Free Peoples(?:\s+culture)?$/i.test(cleaned)) return 'FREE_PEOPLES';
    if (/^culture$/i.test(cleaned)) return 'ANY';

    const withSymbol = raw.match(/<symbol>([^<]+)<\/symbol>/i);
    const keyRaw = withSymbol
        ? withSymbol[1].trim()
        : cleaned.replace(/^an?\s+/i, '');
    let key = keyRaw.toUpperCase().replace(/\s+/g, '-');
    if (key === 'URUKHAI') key = 'URUK-HAI';
    if (key === 'ONERING' || key === 'ONE-RING') key = 'THE-ONE-RING';
    if (VALID_CULTURES.has(key)) return key;
    return null;
}

function parseCultureTokenCount(raw: string): number | null {
    const token = raw.trim().toLowerCase();
    if (token === 'a' || token === 'an' || token === 'one') return 1;
    if (token === 'two') return 2;
    if (token === 'three') return 3;
    const n = parseInt(token, 10);
    return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * « Aragorn, Boromir, Denethor or Faramir » → [[Aragorn],[Boromir],…]
 * Noms propres seulement (casse mixte) ; refuse classes / « and » collé.
 */
function parseNamedCharacterList(raw: string): string[][] | null {
    const plain = stripAbilityMarkup(raw)
        .replace(/\s+/g, ' ')
        .trim();
    if (!plain) return null;
    const parts = plain
        .split(/\s*(?:,|\bor\b)\s*/i)
        .map((p) => p.trim())
        .filter(Boolean);
    if (parts.length < 2) return null;
    const named: string[][] = [];
    for (const part of parts) {
        if (/\s/.test(part)) return null;
        if (!/^[A-ZÀ-Ÿ][a-zà-ÿ'’\-]*$/.test(part)) return null;
        named.push([part]);
    }
    return named;
}

/**
 * Fragments jetons de culture (place / reinforce / remove) — sûrs uniquement.
 */
function parseCultureTokenAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];

    // When you play [Name|this], you may reinforce a [culture|Free Peoples] token.
    const mayReinforceRe =
        /When you play (?:this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?|[\w’'\-]+(?:\s+[\w’'\-]+)?), you may reinforce (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\./gi;
    let match: RegExpExecArray | null;
    while ((match = mayReinforceRe.exec(text)) !== null) {
        const count = parseCultureTokenCount(match[1]);
        const culture = parseCultureTokenSpec(match[2]);
        if (!count || !culture) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-reinforce`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'REINFORCE_CULTURE_TOKEN',
                    culture,
                    count,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this, if you spot a [terrain] site on the adventure path, reinforce N [culture] tokens.
    const pathReinforceRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, if you spot an? ([^,]+?) site on the adventure path, reinforce (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\./gi;
    while ((match = pathReinforceRe.exec(text)) !== null) {
        const siteKeyword = parseSiteLocationKeyword(match[1]);
        if (!siteKeyword) continue;
        const count = parseCultureTokenCount(match[2]);
        const culture = parseCultureTokenSpec(match[3]);
        if (!count || !culture) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-path-reinforce`,
            phases: [],
            trigger: {
                type: 'WHEN_PLAYED',
                spotSiteKeyword: { keyword: siteKeyword, count: 1 },
            },
            optional: false,
            cost: [],
            effects: [
                {
                    type: 'REINFORCE_CULTURE_TOKEN',
                    culture,
                    count,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this, add a [culture] token here. (Heirs of Gondor…)
    const addWhenPlayedRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, (?:you may )?add (a|an|one|\d+)\s+(<symbol>[^<]+<\/symbol>)\s+tokens? here(?!\s+for each)\.?/gi;
    while ((match = addWhenPlayedRe.exec(text)) !== null) {
        const count = parseCultureTokenCount(match[1]);
        const culture = parseCultureTokenSpec(match[2]);
        if (!count || !culture || culture === 'FREE_PEOPLES' || culture === 'ANY') {
            continue;
        }
        const optional = /you may add/i.test(match[0]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-add-token`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [
                {
                    type: 'PLACE_CULTURE_TOKEN',
                    culture,
                    count,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this, place a [culture] token here / on this card.
    const placeWhenPlayedRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, (?:you may )?place (a|an|one|\d+)\s+(<symbol>[^<]+<\/symbol>)\s+tokens? (?:here|on this card)\./gi;
    while ((match = placeWhenPlayedRe.exec(text)) !== null) {
        const count = parseCultureTokenCount(match[1]);
        const culture = parseCultureTokenSpec(match[2]);
        if (!count || !culture || culture === 'FREE_PEOPLES' || culture === 'ANY') {
            continue;
        }
        const optional = /you may place/i.test(match[0]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-place-token`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [
                {
                    type: 'PLACE_CULTURE_TOKEN',
                    culture,
                    count,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this, (you may) add/place N [culture] tokens here for each [classe] you (can) spot.
    // (Howdah, Always Threatening…) — refuse wounded / support area / and / or.
    const placePerSpotWhenPlayedRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, (you may )?(?:add|place) (a|an|one|\d+)\s+(<symbol>[^<]+<\/symbol>)\s+tokens? here for each ([\s\S]+?) you(?: can)? spot\.?/gi;
    while ((match = placePerSpotWhenPlayedRe.exec(text)) !== null) {
        const eachPlain = stripAbilityMarkup(match[4]);
        if (
            /\b(and|or|each|wounded|wound|support|hand|deck|discard|bearing|mounted|other|whose|title)\b/i.test(
                eachPlain
            )
        ) {
            continue;
        }
        const filters = parseClassFilters(match[4]);
        const count = parseCultureTokenCount(match[2]);
        const culture = parseCultureTokenSpec(match[3]);
        if (
            filters.length === 0 ||
            !count ||
            !culture ||
            culture === 'FREE_PEOPLES' ||
            culture === 'ANY'
        ) {
            continue;
        }
        const optional = Boolean(match[1]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-place-per-spot`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            ...(optional ? { optional: true } : {}),
            cost: [],
            effects: [
                {
                    type: 'PLACE_CULTURE_TOKEN',
                    culture,
                    count,
                    target: 'SELF',
                    perSpot: { target: [filters] },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this condition, place a [culture] token here for each of the following
    // characters you can spot: Aragorn, Boromir, Denethor or Faramir. (Noble Leaders…)
    const placePerNamedWhenPlayedRe =
        /When you play this(?:\s+(?:condition|possession|minion|companion|artifact|ally|follower))?, place (a|an|one|\d+)\s+(<symbol>[^<]+<\/symbol>)\s+tokens? here for each of the following characters you can spot:\s*([^.]+)\./gi;
    while ((match = placePerNamedWhenPlayedRe.exec(text)) !== null) {
        const named = parseNamedCharacterList(match[3]);
        const count = parseCultureTokenCount(match[1]);
        const culture = parseCultureTokenSpec(match[2]);
        if (
            !named ||
            !count ||
            !culture ||
            culture === 'FREE_PEOPLES' ||
            culture === 'ANY'
        ) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-place-per-named`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            cost: [],
            effects: [
                {
                    type: 'PLACE_CULTURE_TOKEN',
                    culture,
                    count,
                    target: 'SELF',
                    perSpot: { target: named },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // « When you play this minion at a plains site, you may spot an unbound
    // companion to make that companion resistance –1 until the end of the turn. »
    // (Fearsome Dunlending…)
    // Variante sans « you may » (Intimidating Uruk…) → optional: false.
    const atSiteSpotResistRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?\s+at an?\s+([\w-]+)\s+site,\s*(you may )?spot ((?:a|an)\s+[\s\S]+?)\s+to make that\s+([\w-]+)\s+resistance\s*[–\-−](\d+)\s+until the end of the turn\.?/gi;
    while ((match = atSiteSpotResistRe.exec(text)) !== null) {
        const siteKw = parseSiteLocationKeyword(match[1]);
        const optional = Boolean(match[2]);
        const spotSubject = parseExertSubject(match[3].trim());
        const thatWord = match[4].trim().toLowerCase();
        const amount = parseInt(match[5], 10);
        if (
            !siteKw ||
            !spotSubject ||
            !Array.isArray(spotSubject.target) ||
            !Number.isFinite(amount) ||
            amount <= 0
        ) {
            continue;
        }
        // « that companion » doit coller à la classe spotée.
        const spotFlat = spotSubject.target.flat().map((t) => t.toUpperCase());
        if (
            thatWord === 'companion' &&
            !spotFlat.includes('COMPANION')
        ) {
            continue;
        }
        if (thatWord === 'minion' && !spotFlat.includes('MINION')) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-at-site-resist`,
            phases: [],
            trigger: {
                type: 'WHEN_PLAYED',
                atSiteKeyword: siteKw,
            },
            optional,
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'RESISTANCE',
                    value: -amount,
                    target: spotSubject.target,
                    expiresAtPhase: 'TURN_END',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this, (you may) spot [classe] to place/add N [culture] tokens here.
    // (Chamber of Records, Fortitude…) — refuse mounted / and / or / each.
    const spotPlaceWhenPlayedRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, (you may )?spot ((?:a|an|\d+) [^,.]+?) to (?:place|add) (a|an|one|\d+)\s+(<symbol>[^<]+<\/symbol>)\s+tokens? (?:here|on this card)\./gi;
    while ((match = spotPlaceWhenPlayedRe.exec(text)) !== null) {
        const spotPlain = stripAbilityMarkup(match[2]);
        if (/\b(and|or|each|mounted|other|whose|bearing)\b/i.test(spotPlain)) {
            continue;
        }
        const spot = parseWhileSpotSubject(match[2]);
        const count = parseCultureTokenCount(match[3]);
        const culture = parseCultureTokenSpec(match[4]);
        if (
            !spot ||
            !count ||
            !culture ||
            culture === 'FREE_PEOPLES' ||
            culture === 'ANY'
        ) {
            continue;
        }
        const optional = Boolean(match[1]);
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-spot-place-token`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            ...(optional ? { optional: true } : {}),
            cost: [
                {
                    spot: [
                        {
                            count: spot.count,
                            target: spot.target,
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'PLACE_CULTURE_TOKEN',
                    culture,
                    count,
                    target: 'SELF',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

function parseWhenPlayedAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const requiredRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, (?!you may)([\s\S]+?)\./gi;
    let match: RegExpExecArray | null;
    while ((match = requiredRe.exec(text)) !== null) {
        const clause = match[1].trim();
        const addOnly = clause.match(/^add <symbol>twilight(\d+)<\/symbol>$/i);
        const spotAdd = clause.match(
            /^spot ([\s\S]+?) to add <symbol>twilight(\d+)<\/symbol>$/i
        );

        let cost: Record<string, unknown>[] = [];
        let twilight = 0;

        if (addOnly) {
            twilight = parseInt(addOnly[1], 10);
        } else if (spotAdd) {
            if (/\b(and|or|each|may)\b/i.test(spotAdd[1])) continue;
            const subject = parseExertSubject(spotAdd[1].trim());
            if (!subject) continue;
            twilight = parseInt(spotAdd[2], 10);
            cost = [
                {
                    spot: [
                        {
                            count: subject.count,
                            target: subject.target,
                        },
                    ],
                },
            ];
        } else {
            continue;
        }

        if (!Number.isFinite(twilight) || twilight <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            cost,
            effects: [{ type: 'ADD_TWILIGHT', count: twilight }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this minion, you may spot a Nazgûl to add N threats.
    // The Free Peoples player may wound the Ring-bearer to prevent this.
    // (Morgul Destroyer…)
    const optionalSpotThreatsPreventRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, you may spot ([\s\S]+?) to add (\d+) threats?\.\s*The Free Peoples player may wound the Ring[\u2013\u2014\-]?bearer to prevent this\.?/gi;
    while ((match = optionalSpotThreatsPreventRe.exec(text)) !== null) {
        if (/\b(and|or|each)\b/i.test(match[1])) continue;
        const subject = parseExertSubject(match[1].trim());
        if (!subject) continue;
        if (!winsSkirmishCostIsSafe({ spot: [subject] })) continue;
        const threats = parseInt(match[2], 10);
        if (!Number.isFinite(threats) || threats <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may-spot-threats-prevent`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [
                {
                    spot: [
                        {
                            count: subject.count,
                            target: subject.target,
                            ...(subject.mode ? { mode: subject.mode } : {}),
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_THREATS',
                    count: threats,
                    fpMayPrevent: { woundRingBearer: true },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this minion, you may spot Saruman to add twilightN.
    const optionalSpotTwilightRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, you may spot ([\s\S]+?) to add <symbol>twilight(\d+)<\/symbol>\./gi;
    while ((match = optionalSpotTwilightRe.exec(text)) !== null) {
        if (/\b(and|or|each)\b/i.test(match[1])) continue;
        const subject = parseExertSubject(match[1].trim());
        if (!subject) continue;
        const twilight = parseInt(match[2], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may-spot-twilight`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [
                {
                    spot: [
                        {
                            count: subject.count,
                            target: subject.target,
                        },
                    ],
                },
            ],
            effects: [{ type: 'ADD_TWILIGHT', count: twilight }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const optionalDrawRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, you may draw (a card|\d+ cards?)\./gi;
    while ((match = optionalDrawRe.exec(text)) !== null) {
        const countToken = match[1].trim().toLowerCase();
        const count =
            countToken === 'a card' ? 1 : parseInt(countToken, 10);
        if (!Number.isFinite(count) || count <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [{ type: 'DRAW', count }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // « When you play this possession on a minion that has a twilight cost of
    // 4 or more, draw a card. » (Weapon of Opportunity…)
    // « … add twilight2. » (Orc Spear…)
    const hostTwilightDrawRe =
        /When you play this(?:\s+(?:possession|condition|artifact|follower))?\s+on a minion that has a twilight cost of\s+(\d+)\s+or more,\s*(?:draw (a card|\d+ cards?)|add\s*<symbol>twilight(\d+)<\/symbol>)\./gi;
    while ((match = hostTwilightDrawRe.exec(text)) !== null) {
        const minTwilight = parseInt(match[1], 10);
        if (!Number.isFinite(minTwilight) || minTwilight < 0) continue;

        let effects: Record<string, unknown>[];
        if (match[3]) {
            const add = parseInt(match[3], 10);
            if (!Number.isFinite(add) || add <= 0) continue;
            effects = [{ type: 'ADD_TWILIGHT', count: add }];
        } else {
            const countToken = (match[2] || '').trim().toLowerCase();
            const count =
                countToken === 'a card' ? 1 : parseInt(countToken, 10);
            if (!Number.isFinite(count) || count <= 0) continue;
            effects = [{ type: 'DRAW', count }];
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-host-twilight`,
            phases: [],
            trigger: {
                type: 'WHEN_PLAYED',
                hostMinTwilightCost: minTwilight,
            },
            cost: [],
            effects,
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    const optionalDiscardHandRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, you may discard up to (\d+) cards? from (?:your )?hand\./gi;
    while ((match = optionalDiscardHandRe.exec(text)) !== null) {
        const count = parseInt(match[1], 10);
        if (!Number.isFinite(count) || count <= 0) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [{ type: 'DISCARD_FROM_HAND', count, upTo: true }],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play [this|Name], you may discard a condition. (Saruman TTT…)
    const optionalDiscardConditionRe =
        /When you play (this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?|[\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?),\s*you may discard a condition\.?/giu;
    while ((match = optionalDiscardConditionRe.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may-discard-condition`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'DISCARD',
                    count: 1,
                    target: [['CONDITION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // When you play this, you may search your deck for a [culture] card and place it in your discard pile.
    const searchDeckDiscardRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, you may search your (?:draw )?deck for (?:a|an)\s+((?:<symbol>[^<]+<\/symbol>\s*)+)card and place it in your discard pile\.?/gi;
    while ((match = searchDeckDiscardRe.exec(text)) !== null) {
        const filters = parseClassFilters(`${match[1]} card`);
        if (filters.length === 0) continue;
        if (/\b(and|or|each|may|from)\b/i.test(stripAbilityMarkup(match[1]))) {
            continue;
        }

        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [],
            effects: [
                {
                    type: 'SEARCH_DECK_TO_DISCARD',
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // « you may spot … to replace the fellowship's current site … »
    const optionalSpotReplaceRe =
        /When you play this(?:\s+(?:minion|possession|condition|companion|artifact|ally|follower))?, you may spot ([\s\S]+?) to (replace the fellowship[''\u2019]s current site with (?:an? [a-z-]+ site|a site) from your adventure deck)\./gi;
    while ((match = optionalSpotReplaceRe.exec(text)) !== null) {
        if (/\b(and|or|each|may)\b/i.test(match[1])) continue;
        const subject = parseExertSubject(match[1].trim());
        if (!subject) continue;
        const effect = parseReplaceSiteEffect(match[2].trim());
        if (!effect) continue;

        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [
                {
                    spot: [
                        {
                            count: subject.count,
                            target: subject.target,
                            ...(subject.excludeSource
                                ? { excludeSource: true }
                                : {}),
                        },
                    ],
                },
            ],
            effects: [effect],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    // Toldëa : When you play NAME, you may exert him to take a [culture] event…
    const optionalExertTakeEventRe =
        /When you play ([\p{L}’'\-]+(?:\s+[\p{L}’'\-]+)?),\s*you may exert (?:him|her|it|\1)\s+to take (?:a|an)\s+(<symbol>[^<]+<\/symbol>)\s+event from your discard pile into hand\.?/giu;
    while ((match = optionalExertTakeEventRe.exec(text)) !== null) {
        const culture = parseCultureTokenSpec(match[2]);
        if (!culture || culture === 'FREE_PEOPLES' || culture === 'ANY') {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:when-played-may-exert-take`,
            phases: [],
            trigger: { type: 'WHEN_PLAYED' },
            optional: true,
            cost: [
                {
                    exert: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'TAKE_FROM_DISCARD',
                    target: [[culture, 'EVENT']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }

    return found;
}

function parseTakeControlSiteEffect(
    remainder: string
): Record<string, unknown> | null {
    const clause = stripAbilityMarkup(remainder)
        .replace(/\s+/g, ' ')
        .replace(/[.\s]+$/u, '')
        .trim();
    if (!clause) return null;

    if (/^take control of a site$/i.test(clause)) {
        return { type: 'TAKE_CONTROL_SITE' };
    }

    return null;
}

function parseForceChooseMoveAgainEffect(
    remainder: string
): Record<string, unknown> | null {
    const clause = stripAbilityMarkup(remainder)
        .replace(/\s+/g, ' ')
        .replace(/[.\s]+$/u, '')
        .trim();
    if (!clause) return null;

    if (
        /^make the Free Peoples player choose to move again this turn(?:\s*\(if the move limit allows\))?$/i.test(
            clause
        )
    ) {
        return { type: 'FORCE_CHOOSE_MOVE_AGAIN' };
    }

    return null;
}

/** « liberate a site » — ignore parenthèse optionnelle (or two if mounted…). */
function parseLiberateSiteEffect(
    remainder: string
): Record<string, unknown> | null {
    const clause = stripAbilityMarkup(remainder)
        .replace(/\s+/g, ' ')
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/[.\s]+$/u, '')
        .trim();
    if (!clause) return null;

    if (/^liberate a site$/i.test(clause)) {
        return { type: 'LIBERATE_SITE' };
    }

    return null;
}

function parseReplaceSiteEffect(
    remainder: string
): Record<string, unknown> | null {
    const clause = stripAbilityMarkup(remainder)
        .replace(/\s+/g, ' ')
        .replace(/[.\s]+$/u, '')
        .trim();
    if (!clause) return null;

    // « … with an underground site from your adventure deck »
    const withTerrain = clause.match(
        /^replace the fellowship[''\u2019]s current site with an? ([a-z-]+) site from your adventure deck$/i
    );
    if (withTerrain) {
        const siteKw = parseSiteLocationKeyword(withTerrain[1]);
        if (!siteKw) return null;
        return {
            type: 'REPLACE_SITE',
            scope: 'CURRENT',
            from: 'SITES_DECK',
            siteKeyword: siteKw,
        };
    }

    // « … with a site from your adventure deck » (sans filtre terrain)
    if (
        /^replace the fellowship[''\u2019]s current site with a site from your adventure deck$/i.test(
            clause
        )
    ) {
        return {
            type: 'REPLACE_SITE',
            scope: 'CURRENT',
            from: 'SITES_DECK',
        };
    }

    // « replace a site in the fellowship's current region with a site from your adventure deck »
    if (
        /^replace a site in the fellowship[''\u2019]s current region with a site from your adventure deck$/i.test(
            clause
        )
    ) {
        return {
            type: 'REPLACE_SITE',
            scope: 'REGION',
            from: 'SITES_DECK',
        };
    }

    // « replace it with your site of the same number » (Nelya…)
    if (
        /^replace it with your site of the same number$/i.test(clause)
    ) {
        return {
            type: 'REPLACE_SITE',
            scope: 'OPPONENT',
            from: 'SITES_DECK',
        };
    }

    return null;
}

function parseExchangeSiteEffect(
    remainder: string
): Record<string, unknown> | null {
    const clause = stripAbilityMarkup(remainder)
        .replace(/\s+/g, ' ')
        .replace(/[.\s]+$/u, '')
        .trim();
    if (!clause) return null;

    // « exchange one of your sites on the adventure path with another site from your adventure deck »
    if (
        /^exchange one of your sites on the adventure path with another site from your adventure deck$/i.test(
            clause
        )
    ) {
        return {
            type: 'EXCHANGE_SITE',
            from: 'SITES_DECK',
        };
    }

    return null;
}

/**
 * « You may [cost] to play this event during the X phase. »
 * (For the Mark…) — coût additionnel pour une phase hors colonne Class.
 */
function parseEventAlternatePlayCost(
    text: string,
    cardTitle?: string
): { phase: string; extraCost: Record<string, unknown> } | null {
    const match = text.match(
        /You may\s+(.+?)\s+to play this event during the\s+(\w+)\s+phase\.?/i
    );
    if (!match) return null;
    const phase = match[2].toUpperCase();
    if (!GAME_PHASES.has(phase)) return null;

    const costRaw = match[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

    const exertMatch = costRaw.match(/^exert\s+(.+)$/i);
    if (exertMatch) {
        let body = exertMatch[1].trim();
        let minResistance: number | undefined;
        const resMatch = body.match(
            /^(.*?)\s+who has resistance\s+(\d+)\s+or more$/i
        );
        if (resMatch) {
            body = resMatch[1].trim();
            const n = parseInt(resMatch[2], 10);
            if (!Number.isFinite(n) || n < 0) return null;
            minResistance = n;
        }
        const subject = parseExertSubject(body, cardTitle, text);
        if (!subject) return null;
        return {
            phase,
            extraCost: {
                exert: [
                    {
                        ...exertSelectorFromSubject(subject),
                        ...(minResistance != null
                            ? { minResistance }
                            : {}),
                    },
                ],
            },
        };
    }

    return null;
}

/**
 * Après parseAbilities : coût d’exception pour jouer hors phase imprimée
 * (For the Mark — Class = Regroup ; exception Manœuvre + exert).
 * Ne modifie **pas** `card.phases` (bandeau = Class seule).
 */
export function expandEventAlternatePlayAbilities(
    text: string,
    abilities: Record<string, unknown>[] | undefined,
    classPhases: string[] | undefined,
    cardTitle?: string,
    cardId?: string
): void {
    if (!abilities?.length) return;
    const alt = parseEventAlternatePlayCost(text, cardTitle);
    if (!alt) return;

    const primaryIdx = abilities.findIndex(
        (ability) =>
            Array.isArray(ability.phases) &&
            (ability.phases as string[]).length === 0 &&
            Array.isArray(ability.effects) &&
            (ability.effects as unknown[]).length > 0 &&
            Array.isArray(ability.cost)
    );
    if (primaryIdx < 0) return;

    const primary = abilities[primaryIdx];
    const basePhases = (classPhases || [])
        .map((p) => String(p).toUpperCase())
        .filter(
            (p) =>
                p &&
                p !== alt.phase &&
                !p.startsWith('START_OF_') &&
                p !== 'RESPONSE'
        );
    if (basePhases.length === 0) return;
    primary.phases = basePhases;

    const baseOpt =
        ((primary.cost as Record<string, unknown>[]) || [])[0] || {};
    const altOpt = alt.extraCost;
    const mergedExert = [
        ...((baseOpt.exert as unknown[]) || []),
        ...((altOpt.exert as unknown[]) || []),
    ];
    const merged: Record<string, unknown> = {
        ...baseOpt,
        ...altOpt,
        ...(baseOpt.spot ? { spot: baseOpt.spot } : {}),
        ...(mergedExert.length > 0 ? { exert: mergedExert } : {}),
    };

    // Texte = clause d’exception papier (pas un doublon du spot Regroup).
    const exceptionMatch = text.match(
        /You may\s+.+?\s+to play this event during the\s+\w+\s+phase\.?/i
    );
    const exceptionText = exceptionMatch
        ? stripAbilityMarkup(exceptionMatch[0])
              .replace(/\s+/g, ' ')
              .replace(/[.\s]+$/u, '')
              .trim()
        : `Play during the ${alt.phase.toLowerCase()} phase`;

    abilities.push({
        id: `${cardId || 'ability'}:${abilities.length}`,
        phases: [alt.phase],
        cost: [merged],
        effects: JSON.parse(JSON.stringify(primary.effects)),
        source: primary.source || 'SELF',
        text: exceptionText,
    });
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Spot a [gandalf] Wizard to discard 2 conditions from play. »
 * (New-awakened…) — après Spell / Toil / rappel entre parenthèses.
 */
function parseStandaloneSpotDiscardAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:^|[.!?]\s*|\)\s*)Spot\s+([\s\S]+?)\s+to discard\s+([\s\S]+?)(?:\.|$)/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const before = text.slice(Math.max(0, match.index - 40), match.index);
        if (
            /<(?:keyword)>(?:Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup)/i.test(
                before
            ) ||
            /\*\*(?:Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup)/i.test(
                before
            )
        ) {
            continue;
        }
        if (/\b(and|or)\b/i.test(match[1])) continue;
        const spotSubject = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!spotSubject) continue;
        const discardParsed = parseCountedDiscardTarget(
            match[2].trim(),
            cardTitle
        );
        if (!discardParsed) continue;
        // Spot = condition (existence), pas une désignation à cliquer.
        found.push({
            id: `${cardId || 'ability'}:${found.length}:spot-discard`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: spotSubject.count,
                            target: spotSubject.target,
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'DISCARD',
                    count: discardParsed.count,
                    target: discardParsed.target,
                    ...(discardParsed.excludeRingBearer
                        ? { excludeRingBearer: true }
                        : {}),
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(
                `Spot ${match[1].trim()} to discard ${match[2].trim()}`
            )
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        });
    }
    return found;
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Spot 2 [shire] companions to remove 2 burdens. »
 * (The More, The Merrier…) — après Toil / rappel entre parenthèses.
 */
function parseStandaloneSpotRemoveBurdensAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:^|[.!?]\s*|\)\s*)Spot\s+([\s\S]+?)\s+to remove\s+(a|an|one|two|\d+)\s+burdens?(?:\.|$)/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const before = text.slice(Math.max(0, match.index - 40), match.index);
        if (
            /<(?:keyword)>(?:Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup)/i.test(
                before
            ) ||
            /\*\*(?:Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup)/i.test(
                before
            )
        ) {
            continue;
        }
        if (/\b(and|or)\b/i.test(match[1])) continue;
        const spotSubject = parseExertSubject(match[1].trim(), cardTitle, text);
        if (!spotSubject || !Array.isArray(spotSubject.target)) continue;
        const burdenCount = parseBurdenWord(match[2]);
        if (!burdenCount || burdenCount <= 0) continue;
        // Spot = condition (existence), pas une désignation à cliquer.
        found.push({
            id: `${cardId || 'ability'}:${found.length}:spot-remove-burdens`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: spotSubject.count,
                            target: spotSubject.target,
                        },
                    ],
                },
            ],
            effects: [{ type: 'REMOVE_BURDENS', count: burdenCount }],
            source: 'SELF',
            text: stripAbilityMarkup(
                `Spot ${match[1].trim()} to remove ${match[2].trim()} burden${
                    burdenCount === 1 ? '' : 's'
                }`
            )
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        });
    }
    return found;
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Discard N cards from hand to make a Nazgûl strength +3. » (Foul Clutches…)
 */
function parseStandaloneDiscardHandMakeAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = stripAbilityMarkup(text)
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Discard\s+(\d+|a|one|two|three)\s+cards?\s+from hand\s+to make\s+((?:a|an)\s+.+)$/i
    );
    if (!match) return [];
    const discardCount = parseBurdenWord(match[1]);
    if (!discardCount) return [];
    const effectText = match[2].trim();
    if (/\bfor each\b/i.test(effectText)) return [];
    const expiresAtPhase = parseUntilExpiry(effectText, 'SKIRMISH');
    const parsedMake = parseMakeTargetAndEffects(
        effectText,
        [['']],
        expiresAtPhase
    );
    if (
        !parsedMake ||
        parsedMake.effects.length === 0 ||
        !Array.isArray(parsedMake.target) ||
        !parsedMake.effects.every(
            (e) =>
                e.type === 'ADD_TEMP_STAT' || e.type === 'ADD_TEMP_KEYWORD'
        )
    ) {
        return [];
    }
    return [
        {
            id: `${cardId || 'ability'}:0:discard-hand-make`,
            phases: [],
            cost: [{ discardFromHand: discardCount }],
            effects: parsedMake.effects,
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/** Événements sans balise de phase : Spot X to add twilightN and exchange … */
function parseStandaloneSpotTwilightExchangeAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const spotMatch = text.match(
        /^Spot\s+([\s\S]+?)\s+to\s+add\s+<symbol>twilight(\d+)<\/symbol>\s+and\s+(exchange\s+[\s\S]+)$/i
    );
    if (!spotMatch) return [];
    if (/\b(and|or)\b/i.test(spotMatch[1])) return [];

    const spotSubject = parseExertSubject(spotMatch[1], cardTitle, text);
    const twilight = parseInt(spotMatch[2], 10);
    const exchange = parseExchangeSiteEffect(spotMatch[3]);
    if (!spotSubject || !exchange || !Number.isFinite(twilight) || twilight <= 0) {
        return [];
    }

    return [
        {
            id: `${cardId || 'ability'}:0`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: spotSubject.count,
                            target: spotSubject.target,
                            ...(spotSubject.excludeSource
                                ? { excludeSource: true }
                                : {}),
                        },
                    ],
                },
            ],
            effects: [
                { type: 'ADD_TWILIGHT', count: twilight },
                exchange,
            ],
            source: 'SELF',
            text: stripAbilityMarkup(spotMatch[0])
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/** Événements sans balise de phase : « Spot X to replace Y » sur tout le gametext. */
function parseStandaloneSpotReplaceAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    const spotReplaceMatch = plain.match(
        /^Spot\s+([\s\S]+?)\s+to\s+(replace\s+[\s\S]+)$/i
    );
    if (!spotReplaceMatch) return [];
    if (/\b(and|or)\b/i.test(spotReplaceMatch[1])) return [];

    const spotSubject = parseExertSubject(
        spotReplaceMatch[1],
        cardTitle,
        text
    );
    const effect = parseReplaceSiteEffect(spotReplaceMatch[2]);
    if (!spotSubject || !effect) return [];

    return [
        {
            id: `${cardId || 'ability'}:0`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: spotSubject.count,
                            target: spotSubject.target,
                            ...(spotSubject.excludeSource
                                ? { excludeSource: true }
                                : {}),
                        },
                    ],
                },
            ],
            effects: [effect],
            source: 'SELF',
            text: plain,
        },
    ];
}

/**
 * « Spot X Hobbits to make an unbound Hobbit resistance +X. »
 * (A Task Now to Be Done…) — event sans marqueur de phase.
 */
function parseStandaloneSpotXMakeResistanceAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Spot\s+X\s+([\s\S]+?)\s+to make\s+(?:a|an)\s+([\s\S]+?)\s+resistance\s*\+\s*X\.?$/i
    );
    if (!match) return [];
    if (/\b(and|or)\b/i.test(match[1])) return [];
    const spotSubject = parseExertSubject(`X ${match[1]}`, cardTitle, text);
    if (!spotSubject || !Array.isArray(spotSubject.target)) return [];
    const filters = parseClassFilters(match[2]);
    if (filters.length === 0) return [];
    return [
        {
            id: `${cardId || 'ability'}:0:spot-x-res`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: 1,
                            target: spotSubject.target,
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'RESISTANCE',
                    value: 1,
                    target: [filters],
                    expiresAtPhase: 'SKIRMISH',
                    countFromSpot: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/**
 * « Response: If you play a shire event, discard this condition to heal each Hobbit. »
 * (Simple Living…)
 */
function parseResponsePlayDiscardHealEachAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const re =
        /(?:\*\*|<(?:keyword)>)Response:?(?:\s*<\/(?:keyword)>)?(?:\*\*)?\s*If you play\s+(?:a|an)\s+([\s\S]+?),\s*discard this(?:\s+(?:condition|possession|card))?\s+to heal each\s+([^.]+)\.?/gi;
    const found: Record<string, unknown>[] = [];
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const playedFilters = parseClassFilters(match[1]);
        const healFilters = parseClassFilters(match[2]);
        if (playedFilters.length === 0 || healFilters.length === 0) continue;
        if (/\b(and|or|who|whose|from)\b/i.test(match[2])) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:resp-play-discard-heal`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: { type: 'YOU_PLAY', played: [playedFilters] },
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                },
            ],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    target: [healFilters],
                    all: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Make a Rohan Man who has resistance 4 or more strength +2 for each wound
 * on each minion he or she is skirmishing. » (Rally Cry…)
 */
function parseStandaloneMakePerWoundSkirmishingAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Make\s+(?:a|an)\s+([\s\S]+?)\s+who has resistance\s+(\d+)\s+or more\s+strength\s*\+\s*(\d+)\s+for each wound on each minion (?:he or she|he|she|it|they) is skirmishing\.?$/i
    );
    if (!match) return [];
    const filters = parseClassFilters(match[1]);
    if (filters.length === 0) return [];
    const minResistance = parseInt(match[2], 10);
    const value = parseInt(match[3], 10);
    if (
        !Number.isFinite(minResistance) ||
        minResistance < 0 ||
        !Number.isFinite(value) ||
        value === 0
    ) {
        return [];
    }

    return [
        {
            id: `${cardId || 'ability'}:0:make-per-wound-skirmish`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                    expiresAtPhase: 'SKIRMISH',
                    targetMinResistance: minResistance,
                    perWoundOnSkirmishing: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(working),
        },
    ];
}

/**
 * « Spot a companion to make a men minion strength +1 for each wound on that companion. »
 * (Bring Down the Wall…)
 */
function parseStandaloneSpotMakePerWoundOnThatAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Spot\s+(?:a|an)\s+([\s\S]+?)\s+to make\s+(?:a|an)\s+([\s\S]+?)\s+strength\s*\+\s*(\d+)\s+for each wound on that\s+(companion|minion|character)\.?$/i
    );
    if (!match) return [];
    const spotFilters = parseClassFilters(match[1]);
    const targetFilters = parseClassFilters(match[2]);
    const value = parseInt(match[3], 10);
    if (
        spotFilters.length === 0 ||
        targetFilters.length === 0 ||
        !Number.isFinite(value) ||
        value <= 0
    ) {
        return [];
    }
    return [
        {
            id: `${cardId || 'ability'}:0:spot-make-per-wound`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: 1,
                            target: [spotFilters],
                            mode: 'DESIGNATION',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [targetFilters],
                    expiresAtPhase: 'SKIRMISH',
                    perWoundsOnCostTarget: true,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(working),
        },
    ];
}

/**
 * « Each time a Shadow condition is played, you may exert a minion. »
 * (Rush of Steeds…)
 */
function parseEachTimeShadowConditionExertMinionAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time a Shadow condition is played,\s*you may exert (?:a|an) minion\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:shadow-cond-exert`,
            phases: [],
            optional: true,
            trigger: {
                type: 'YOU_PLAY',
                played: [['SHADOW', 'CONDITION']],
                anyCamp: true,
            },
            cost: [],
            effects: [
                {
                    type: 'EXERT',
                    count: 1,
                    target: [['MINION']],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Response: If a minion exerts as a cost of its special ability,
 * discard this condition to prevent that and return that minion to hand.
 * (Rush of Steeds…)
 */
function parsePreventMinionExertCostReturnResponses(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)Response:?(?:\s*<\/(?:keyword)>)?(?:\*\*)?\s*If a minion exerts as a cost of its special ability,\s*discard this(?:\s+(?:condition|possession|card))?\s+to prevent that and return that minion to (?:its|his|her|their) owner[''\u2019]?s hand\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        found.push({
            id: `${cardId || 'ability'}:${found.length}:prevent-minion-exert-return`,
            phases: ['RESPONSE'],
            trigger: {
                type: 'ABOUT_TO_USE_ABILITY',
                sourceTarget: [['MINION']],
                requiresExertCost: true,
            },
            cost: [
                {
                    discardFromPlay: [{ count: 1, target: 'SELF' }],
                },
            ],
            // RETURN avant CANCEL : CANCEL vide le pendingEvent.
            effects: [
                {
                    type: 'RETURN_TO_HAND',
                    target: 'PENDING_ABILITY_SOURCE',
                },
                { type: 'CANCEL_ABILITY_EFFECT' },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * « Make a Hobbit strength +1 for each companion who has resistance 7 or more. »
 * (Sworn Companion…) — event sans marqueur de phase.
 */
function parseStandaloneMakePerMinResistanceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Make\s+(?:a|an)\s+([\s\S]+?)\s+strength\s*\+\s*(\d+)\s+for each\s+([\s\S]+?)\s+who has resistance\s+(\d+)\s+or more\.?$/i
    );
    if (!match) return [];
    const targetFilters = parseClassFilters(match[1]);
    const perFilters = parseClassFilters(match[3]);
    const value = parseInt(match[2], 10);
    const minResistance = parseInt(match[4], 10);
    if (
        targetFilters.length === 0 ||
        perFilters.length === 0 ||
        !Number.isFinite(value) ||
        value <= 0 ||
        !Number.isFinite(minResistance) ||
        minResistance <= 0
    ) {
        return [];
    }
    return [
        {
            id: `${cardId || 'ability'}:0:make-per-min-res`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [targetFilters],
                    expiresAtPhase: 'SKIRMISH',
                    perSpot: {
                        target: [perFilters],
                        minResistance,
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/**
 * « If there are 4 or more shire cards in your discard pile, make a Hobbit
 * strength +1 for each Hobbit you can spot. » (Chance Observation…)
 */
function parseStandaloneDiscardCountMakePerSpotAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<symbol>([^<]+)<\/symbol>/gi, '$1 ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^If there are (\d+) or more\s+([\s\S]+?)\s+cards? in your discard pile,\s*make\s+(?:a|an)\s+([\s\S]+?)\s+strength\s*\+\s*(\d+)\s+for each\s+([\s\S]+?)\s+you can spot\.?$/i
    );
    if (!match) return [];
    const discardCount = parseInt(match[1], 10);
    const discardFilters = parseClassFilters(match[2]);
    const targetFilters = parseClassFilters(match[3]);
    const value = parseInt(match[4], 10);
    const perFilters = parseClassFilters(match[5]);
    if (
        !Number.isFinite(discardCount) ||
        discardCount <= 0 ||
        discardFilters.length === 0 ||
        targetFilters.length === 0 ||
        !Number.isFinite(value) ||
        value <= 0 ||
        perFilters.length === 0
    ) {
        return [];
    }
    return [
        {
            id: `${cardId || 'ability'}:0:discard-count-make-per-spot`,
            phases: [],
            cost: [],
            requiresDiscardMatching: {
                count: discardCount,
                target: [discardFilters],
            },
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [targetFilters],
                    expiresAtPhase: 'SKIRMISH',
                    perSpot: { target: [perFilters] },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

const FR_HAND_CARD_NOUNS: Record<string, string> = {
    minion: 'un séide',
    companion: 'un compagnon',
    ally: 'un allié',
    condition: 'une condition',
    possession: 'une possession',
    event: 'un événement',
    artifact: 'un artefact',
    card: 'une carte',
};

/**
 * « an <symbol>urukhai</symbol> minion » → « un séide <symbol>urukhai</symbol> »
 * (libellé FR de choix). Nom inconnu → null (pas de libellé mixte).
 */
function frHandCardPhrase(raw: string): string | null {
    const symbols = raw.match(/<symbol>[^<]+<\/symbol>/gi) || [];
    const words = raw
        .replace(/<symbol>[^<]+<\/symbol>/gi, ' ')
        .replace(/^\s*(a|an)\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    const noun = FR_HAND_CARD_NOUNS[words.toLowerCase()];
    if (!noun) return null;
    return [noun, ...symbols].join(' ');
}

/**
 * « Spot an X to draw N cards. Then discard M cards from hand or discard
 * an Y from hand. » (Strange Device…) — event sans marqueur de phase.
 */
function parseStandaloneSpotDrawThenDiscardChoiceAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    // Symboles gardés : parseClassFilters les lit.
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Spot\s+([\s\S]+?)\s+to draw\s+(a|an|one|two|three|\d+)\s+cards?\.\s*Then discard\s+(a|one|two|\d+)\s+cards?\s+from hand\s+or discard\s+(?:a|an)\s+([\s\S]+?)\s+from hand\.?$/i
    );
    if (!match) return [];
    if (/\b(and|or)\b/i.test(match[1])) return [];
    const spotSubject = parseExertSubject(match[1].trim(), cardTitle, text);
    if (!spotSubject || !Array.isArray(spotSubject.target)) return [];
    const drawCount = parseBurdenWord(match[2]);
    const discardCount = parseBurdenWord(match[3]);
    const handFilters = parseClassFilters(match[4]);
    const handPhrase = frHandCardPhrase(match[4]);
    if (
        !drawCount ||
        !discardCount ||
        handFilters.length === 0 ||
        !handPhrase
    ) {
        return [];
    }
    return [
        {
            id: `${cardId || 'ability'}:0:spot-draw-then-discard-choice`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: spotSubject.count,
                            target: spotSubject.target,
                        },
                    ],
                },
            ],
            effects: [
                { type: 'DRAW', count: drawCount },
                {
                    type: 'CHOOSE_ONE',
                    options: [
                        {
                            label: `Défausser ${discardCount} carte${
                                discardCount > 1 ? 's' : ''
                            } de votre main`,
                            effects: [
                                {
                                    type: 'DISCARD_FROM_HAND',
                                    count: discardCount,
                                },
                            ],
                        },
                        {
                            label: `Défausser ${handPhrase} de votre main`,
                            effects: [
                                {
                                    type: 'DISCARD_FROM_HAND',
                                    count: 1,
                                    filters: [handFilters],
                                },
                            ],
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/**
 * « Prevent a Hobbit from being overwhelmed unless his or her strength is
 * tripled. [Then, if the fellowship is at a dwelling site, you may discard
 * 2 cards from hand to return this event to your hand.] »
 * (No Worse for Wear…) — event sans marqueur de phase.
 */
function parseStandalonePreventOverwhelmEventAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = stripAbilityMarkup(
        text.replace(/<br\s*\/?>/gi, ' ').replace(/\*\*/g, ' ')
    );
    const match = working.match(
        /^Prevent\s+((?:a|an)\s+[\s\S]+?)\s+from being overwhelmed unless (?:his or her|his|her|its|their)\s+strength is tripled\.(?:\s*Then,?\s*if the fellowship is at (?:a|an)\s+(\w+)\s+site,\s*you may discard\s+(a|one|two|\d+)\s+cards?\s+from hand to return this event to your hand\.?)?$/i
    );
    if (!match) return [];
    const filters = parseClassFilters(match[1].replace(/^(a|an)\s+/i, ''));
    if (filters.length === 0) return [];
    const effects: Record<string, unknown>[] = [
        {
            type: 'SET_OVERWHELM_FACTOR',
            target: [filters],
            factor: 3,
            expiresAtPhase: 'SKIRMISH',
        },
    ];
    if (match[2]) {
        const siteKeyword = normalizeFilterToken(match[2]);
        const discardCount = parseBurdenWord(match[3] || '');
        if (!VALID_KEYWORDS.has(siteKeyword) || !discardCount) return [];
        effects.push({
            type: 'CHOOSE_ONE',
            options: [
                { label: 'Passer', effects: [] },
                {
                    label: `Défausser ${discardCount} carte${
                        discardCount > 1 ? 's' : ''
                    } pour reprendre cet événement`,
                    requiresAtSiteKeyword: siteKeyword,
                    effects: [
                        { type: 'DISCARD_FROM_HAND', count: discardCount },
                        { type: 'RETURN_TO_HAND', target: 'SELF' },
                    ],
                },
            ],
        });
    }
    return [
        {
            id: `${cardId || 'ability'}:0:prevent-overwhelm-event`,
            phases: [],
            cost: [],
            effects,
            source: 'SELF',
            text: match[0].replace(/[.\s]+$/u, '').trim(),
        },
    ];
}

/**
 * « Make a Hobbit strength +2. If that Hobbit wins this skirmish, you may
 * remove a burden. » (Hope is Kindled…) — event sans marqueur de phase.
 */
function parseStandaloneMakeWinsRemoveBurdenAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Make\s+((?:a|an)\s+[\s\S]+?)\s+strength\s*\+\s*(\d+)\.\s*(If that\s+[\s\S]+?\s+wins this skirmish,\s*you may remove (a|an|one|\d+) burdens?)\.?$/i
    );
    if (!match) return [];
    const filters = parseClassFilters(match[1].replace(/^(a|an)\s+/i, ''));
    const value = parseInt(match[2], 10);
    const burdens = parseBurdenWord(match[4]);
    if (filters.length === 0 || !Number.isFinite(value) || value <= 0) {
        return [];
    }
    if (!burdens) return [];
    return [
        {
            id: `${cardId || 'ability'}:0:make-wins-remove-burden`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                    expiresAtPhase: 'SKIRMISH',
                },
                {
                    type: 'ARM_WIN_FOLLOW_UP',
                    target: [filters],
                    optional: true,
                    effects: [{ type: 'REMOVE_BURDENS', count: burdens }],
                    text: stripAbilityMarkup(match[3]),
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/**
 * « Make a [classe] strength +N. If he or she is skirmishing a [classe],
 * your opponents cannot use special abilities. » (Concealment…)
 */
function parseStandaloneMakeIfSkirmishingForbidAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Make\s+((?:a|an)\s+[\s\S]+?)\s+strength\s*\+\s*(\d+)\.\s*If (?:he or she|he|she) is skirmishing ((?:a|an)\s+[\s\S]+?),\s*your opponents cannot use special abilities\.?$/i
    );
    if (!match) return [];
    const filters = parseClassFilters(match[1].replace(/^(a|an)\s+/i, ''));
    const value = parseInt(match[2], 10);
    const skirmishFilters = parseClassFilters(
        match[3].replace(/^(a|an)\s+/i, '')
    );
    if (
        filters.length === 0 ||
        skirmishFilters.length === 0 ||
        !Number.isFinite(value) ||
        value <= 0
    ) {
        return [];
    }
    return [
        {
            id: `${cardId || 'ability'}:0:make-if-skirmish-forbid`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [filters],
                    expiresAtPhase: 'SKIRMISH',
                },
                {
                    type: 'FORBID_SKIRMISH_ACTIONS',
                    who: 'OPPONENT',
                    events: false,
                    specialAbilities: true,
                    onlyIfTargetSkirmishing: [skirmishFilters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/**
 * « …make X strength +N. If X wins this skirmish, you may remove a burden. »
 * (Sam 4R307…) : la clause de victoire collée à un bonus de force déjà
 * parsé → `ARM_WIN_FOLLOW_UP` sur la même cible.
 */
function attachWinsRemoveBurdenFollowUp(
    ability: Record<string, unknown>
): void {
    const effects = ability.effects as Record<string, unknown>[] | undefined;
    if (!Array.isArray(effects)) return;
    if (effects.some((e) => e.type === 'ARM_WIN_FOLLOW_UP')) return;
    const text = stripAbilityMarkup(String(ability.text || ''));
    const clause = text.match(
        /If\s+(that\s+[\p{L}'’\- ]+?|[\p{Lu}][\p{L}'’\-]*(?:\s+[\p{Lu}][\p{L}'’\-]*)?|he|she)\s+wins this skirmish,\s*you may remove (a|an|one|\d+) burdens?\.?$/iu
    );
    if (!clause) return;
    const buffs = effects.filter(
        (e) => e.type === 'ADD_TEMP_STAT' && e.stat === 'STRENGTH'
    );
    if (buffs.length !== 1) return;
    const buffTarget = buffs[0]!.target;
    if (!Array.isArray(buffTarget)) return;
    const subject = clause[1]!.trim();
    // Nom propre : doit être la cible du bonus (pas un autre personnage).
    if (!/^(that|he|she)\b/i.test(subject)) {
        const names = (buffTarget as string[][]).flat();
        if (!names.some((n) => n.toLowerCase() === subject.toLowerCase())) {
            return;
        }
    }
    const burdens = parseBurdenWord(clause[2]!);
    if (!burdens) return;
    effects.push({
        type: 'ARM_WIN_FOLLOW_UP',
        target: buffTarget,
        optional: true,
        effects: [{ type: 'REMOVE_BURDENS', count: burdens }],
        text: clause[0]!.replace(/[.\s]+$/u, '').trim(),
    });
}

/**
 * Skirmish: Exert bearer to add twilightN.
 * (Raider Spear / Pertuisane de Pillard…)
 */
function parseExertToAddTwilightAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Exert\s+([\s\S]+?)\s+to add\s*<symbol>twilight(\d+)<\/symbol>\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1].toUpperCase();
        if (/\b(and|or)\b/i.test(match[2])) continue;
        const subject = parseExertSubject(match[2].trim(), cardTitle, text);
        if (!subject) continue;
        const twilight = parseInt(match[3], 10);
        if (!Number.isFinite(twilight) || twilight <= 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:exert-add-twilight`,
            phases: [phase],
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: subject.target,
                            ...(subject.mode ? { mode: subject.mode } : {}),
                        },
                    ],
                },
            ],
            effects: [{ type: 'ADD_TWILIGHT', count: twilight }],
            source: subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Skirmish: Wound a companion or ally skirmishing a raider Man.
 * (Whirling Strike / Coup Tourbillonnant…) — pas de coût, involving = classe.
 */
function parseWoundTargetSkirmishingClassAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /(?:\*\*|<(?:keyword)>)?(Fellowship|Shadow|Maneuver|Archery|Assignment|Skirmish|Regroup):?\s*(?:<\/(?:keyword)>)?(?:\*\*)?\s*Wound\s+((?:a|an)\s+.+?)\s+skirmishing\s+((?:a|an)\s+[^.\n]+)\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const phase = match[1].toUpperCase();
        const victimRaw = match[2].trim().replace(/[.\s]+$/g, '');
        const involvingRaw = match[3].trim().replace(/[.\s]+$/g, '');
        // « companion he is skirmishing » → autre fragment (exert / spot).
        if (
            /\b(he|she|it|bearer|this\s+\w+)\s+is\b/i.test(victimRaw) ||
            /\b(he|she|it|bearer)\b/i.test(involvingRaw)
        ) {
            continue;
        }
        const matchFilters =
            parseArticleOrFilters(victimRaw) ||
            (() => {
                const f = parseClassFilters(victimRaw);
                return f.length ? [f] : null;
            })();
        const involvingFilters = parseClassFilters(involvingRaw);
        if (!matchFilters || involvingFilters.length === 0) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:wound-skirmishing-class`,
            phases: [phase],
            cost: [],
            effects: [
                {
                    type: 'WOUND',
                    count: 1,
                    target: [['CHARACTER']],
                    involving: [involvingFilters],
                    match: matchFilters,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Exert a raider Man to wound a companion he is skirmishing twice. »
 * (Red Wrath / Courroux Sanguinaire…)
 */
function parseStandaloneExertWoundSkirmishingAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    if (
        !/^Exert\s+.+\s+to wound\s+.+\bis skirmishing\b/i.test(plain)
    ) {
        return [];
    }
    // Réutilise le fragment phase via un marqueur Skirmish synthétique
    // (la colonne Class porte déjà SKIRMISH pour ces événements).
    const wrapped = `<keyword>Skirmish:</keyword> ${String(text || '').trim()}`;
    return parseAbilities(wrapped, cardTitle, cardId) || [];
}

/**
 * « Exert a Gandalf Wizard and spot 2 companions who each have resistance 7
 * or more to wound a minion that Wizard is skirmishing twice. »
 * (Prolonged Struggle…) — phases vides → carte.phases (Skirmish).
 */
function parseStandaloneExertAndSpotMinResWoundSkirmishingAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const plain = stripAbilityMarkup(text).replace(/\s+/g, ' ').trim();
    const match = plain.match(
        /^Exert\s+([\s\S]+?)\s+and spot\s+(\d+)\s+([\s\S]+?)\s+who each have resistance\s+(\d+)\s+or more\s+to wound\s+(?:a|an)\s+([\s\S]+?)\s+that\s+\w+\s+is skirmishing(?:\s+(once|twice|(?:\d+)\s+times))?\.?$/i
    );
    if (!match) return [];
    if (/\b(and|or)\b/i.test(match[1])) return [];

    const woundSubject = parseExertSubject(match[1], cardTitle, text);
    if (!woundSubject || !Array.isArray(woundSubject.target)) return [];

    const spotCount = parseInt(match[2], 10);
    const minResistance = parseInt(match[4], 10);
    if (
        !Number.isFinite(spotCount) ||
        spotCount < 1 ||
        !Number.isFinite(minResistance) ||
        minResistance < 0
    ) {
        return [];
    }
    const spotFilters = parseClassFilters(match[3].trim());
    if (spotFilters.length === 0) return [];

    const woundClassRaw = match[5].trim();
    if (
        /\b(if|that|who|whose|bearing|with|from|except)\b/i.test(woundClassRaw)
    ) {
        return [];
    }
    const woundFilters = parseClassFilters(woundClassRaw);
    if (woundFilters.length === 0) return [];

    let woundCount = 1;
    if (match[6]) {
        const timesRaw = match[6].toLowerCase();
        if (timesRaw === 'once') woundCount = 1;
        else if (timesRaw === 'twice') woundCount = 2;
        else {
            const n = parseInt(timesRaw, 10);
            if (!Number.isFinite(n) || n < 1) return [];
            woundCount = n;
        }
    }

    return [
        {
            id: `${cardId || 'ability'}:0:exert-spot-res-wound-sk`,
            phases: [],
            cost: [
                {
                    exert: [
                        {
                            count: woundSubject.count,
                            target: woundSubject.target,
                            ...(woundSubject.mode
                                ? { mode: woundSubject.mode }
                                : {}),
                        },
                    ],
                    spot: [
                        {
                            count: spotCount,
                            target: [spotFilters],
                            minResistance,
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'WOUND',
                    count: woundCount,
                    target: [['CHARACTER']],
                    involving: 'COST_TARGET',
                    match: [woundFilters],
                },
            ],
            source: 'SELF',
            text: plain.replace(/[.\s]+$/u, '').trim(),
        },
    ];
}

/**
 * « Reveal your hand to make a Wraith minion strength +1 for each Wraith
 * minion in your hand. » (Riders in Black…)
 */
function parseStandaloneRevealHandMakePerHandMatchAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = String(text || '')
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Reveal your hand to make (?:a|an)\s+([\s\S]+?)\s+strength\s*([+\-–−]?\d+)\s+for each\s+([\s\S]+?)\s+in your hand\.?$/i
    );
    if (!match) return [];
    const targetFilters = parseClassFilters(match[1].trim());
    const perFilters = parseClassFilters(match[3].trim());
    if (targetFilters.length === 0 || perFilters.length === 0) return [];
    const value = parseInt(
        match[2].replace(/[–−]/g, '-').replace(/^\+/, ''),
        10
    );
    if (!Number.isFinite(value) || value === 0) return [];
    return [
        {
            id: `${cardId || 'ability'}:0:reveal-hand-per-hand`,
            phases: [],
            cost: [],
            effects: [
                { type: 'REVEAL_HAND', whose: 'SELF' },
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    target: [targetFilters],
                    expiresAtPhase: 'SKIRMISH',
                    perCardsInHand: {
                        whose: 'OWNER',
                        match: [perFilters],
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/**
 * « Spot a [gandalf] Wizard to reveal your hand and make a minion strength –3
 * for each companion in your hand (or –4 for each if the fellowship is at a
 * battleground site). » (Inspiration…)
 */
function parseStandaloneSpotRevealHandPerHandSiteBonusAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = String(text || '')
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Spot\s+([\s\S]+?)\s+to reveal your hand and make (?:a|an)\s+([\s\S]+?)\s+strength\s*([+\-–−]?\d+)\s+for each\s+([\s\S]+?)\s+in your hand\s*\(\s*or\s*([+\-–−]?\d+)\s+for each if the fellowship is at (?:a|an)\s+(\w+)\s+site\s*\)\.?$/i
    );
    if (!match) return [];
    if (/\b(and|or)\b/i.test(match[1])) return [];
    const spotSubject = parseExertSubject(match[1].trim(), cardTitle, text);
    if (!spotSubject || spotSubject.target === 'SELF' || spotSubject.target === 'BEARER') {
        return [];
    }
    const targetFilters = parseClassFilters(match[2].trim());
    const perFilters = parseClassFilters(match[4].trim());
    if (targetFilters.length === 0 || perFilters.length === 0) return [];
    const value = parseInt(
        match[3].replace(/[–−]/g, '-').replace(/^\+/, ''),
        10
    );
    const siteValue = parseInt(
        match[5].replace(/[–−]/g, '-').replace(/^\+/, ''),
        10
    );
    const siteKeyword = normalizeFilterToken(match[6].trim());
    if (
        !Number.isFinite(value) ||
        value === 0 ||
        !Number.isFinite(siteValue) ||
        siteValue === 0 ||
        !VALID_KEYWORDS.has(siteKeyword)
    ) {
        return [];
    }
    return [
        {
            id: `${cardId || 'ability'}:0:spot-reveal-hand-site`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: spotSubject.count,
                            target: spotSubject.target,
                        },
                    ],
                },
            ],
            effects: [
                { type: 'REVEAL_HAND', whose: 'SELF' },
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value,
                    valueIfAtSiteKeyword: {
                        keyword: siteKeyword,
                        value: siteValue,
                    },
                    target: [targetFilters],
                    expiresAtPhase: 'SKIRMISH',
                    perCardsInHand: {
                        whose: 'OWNER',
                        match: [perFilters],
                    },
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0])
                .replace(/\s+/g, ' ')
                .replace(/[.\s]+$/u, '')
                .trim(),
        },
    ];
}

/**
 * « Each time a companion loses a fierce skirmish involving a [wraith] minion,
 * you may shuffle a [wraith] card from your discard pile into your draw deck. »
 * (Hatred Stirred…)
 */
function parseLosesFierceSkirmishShuffleDiscardAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /Each time (?:a |an )?([\s\S]+?) loses a fierce skirmish involving (?:a |an )?([\s\S]+?),\s*you may shuffle (?:a |an )?([\s\S]+?) from your discard pile into your draw deck\.?/gi;
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const loserParsed = parseLosesSkirmishLoser(match[1].trim());
        if (
            !loserParsed ||
            loserParsed.loser === 'SELF' ||
            loserParsed.loser === 'BEARER'
        ) {
            continue;
        }
        const involvingFilters = parseClassFilters(match[2].trim());
        const shuffleFilters = parseClassFilters(match[3].trim());
        if (involvingFilters.length === 0 || shuffleFilters.length === 0) {
            continue;
        }
        found.push({
            id: `${cardId || 'ability'}:${found.length}:lose-fierce-shuffle`,
            phases: ['RESPONSE'],
            optional: true,
            trigger: {
                type: 'LOSES_SKIRMISH',
                loser: loserParsed.loser,
                involving: [involvingFilters],
                fierce: true,
            },
            cost: [],
            effects: [
                {
                    type: 'PLACE_FROM_DISCARD_ON_DECK',
                    position: 'SHUFFLE',
                    target: [shuffleFilters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Exert a Rohan companion to make him or her strength +3 (and damage +1 if…). »
 * (War Now Calls Us…) — phases vides → carte.phases.
 */
function parseStandaloneExertMakeStatAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = String(text || '')
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Exert\s+([\s\S]+?)\s+to make\s+((?:him or her|him|her|it)\s+[\s\S]+)$/i
    );
    if (!match) return [];
    if (/\b(and|or)\b/i.test(match[1])) return [];
    if (/\bfor each\b/i.test(match[2])) return [];
    if (/\bto wound\b/i.test(working)) return [];

    const subject = parseExertSubject(match[1], cardTitle, text);
    if (!subject) return [];
    // Synthétique : parseUntilExpiry sans marqueur → SKIRMISH (événements buff).
    const parsedMake = parseMakeTargetAndEffects(
        match[2],
        subject.target,
        'SKIRMISH'
    );
    if (!parsedMake || parsedMake.effects.length === 0) return [];
    if (
        !parsedMake.effects.every(
            (e) =>
                e.type === 'ADD_TEMP_STAT' || e.type === 'ADD_TEMP_KEYWORD'
        )
    ) {
        return [];
    }

    return [
        {
            id: `${cardId || 'ability'}:0:exert-make-stat`,
            phases: [],
            cost: [
                {
                    exert: [
                        {
                            count: subject.count,
                            target: subject.target,
                            ...(subject.mode ? { mode: subject.mode } : {}),
                        },
                    ],
                },
            ],
            effects: parsedMake.effects,
            source: subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(working),
        },
    ];
}

/**
 * « If / While bearer is mounted, bearer is Damage +1. » (Rider's Spear…)
 */
function parseIfBearerMountedKeywordAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const kwTail =
        '((?:<keyword>[^<]*</keyword>|\\*\\*[^*]+\\*\\*|defender\\s*\\+\\s*\\d+|damage\\s*\\+\\s*\\d+|fierce)\\.?)';
    const re = new RegExp(
        `(?:If|While)\\s+bearer is mounted,?\\s*(?:he or she|bearer)\\s+is\\s+${kwTail}`,
        'gi'
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(text)) !== null) {
        const grant = parseWhileKeywordGrant(match[1]);
        if (!grant) continue;
        found.push({
            id: `${cardId || 'ability'}:${found.length}:bearer-mounted-kw`,
            phases: [],
            trigger: {
                type: 'WHILE',
                bearing: { target: [['MOUNT']] },
            },
            cost: [],
            effects: [
                {
                    type: 'MODIFY_KEYWORD',
                    keyword: grant.keyword,
                    target: 'BEARER',
                },
            ],
            source: 'ATTACHMENT',
            text: stripAbilityMarkup(match[0]),
        });
    }
    return found;
}

/**
 * Exert Name to remove twilightN for each X signet you spot.
 * (Straining Towards Us…) — phases = colonne Class.
 */
function parseStandaloneExertRemoveTwilightPerSpotAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const re =
        /^Exert\s+([\s\S]+?)\s+to remove\s+(?:<symbol>)?twilight(\d+)(?:<\/symbol>)?\s+for each\s+([\s\S]+?)\s+you(?: can)? spot\.?$/i;
    const raw = String(text || '')
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const m = raw.match(re);
    if (!m) return found;
    if (/\b(and|or)\b/i.test(m[1])) return found;
    const subject = parseExertSubject(m[1].trim(), cardTitle, text);
    if (!subject) return found;
    const twilightPer = parseInt(m[2], 10);
    if (!Number.isFinite(twilightPer) || twilightPer <= 0) return found;
    const spotCollapsed = collapseSignetPhrases(m[3]);
    const spotFilters = parseClassFilters(spotCollapsed);
    if (spotFilters.length === 0) return found;
    // 1 crépuscule × N spotés (twilight1) — countFromSpot.
    if (twilightPer !== 1) return found;
    found.push({
        id: `${cardId || 'ability'}:${found.length}:exert-twilight-per-spot`,
        phases: [],
        cost: [
            {
                exert: [
                    {
                        count: subject.count,
                        target: subject.target,
                        ...(subject.mode ? { mode: subject.mode } : {}),
                    },
                ],
                spot: [
                    {
                        count: 1,
                        target: [spotFilters],
                    },
                ],
            },
        ],
        effects: [{ type: 'REMOVE_TWILIGHT', countFromSpot: true }],
        source: 'SELF',
        text: stripAbilityMarkup(m[0]),
    });
    return found;
}

/**
 * Exert Name to make an unbound companion with the X signet strength +N
 * for each threat you can spot. (At His Command…)
 */
function parseStandaloneExertMakePerThreatAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const found: Record<string, unknown>[] = [];
    const raw = String(text || '')
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const m = raw.match(
        /^Exert\s+([\s\S]+?)\s+to make\s+(?:a|an)\s+([\s\S]+?)\s+strength\s*\+\s*(\d+)\s+for each threat you(?: can)? spot\.?$/i
    );
    if (!m) return found;
    if (/\b(and|or)\b/i.test(m[1])) return found;
    const subject = parseExertSubject(m[1].trim(), cardTitle, text);
    if (!subject) return found;
    const filters = parseClassFilters(m[2].trim());
    if (filters.length === 0) return found;
    const value = parseInt(m[3], 10);
    if (!Number.isFinite(value) || value <= 0) return found;
    found.push({
        id: `${cardId || 'ability'}:${found.length}:exert-make-per-threat`,
        phases: [],
        cost: [
            {
                exert: [
                    {
                        count: subject.count,
                        target: subject.target,
                        ...(subject.mode ? { mode: subject.mode } : {}),
                    },
                ],
            },
        ],
        effects: [
            {
                type: 'ADD_TEMP_STAT',
                stat: 'STRENGTH',
                value,
                target: [filters],
                expiresAtPhase: 'SKIRMISH',
                perThreats: true,
            },
        ],
        source: 'SELF',
        text: stripAbilityMarkup(m[0]),
    });
    return found;
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Make a raider Man strength +3 (or +6 if you have initiative). »
 * (New Strength Came Now…) — refuse and / Damage / named-only complex.
 * Aussi : résistance (Pledge of Loyalty) / escarmouche damage bonus (Battle Cry).
 */
function parseStandaloneMakeInitiativeAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Make\s+((?:a|an)\s+.+?\s+strength\s*\+\s*\d+\s*\(\s*or\s*\+\s*\d+\s+(?:if|at|when)[\s\S]+?\))\s*\.?$/i
    );
    if (!match) return [];

    const parsedMake = parseMakeTargetAndEffects(
        match[1],
        [['']],
        'SKIRMISH'
    );
    if (
        !parsedMake ||
        parsedMake.effects.length === 0 ||
        !Array.isArray(parsedMake.target)
    ) {
        return [];
    }
    if (
        !parsedMake.effects.every((e) => {
            if (e.type !== 'ADD_TEMP_STAT') return false;
            return (
                e.valueIfInitiative != null ||
                e.valueIfResistance != null ||
                e.valueIfSkirmishing != null ||
                e.valueIfFewerCardsInHand != null ||
                e.valueIfSpot != null ||
                e.valueIfAtSiteKeyword != null ||
                e.valueIfFellowshipMovedMoreThanOnce != null ||
                e.valueIfTargetKeyword != null
            );
        })
    ) {
        return [];
    }

    return [
        {
            id: `${cardId || 'ability'}:0:make-or-bonus`,
            phases: [],
            cost: [],
            effects: parsedMake.effects.map((effect) =>
                effect.type === 'ADD_TEMP_STAT'
                    ? { ...effect, target: parsedMake.target }
                    : effect
            ),
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * « Make a [classe] strength +N (or +M if you remove K burdens). »
 * (Whatever Means…) — choix +N, ou retirer K fardeaux et +M.
 */
function parseStandaloneMakeOrRemoveBurdensAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<(symbol|keyword)>(.*?)<\/\1>/gi, '$2')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Make\s+((?:a|an)\s+.+?)\s+strength\s+\+(\d+)\s+\(\s*or\s+\+(\d+)\s+if you remove\s+(\d+)\s+burdens?\s*\)\.?$/i
    );
    if (!match) return [];
    const filters = [...new Set(parseClassFilters(match[1].trim()))];
    if (filters.length === 0) return [];
    const base = parseInt(match[2], 10);
    const bonus = parseInt(match[3], 10);
    const burdens = parseInt(match[4], 10);
    if (
        !Number.isFinite(base) ||
        !Number.isFinite(bonus) ||
        !Number.isFinite(burdens) ||
        base <= 0 ||
        bonus <= 0 ||
        burdens <= 0
    ) {
        return [];
    }

    const buff = (value: number) => ({
        type: 'ADD_TEMP_STAT' as const,
        stat: 'STRENGTH' as const,
        value,
        target: [filters],
        expiresAtPhase: 'SKIRMISH' as const,
    });

    return [
        {
            id: `${cardId || 'ability'}:0:make-or-burdens`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'CHOOSE_ONE',
                    title: 'CHOIX',
                    options: [
                        {
                            label: `Force +${base}`,
                            effects: [buff(base)],
                        },
                        {
                            label: `Retirer ${burdens} point${
                                burdens > 1 ? 's' : ''
                            }-fardeau et force +${bonus}`,
                            effects: [
                                { type: 'REMOVE_BURDENS', count: burdens },
                                buff(bonus),
                            ],
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * « Exert the Ring-bearer and a Dwarf to make that Dwarf strength +X,
 * where X equals that Dwarf's resistance. » (Fallen Lord…)
 */
function parseStandaloneExertRingBearerAndClassResistanceStrengthAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = String(text || '')
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Exert the Ring-bearer and (?:a|an)\s+([\w’-]+)\s+to make that \1 strength \+X,\s*where X equals that \1(?:'s|’s) resistance\.?$/i
    );
    if (!match) return [];
    const filters = parseClassFilters(match[1]);
    if (filters.length === 0) return [];

    return [
        {
            id: `${cardId || 'ability'}:0:exert-rb-class-res-str`,
            phases: [],
            cost: [
                {
                    exert: [
                        {
                            count: 1,
                            target: [['RING-BEARER']],
                            mode: 'DESIGNATION',
                        },
                        {
                            count: 1,
                            target: [filters],
                            mode: 'DESIGNATION',
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'ADD_TEMP_STAT',
                    stat: 'STRENGTH',
                    value: 0,
                    valueFromTargetStat: 'RESISTANCE',
                    target: [filters],
                    expiresAtPhase: 'SKIRMISH',
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * « Spot an Elf to heal each companion who has resistance 5 or more. »
 * (Farewell to Lórien…)
 */
function parseStandaloneSpotHealEachMinResistanceAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Spot\s+([\s\S]+?)\s+to heal each\s+([\s\S]+?)\s+who has resistance\s+(\d+)\s+or more\.?$/i
    );
    if (!match) return [];
    if (/\b(and|or)\b/i.test(match[1])) return [];
    const spotSubject = parseExertSubject(match[1].trim(), cardTitle, text);
    if (
        !spotSubject ||
        spotSubject.target === 'SELF' ||
        spotSubject.target === 'BEARER'
    ) {
        return [];
    }
    const filters = parseClassFilters(match[2]);
    if (filters.length === 0) return [];
    const minResistance = parseInt(match[3], 10);
    if (!Number.isFinite(minResistance) || minResistance < 0) return [];

    return [
        {
            id: `${cardId || 'ability'}:0:spot-heal-each-min-res`,
            phases: [],
            cost: [
                {
                    spot: [
                        {
                            count: spotSubject.count,
                            target: spotSubject.target,
                        },
                    ],
                },
            ],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    all: true,
                    minResistance,
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * « Heal each [filters] who has resistance N or more. » (Much-needed Rest…)
 */
function parseStandaloneHealEachMinResistanceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const working = text
        .replace(/<\/?keyword>/gi, '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\*\*/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    const match = working.match(
        /^Heal each\s+([\s\S]+?)\s+who has resistance\s+(\d+)\s+or more\.?$/i
    );
    if (!match) return [];
    const filters = parseClassFilters(match[1]);
    if (filters.length === 0) return [];
    const minResistance = parseInt(match[2], 10);
    if (!Number.isFinite(minResistance) || minResistance < 0) return [];

    return [
        {
            id: `${cardId || 'ability'}:0:heal-each-min-res`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'HEAL',
                    count: 1,
                    all: true,
                    minResistance,
                    target: [filters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Heal Name (or cancel Name's skirmish if he has more vitality than the
 * minion or minions he is skirmishing). » (Sneaking!…)
 */
function parseStandaloneHealOrCancelSkirmishAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const plain = text
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    // Ignore le mot-clé Stealth en tête (`**` ou `<keyword>`).
    const body = plain
        .replace(
            /^(?:\*\*|<(?:keyword)>)?Stealth\.?(?:\*\*|<\/(?:keyword)>)?\s*/i,
            ''
        )
        .trim();
    const match = body.match(
        /^Heal\s+([\p{L}][\p{L}'’\-]*)\s+\(or cancel \1[''’]?s skirmish if (?:he|she|it) has more vitality than the minion or minions (?:he|she|it) is skirmishing\)\.?$/iu
    );
    if (!match) return [];
    const rawName = match[1].trim();
    if (!rawName || /\b(and|or|each|a|an)\b/i.test(rawName)) return [];
    // Nom propre : casse mixte pour le matcher titre.
    const titleFilter =
        rawName.charAt(0).toUpperCase() + rawName.slice(1);

    return [
        {
            id: `${cardId || 'ability'}:0:heal-or-cancel`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'CHOOSE_ONE',
                    title: 'CHOISISSEZ',
                    message:
                        'Soigner ou annuler le combat ?',
                    options: [
                        {
                            label: `Soigner ${titleFilter}`,
                            effects: [
                                {
                                    type: 'HEAL',
                                    count: 1,
                                    target: [[titleFilter]],
                                },
                            ],
                        },
                        {
                            label: `Annuler le combat de ${titleFilter}`,
                            effects: [
                                {
                                    type: 'CANCEL_SKIRMISH',
                                    involving: [[titleFilter]],
                                },
                            ],
                            requiresMoreVitalityThanSkirmishingMinions: true,
                        },
                    ],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(body),
        },
    ];
}

/** Événements sans balise de phase (phase = colonne Class) :
 * « Heal a Hobbit for each minion you spot. » (Unharmed…)
 */
function parseStandaloneHealForEachSpotAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const match = text
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^Heal\s+(a|an)\s+([\s\S]+?)\s+for each\s+([\s\S]+?)\s+you spot\.?$/i
        );
    if (!match) return [];
    if (/\b(and|or|may|from|except|wound)\b/i.test(match[2])) return [];
    if (/\b(and|or|may|from|except)\b/i.test(match[3])) return [];

    const healFilters = parseClassFilters(match[2]);
    const spotFilters = parseClassFilters(match[3]);
    if (healFilters.length === 0 || spotFilters.length === 0) return [];
    if (!isCharacterishHealTarget([healFilters])) return [];

    return [
        {
            id: `${cardId || 'ability'}:0:heal-for-each-spot`,
            phases: [],
            cost: [
                {
                    spot: [{ count: 1, target: [spotFilters] }],
                },
            ],
            effects: [
                {
                    type: 'HEAL',
                    multiFromSpot: true,
                    target: [healFilters],
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Play Gollum from your draw deck or discard pile to add a threat. »
 */
function parseStandalonePlayFromDeckOrDiscardAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const match = text
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^Play\s+([A-ZÀ-Ÿ][a-zà-ÿ][\w'’-]*)\s+from your draw deck or discard pile\s+to add\s+(a|an|one|\d+)\s+threats?\.?$/i
        );
    if (!match) return [];

    const name = match[1].trim();
    const threatCount = parseCultureTokenCount(match[2]);
    if (!name || !threatCount) return [];
    // Nom propre (casse mixte) pour le matcher — pas de filtre d’affichage UI.
    const titleFilter =
        name.charAt(0).toUpperCase() + name.slice(1);

    return [
        {
            id: `${cardId || 'ability'}:0:play-deck-discard`,
            phases: [],
            cost: [],
            effects: [
                {
                    type: 'PLAY_FROM_DECK_OR_DISCARD',
                    target: [[titleFilter]],
                },
                { type: 'ADD_THREATS', count: threatCount },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Remove a Free Peoples culture token to add a threat. » (Sauron’s Might…)
 * Refuse toute suite (deck bottom, etc.) : la phrase doit être le gametext utile.
 */
function parseStandaloneRemoveTokenAddThreatAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const firstSentence = text
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^Remove (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\s+to add (a|an|one|\d+)\s+threats?\./i
        );
    if (!firstSentence) return [];

    const removeCount = parseCultureTokenCount(firstSentence[1]);
    const culture = parseCultureTokenSpec(firstSentence[2]);
    const threatCount = parseCultureTokenCount(firstSentence[3]);
    if (!removeCount || !culture || !threatCount) return [];

    return [
        {
            id: `${cardId || 'ability'}:0:remove-token-threat`,
            phases: [],
            cost: [
                {
                    removeCultureTokens: {
                        culture,
                        count: removeCount,
                    },
                },
            ],
            effects: [{ type: 'ADD_THREATS', count: threatCount }],
            source: 'SELF',
            text: stripAbilityMarkup(firstSentence[0]),
        },
    ];
}

/**
 * Événements sans balise de phase :
 * « Remove a threat to reinforce an [culture] token. » (War Preparations…)
 */
function parseStandaloneRemoveThreatReinforceAbilities(
    text: string,
    cardId?: string
): Record<string, unknown>[] {
    const match = text
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^Remove (a|an|one|\d+)\s+threats?\s+to reinforce (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\.?$/i
        );
    if (!match) return [];

    const threatCount = parseCultureTokenCount(match[1]);
    const reinforceCount = parseCultureTokenCount(match[2]);
    const culture = parseCultureTokenSpec(match[3]);
    if (!threatCount || !reinforceCount || !culture) return [];

    return [
        {
            id: `${cardId || 'ability'}:0:threat-reinforce`,
            phases: [],
            cost: [{ removeThreats: threatCount }],
            effects: [
                {
                    type: 'REINFORCE_CULTURE_TOKEN',
                    culture,
                    count: reinforceCount,
                },
            ],
            source: 'SELF',
            text: stripAbilityMarkup(match[0]),
        },
    ];
}

/**
 * Événements sans balise de phase (phase = colonne Class) :
 * « Remove a [culture] token to heal a Dwarf. » (Sorrow Shared…)
 */
function parseStandaloneRemoveTokenHealAbilities(
    text: string,
    cardTitle?: string,
    cardId?: string
): Record<string, unknown>[] {
    const match = text
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .match(
            /^Remove (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?(\s+from here|\s+here)?\s+to heal\s+([\s\S]+)$/i
        );
    if (!match) return [];

    const count = parseCultureTokenCount(match[1]);
    const culture = parseCultureTokenSpec(match[2]);
    const fromSelf = Boolean(match[3]);
    const healRaw = match[4].trim();
    if (!count || !culture) return [];

    const healPlain = healRaw
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (
        /\b(and|or|another|each|all|skirmish|wound|exert|spot)\b/i.test(
            healPlain
        )
    ) {
        return [];
    }

    let healTarget: 'BEARER' | string[][] | null = null;
    if (/^bearer\.?$/i.test(healPlain)) {
        healTarget = 'BEARER';
    } else {
        const parsed = parseNounTarget(healRaw, [['']], cardTitle);
        if (
            parsed &&
            Array.isArray(parsed) &&
            isCharacterishHealTarget(parsed)
        ) {
            healTarget = parsed;
        }
    }
    if (!healTarget) return [];

    return [
        {
            id: `${cardId || 'ability'}:0`,
            phases: [],
            cost: [
                {
                    removeCultureTokens: {
                        culture,
                        count,
                        ...(fromSelf ? { from: 'SELF' as const } : {}),
                    },
                },
            ],
            effects: [{ type: 'HEAL', count: 1, target: healTarget }],
            source: healTarget === 'BEARER' ? 'ATTACHMENT' : 'SELF',
            text: stripAbilityMarkup(
                `Remove ${match[1]} ${stripAbilityMarkup(match[2])} token${count > 1 ? 's' : ''}${fromSelf ? ' from here' : ''} to heal ${healPlain.replace(/\.+$/, '')}.`
            )
                .replace(/\s+/g, ' ')
                .trim(),
        },
    ];
}

/** Effet dont la magnitude est le nombre spoté (X). Fragments sûrs seulement. */
function parseCountFromSpotEffect(
    remainder: string
): Record<string, unknown> | null {
    const replace = parseReplaceSiteEffect(remainder);
    if (replace) return replace;

    const raw = remainder.replace(/[.\s]+$/, '').trim();
    const clause = stripAbilityMarkup(raw).replace(/[.\s]+$/, '').trim();
    if (!clause) return null;

    if (/^remove X burdens$/i.test(clause)) {
        return { type: 'REMOVE_BURDENS', countFromSpot: true };
    }
    if (
        /^remove <symbol>twilightX<\/symbol>$/i.test(raw) ||
        /^remove twilight\s*X$/i.test(clause)
    ) {
        return { type: 'REMOVE_TWILIGHT', countFromSpot: true };
    }

    const healSignet = clause.match(
        /^heal (?:a|an) companion with the (\w+) signet X times$/i
    );
    if (healSignet) {
        const name = healSignet[1].toUpperCase();
        const token = `SIGNET_${name}`;
        if (!VALID_TARGET_TYPES.has(token)) return null;
        return {
            type: 'HEAL',
            countFromSpot: true,
            target: [['COMPANION', token]],
        };
    }

    if (/^heal X companions$/i.test(clause)) {
        return {
            type: 'HEAL',
            multiFromSpot: true,
            target: [['COMPANION']],
        };
    }

    return null;
}

/**
 * Effets terminaux sûrs après « Discard … to … » (sans magnitude X).
 * Pas de make / heal : familles à part.
 */
function parseDiscardToEffect(
    remainder: string,
    cardTitle?: string
): Record<string, unknown> | null {
    const replace = parseReplaceSiteEffect(remainder);
    if (replace) return replace;

    const takeControl = parseTakeControlSiteEffect(remainder);
    if (takeControl) return takeControl;

    const forceMove = parseForceChooseMoveAgainEffect(remainder);
    if (forceMove) return forceMove;

    const liberate = parseLiberateSiteEffect(remainder);
    if (liberate) return liberate;

    const clause = stripAbilityMarkup(remainder)
        .replace(/[.\s]+$/, '')
        .trim();
    if (!clause) return null;

    const threatMatch = clause.match(
        /^remove\s+(a|one|two|\d+)\s+threats?$/i
    );
    if (threatMatch) {
        const count = parseBurdenWord(threatMatch[1]);
        if (!count) return null;
        return { type: 'REMOVE_THREATS', count };
    }

    // « place a [culture] fortification from your discard pile on top of your draw deck »
    const placeDiscardTop = clause.match(
        /^place\s+((?:a|an)\s+.+?)\s+from your discard pile on top of your draw deck$/i
    );
    if (placeDiscardTop) {
        const target = parseNounTarget(
            placeDiscardTop[1],
            [['']],
            cardTitle
        );
        if (!target || !Array.isArray(target)) return null;
        return {
            type: 'PLACE_FROM_DISCARD_ON_DECK',
            position: 'TOP',
            target,
        };
    }

    const discardMatch = clause.match(/^discard\s+((?:a|an)\s+.+)$/i);
    if (discardMatch) {
        const target = parseNounTarget(discardMatch[1], [['']], cardTitle);
        if (!target || !Array.isArray(target)) return null;
        return { type: 'DISCARD', count: 1, target };
    }

    const exertMatch = clause.match(/^exert\s+((?:a|an)\s+.+)$/i);
    if (exertMatch) {
        const target = parseNounTarget(exertMatch[1], [['']], cardTitle);
        if (!target || !Array.isArray(target)) return null;
        return { type: 'EXERT', count: 1, target };
    }

    const cancelMatch = clause.match(
        /^cancel a skirmish involving\s+(.+)$/i
    );
    if (cancelMatch) {
        const involving = parseCancelInvolving(
            cancelMatch[1],
            [['']],
            cardTitle
        );
        if (!involving) return null;
        return { type: 'CANCEL_SKIRMISH', involving };
    }

    return null;
}

/** Cible du « involving … » pour cancel skirmish. */
function parseCancelInvolving(
    raw: string,
    costTarget: 'SELF' | 'BEARER' | string[][],
    cardTitle?: string
): 'SELF' | 'BEARER' | string[][] | null {
    const plain = stripAbilityMarkup(raw).replace(/[.\s]+$/, '').trim();
    if (!plain) return null;
    if (/^(him|her|it)$/i.test(plain)) {
        return parseEffectTarget(plain, costTarget);
    }
    if (/^bearer$/i.test(plain)) return 'BEARER';
    return parseNounTarget(plain, costTarget, cardTitle);
}

/**
 * « Any Shadow player may remove ⓉN to prevent this ».
 * Uniquement remove twilight N — autre coût Ombre = inconnu (inerte).
 */
function parseShadowMayPrevent(
    leftover: string
): { removeTwilight: number } | null {
    const plain = stripAbilityMarkup(leftover).replace(/[.\s]+$/g, '').trim();
    if (!plain) return null;
    const match = plain.match(
        /^Any Shadow player may remove\s+twilight(\d+)\s+to prevent this$/i
    );
    if (!match) return null;
    return { removeTwilight: parseInt(match[1], 10) };
}

/** Leftover vide, ou prevent Ombre twilight reconnu. Sinon → ne pas émettre. */
function isOnlyShadowPreventClause(leftover: string): boolean {
    const plain = stripAbilityMarkup(leftover).replace(/[.\s]+$/g, '').trim();
    if (!plain) return true;
    return parseShadowMayPrevent(leftover) !== null;
}

/**
 * « The Free Peoples player may add N burdens | twilightN to prevent this ».
 * Autre coût FP = inconnu (inerte).
 */
function parseFpMayPrevent(
    leftover: string
): { addBurdens: number } | { addTwilight: number } | null {
    const plain = stripAbilityMarkup(leftover).replace(/[.\s]+$/g, '').trim();
    if (!plain) return null;
    const burdens = plain.match(
        /^The Free Peoples player may add\s+(\d+)\s+burdens?\s+to prevent this$/i
    );
    if (burdens) {
        const n = parseInt(burdens[1], 10);
        if (!Number.isFinite(n) || n <= 0) return null;
        return { addBurdens: n };
    }
    const twilight = plain.match(
        /^The Free Peoples player may add\s+twilight(\d+)\s+to prevent this$/i
    );
    if (twilight) {
        const n = parseInt(twilight[1], 10);
        if (!Number.isFinite(n) || n <= 0) return null;
        return { addTwilight: n };
    }
    return null;
}

/** Leftover vide, ou prevent FP (fardeaux / crépuscule) reconnu. */
function isOnlyFpPreventClause(leftover: string): boolean {
    const plain = stripAbilityMarkup(leftover).replace(/[.\s]+$/g, '').trim();
    if (!plain) return true;
    return parseFpMayPrevent(leftover) !== null;
}

/**
 * « a mounted [classe] » → spot + bearing monture (Line of Defense, Trample…).
 */
function parseMountedSpotSubject(
    raw: string
): { count: number; target: string[][]; bearing: string[][] } | null {
    const cleaned = raw.replace(/\s+/g, ' ').trim();
    const match = cleaned.match(/^(?:a|an)\s+mounted\s+(.+)$/i);
    if (!match) return null;
    const classRaw = match[1].trim();
    const plain = stripAbilityMarkup(classRaw).replace(/\s+/g, ' ').trim();
    if (
        /\b(and|or|each|other|whose|bearing|except|from|to|may)\b/i.test(plain)
    ) {
        return null;
    }
    const filters = parseClassFilters(classRaw);
    if (filters.length === 0) return null;
    return {
        count: 1,
        target: [filters],
        bearing: [['MOUNT']],
    };
}

/**
 * Famille : `[Phase]: Exert [self/bearer/X] to make [him/bearer] KEYWORD|STAT [until …]?`
 */
export function parseAbilities(
    text?: string,
    cardTitle?: string,
    cardId?: string
) {
    if (!text) return undefined;

    const phaseAlt = ABILITY_PHASES.join('|');
    const phaseRe = new RegExp(
        `<keyword>((?:${phaseAlt})(?:\\s+or\\s+(?:${phaseAlt}))*)[:.]?\\s*<\\/keyword>`,
        'gi'
    );
    const markers: {
        phase: string;
        phases: string[];
        markerStart: number;
        bodyStart: number;
    }[] = [];
    let markerMatch: RegExpExecArray | null;
    while ((markerMatch = phaseRe.exec(text)) !== null) {
        const phaseParts = markerMatch[1]
            .split(/\s+or\s+/i)
            .map((part) => part.replace(/[:.]/g, '').trim().toUpperCase())
            .filter(Boolean);
        if (phaseParts.length === 0) continue;
        markers.push({
            phase: phaseParts[phaseParts.length - 1],
            phases: phaseParts,
            markerStart: markerMatch.index,
            bodyStart: markerMatch.index + markerMatch[0].length,
        });
    }

    const abilities: Record<string, unknown>[] = [];

    markers.forEach((marker, index) => {
        const bodyEnd =
            index + 1 < markers.length
                ? markers[index + 1].markerStart
                : text.length;
        let body = text.slice(marker.bodyStart, bodyEnd).trim();
        let bodyPlain = stripAbilityMarkup(body);
        if (/^or$/i.test(bodyPlain)) return;

        const phases = phasesJoinedByOr(markers, index, text);
        const abilitiesBeforeMarker = abilities.length;
        // « If this minion is not assigned…, (you may) … » — le « you may »
        // d’une action de phase n’est pas une réponse : on parse le reste.
        const unassignedPrefix = body.match(
            /^If\s+(?:this minion|this companion|bearer)\s+is not assigned to a skirmish,\s*(?:you may\s+)?/i
        );
        const requiresUnassigned = Boolean(unassignedPrefix);
        if (unassignedPrefix) {
            body = body.slice(unassignedPrefix[0].length).trim();
            bodyPlain = stripAbilityMarkup(body);
        }
        try {

        if (marker.phase === 'RESPONSE') {
            const wearMatch = bodyPlain.match(
                /^If\s+(bearer|the Ring-bearer)\s+is about to take a wound( in a skirmish)?,\s*(?:he or she|he|she)\s+wears The One Ring until the regroup phase\.?\s*([\s\S]*)$/i
            );
            const whileWearing = wearMatch
                ? parseWhileWearingEffects(wearMatch[3] || '')
                : null;
            if (wearMatch && whileWearing) {
                const inSkirmish = Boolean(wearMatch[2]);
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases: ['RESPONSE'],
                    // CR : réponse spéciale optionnelle, sans coût → toaster
                    // (pas de bulle + toaster générique).
                    optional: true,
                    trigger: {
                        type: 'ABOUT_TO_WOUND',
                        target: 'BEARER',
                        ...(inSkirmish ? { inSkirmish: true } : {}),
                    },
                    cost: [],
                    effects: [
                        {
                            type: 'WEAR_RING',
                            expiresAtPhase: 'REGROUP',
                            replaceWoundWithBurdens: whileWearing.count,
                            ...(whileWearing.onlyInSkirmish
                                ? { onlyInSkirmish: true }
                                : {}),
                            ...(whileWearing.strengthBonus
                                ? { strengthBonus: whileWearing.strengthBonus }
                                : {}),
                        },
                    ],
                    source: 'ATTACHMENT',
                    text: `RESPONSE: If ${wearMatch[1]} is about to take a wound${inSkirmish ? ' in a skirmish' : ''}, he wears The One Ring until the regroup phase.`,
                });
                return;
            }

            // Sam : « If Frodo dies, make Sam the Ring-bearer (resistance 5). »
            const diesBecomeRb = bodyPlain.match(
                /^If\s+([A-ZÀ-ŸÉ][\p{L}'’\-]*)\s+dies,\s*make\s+([A-ZÀ-ŸÉ][\p{L}'’\-]*)\s+the\s+Ring-bearer\s*\(\s*resistance\s+(\d+)\s*\)\.?$/iu
            );
            if (diesBecomeRb) {
                const deadName = diesBecomeRb[1].trim();
                const newBearerName = diesBecomeRb[2].trim();
                const resistance = parseInt(diesBecomeRb[3], 10);
                const title = (cardTitle || '').trim();
                if (
                    title &&
                    newBearerName.toLowerCase() === title.toLowerCase() &&
                    Number.isFinite(resistance) &&
                    resistance > 0
                ) {
                    // Pas de « you may » : relève obligatoire (Sam…).
                    abilities.push({
                        id: `${cardId || 'ability'}:${abilities.length}`,
                        phases: ['RESPONSE'],
                        optional: false,
                        trigger: {
                            type: 'CHARACTER_DIES',
                            target: [[deadName]],
                        },
                        cost: [],
                        effects: [
                            {
                                type: 'MAKE_RING_BEARER',
                                resistance,
                            },
                        ],
                        source: 'SELF',
                        text: `RESPONSE: If ${deadName} dies, make ${newBearerName} the Ring-bearer (resistance ${resistance}).`,
                    });
                    return;
                }
            }
        }

        const preventMatch = body.match(
            /^If\s+([\s\S]+?)\s+is about to take a wound( in a skirmish| during a skirmish)?,\s*([\s\S]+?)\s+to prevent (?:that wound|that|it)/i
        );
        if (preventMatch) {
            const remainder = stripAbilityMarkup(
                body.slice(preventMatch[0].length)
            ).replace(/^[.\s]+/, '');
            if (remainder) return;

            const triggerParsed = parseWoundTriggerTarget(
                preventMatch[1].trim()
            );
            if (!triggerParsed) return;

            const inSkirmish = Boolean(preventMatch[2]);
            const optionTexts = preventMatch[3]
                .split(/\s+or\s+/i)
                .map((option) => option.trim())
                .filter(Boolean);
            const costOptions = optionTexts.map((option) =>
                parsePreventCostOption(option, cardTitle, text)
            );
            if (costOptions.length === 0 || costOptions.some((cost) => !cost)) {
                return;
            }

            optionTexts.forEach((optionText, index) => {
                const cost = costOptions[index] as Record<string, unknown>;
                const clause =
                    `${marker.phase}: If ${preventMatch[1].trim()} is about to take a wound${inSkirmish ? ' in a skirmish' : ''}, ${optionText} to prevent that wound`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .replace(/\s+\./g, '.')
                        .trim();

                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    trigger: {
                        type: 'ABOUT_TO_WOUND',
                        target: triggerParsed.target,
                        ...(inSkirmish ? { inSkirmish: true } : {}),
                        ...(triggerParsed.minResistance != null
                            ? { minResistance: triggerParsed.minResistance }
                            : {}),
                        ...(triggerParsed.excludeSource
                            ? { excludeSource: true }
                            : {}),
                    },
                    cost: [cost],
                    effects: [{ type: 'PREVENT_WOUND' }],
                    source: preventAbilitySource(cost),
                    text: clause,
                });
            });
            return;
        }

        // Scouring : about to be discarded by a Shadow card → add token here.
        const preventDiscardMatch = body.match(
            /^If\s+((?:a|an)\s+[\s\S]+?)\s+is about to be discarded from play by a Shadow card,\s*([\s\S]+?)\s+to prevent that\.?/i
        );
        if (preventDiscardMatch) {
            const remainder = stripAbilityMarkup(
                body.slice(preventDiscardMatch[0].length)
            ).replace(/^[.\s]+/, '');
            if (!remainder) {
                const discTarget = parseAboutToDiscardTarget(
                    preventDiscardMatch[1].trim()
                );
                const cost = parsePreventCostOption(
                    preventDiscardMatch[2].trim(),
                    cardTitle,
                    text
                );
                if (discTarget && cost) {
                    const clause =
                        `${marker.phase}: If ${preventDiscardMatch[1].trim()} is about to be discarded from play by a Shadow card, ${preventDiscardMatch[2].trim()} to prevent that`
                            .replace(/<[^>]+>/g, '')
                            .replace(/\s+/g, ' ')
                            .replace(/\s+\./g, '.')
                            .trim();
                    abilities.push({
                        id: `${cardId || 'ability'}:${abilities.length}`,
                        phases,
                        trigger: {
                            type: 'ABOUT_TO_DISCARD',
                            target: discTarget,
                            byShadowCard: true,
                        },
                        cost: [cost],
                        effects: [{ type: 'PREVENT_DISCARD' }],
                        source: 'SELF',
                        text: clause,
                    });
                    return;
                }
            }
        }

        // Tolman : burden about to be added by a Shadow card.
        const preventBurdenMatch = body.match(
            /^If a burden is about to be added by a Shadow card,\s*([\s\S]+?)\s+to prevent that\.?/i
        );
        if (preventBurdenMatch) {
            const remainder = stripAbilityMarkup(
                body.slice(preventBurdenMatch[0].length)
            ).replace(/^[.\s]+/, '');
            if (!remainder) {
                const cost = parsePreventCostOption(
                    preventBurdenMatch[1].trim(),
                    cardTitle,
                    text
                );
                if (cost) {
                    const clause =
                        `${marker.phase}: If a burden is about to be added by a Shadow card, ${preventBurdenMatch[1].trim()} to prevent that`
                            .replace(/<[^>]+>/g, '')
                            .replace(/\s+/g, ' ')
                            .replace(/\s+\./g, '.')
                            .trim();
                    abilities.push({
                        id: `${cardId || 'ability'}:${abilities.length}`,
                        phases,
                        trigger: {
                            type: 'ABOUT_TO_ADD_BURDEN',
                            byShadowCard: true,
                        },
                        cost: [cost],
                        effects: [{ type: 'PREVENT_BURDEN' }],
                        source: preventAbilitySource(cost),
                        text: clause,
                    });
                    return;
                }
            }
        }

        if (marker.phase === 'RESPONSE') {
            const winsMatch = body.match(
                /^If\s+([\s\S]+?)\s+wins a skirmish,/i
            );
            if (winsMatch) {
                const parsed = parseWinsSkirmishResponse(
                    body,
                    cardTitle,
                    cardId,
                    abilities.length,
                    text
                );
                if (parsed) abilities.push(parsed);
                return;
            }
        }

        // Phase : Add N burden(s) to wear The One Ring until the regroup phase.
        const wearCostMatch = bodyPlain.match(
            /^Add\s+(a|one|two|\d+)\s+burdens?\s+to wear The One Ring until the regroup phase\.?/i
        );
        if (wearCostMatch) {
            const burdenCost = parseBurdenWord(wearCostMatch[1]);
            const whileWearing = findWhileWearingOnCard(text);
            if (burdenCost && whileWearing) {
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [{ addBurdens: burdenCost }],
                    effects: [
                        {
                            type: 'WEAR_RING',
                            expiresAtPhase: 'REGROUP',
                            replaceWoundWithBurdens: whileWearing.count,
                            ...(whileWearing.onlyInSkirmish
                                ? { onlyInSkirmish: true }
                                : {}),
                            ...(whileWearing.strengthBonus
                                ? { strengthBonus: whileWearing.strengthBonus }
                                : {}),
                        },
                    ],
                    source: 'ATTACHMENT',
                    text: `${marker.phase}: Add ${wearCostMatch[1]} burden${burdenCost > 1 ? 's' : ''} to wear The One Ring until the regroup phase.`,
                });
                return;
            }
        }

        // Pippin : If Name is not assigned…, spot an unbound companion who has
        // less resistance than Name to have Name replace him or her in a skirmish.
        const replaceInSkirmishMatch = bodyPlain.match(
            /^If\s+([\s\S]+?)\s+is not assigned to a skirmish,\s*spot\s+(?:a|an)\s+([\s\S]+?)\s+who has less resistance than \1\s+to have \1 replace him or her in a skirmish\.?$/i
        );
        if (replaceInSkirmishMatch) {
            const who = replaceInSkirmishMatch[1].trim();
            const title = (cardTitle || '').trim();
            const whoIsSelf =
                /^(this|he|she|it)$/i.test(who) ||
                (title && who.toLowerCase() === title.toLowerCase());
            const filters = parseClassFilters(replaceInSkirmishMatch[2]);
            if (whoIsSelf && filters.length > 0) {
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    requiresUnassigned: true,
                    cost: [],
                    effects: [
                        {
                            type: 'REPLACE_IN_SKIRMISH',
                            target: [filters],
                            lessResistanceThanSource: true,
                        },
                    ],
                    source: 'SELF',
                    text: stripAbilityMarkup(
                        `${marker.phase}: ${replaceInSkirmishMatch[0]}`
                    ),
                });
                return;
            }
        }

        // Phase : If X is not assigned…, exert him|X N to add his strength to another companion.
        const addOwnStrengthMatch = bodyPlain.match(
            /^If\s+([\s\S]+?)\s+is not assigned to a skirmish,\s*exert\s+([\s\S]+?)\s+to add (?:his|her|its) strength to another companion\.?$/i
        );
        if (addOwnStrengthMatch) {
            const subject = parseExertSubject(
                addOwnStrengthMatch[2],
                cardTitle,
                text
            );
            const who = addOwnStrengthMatch[1].trim();
            const title = (cardTitle || '').trim();
            const whoIsSelf =
                /^(this|he|she|it)$/i.test(who) ||
                (title && who.toLowerCase() === title.toLowerCase());
            if (
                subject &&
                whoIsSelf &&
                (subject.target === 'SELF' ||
                    (title &&
                        Array.isArray(subject.target) &&
                        subject.target[0]?.[0]?.toLowerCase() ===
                            title.toLowerCase()))
            ) {
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    requiresUnassigned: true,
                    cost: [
                        {
                            exert: [
                                {
                                    count: subject.count,
                                    target: 'SELF',
                                },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: 0,
                            valueFromSourceStat: 'STRENGTH',
                            target: [['COMPANION']],
                            excludeSource: true,
                            expiresAtPhase: parseUntilExpiry(
                                bodyPlain,
                                marker.phase
                            ),
                        },
                    ],
                    source: 'SELF',
                    text: `${marker.phase}: If ${who} is not assigned to a skirmish, exert ${addOwnStrengthMatch[2].trim()} to add his strength to another companion.`,
                });
                return;
            }
        }

        // Spot a Nazgûl and reveal a Nazgûl from hand to place beneath deck
        // and draw. (Moving This Way…)
        const spotRevealUnderDeckDraw = bodyPlain.match(
            /^Spot\s+([\s\S]+?)\s+and reveal (?:a |an )?([\s\S]+?)\s+from hand to place the revealed card beneath your draw deck and draw (?:a|an|one|1)\s+cards?\.?$/i
        );
        if (
            spotRevealUnderDeckDraw &&
            !/\b(and|or)\b/i.test(spotRevealUnderDeckDraw[1])
        ) {
            const spotSubject = parseExertSubject(
                spotRevealUnderDeckDraw[1].trim(),
                cardTitle,
                text
            );
            const revealFilters = parseClassFilters(
                spotRevealUnderDeckDraw[2].trim()
            );
            if (
                spotSubject &&
                spotSubject.target !== 'SELF' &&
                spotSubject.target !== 'BEARER' &&
                revealFilters.length > 0
            ) {
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            spot: [
                                {
                                    count: spotSubject.count,
                                    target: spotSubject.target,
                                },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'PUT_FROM_HAND_UNDER_DECK',
                            target: [revealFilters],
                        },
                        { type: 'DRAW', count: 1 },
                    ],
                    source: 'SELF',
                    text: `${marker.phase}: Spot ${spotRevealUnderDeckDraw[1].trim()} and reveal ${spotRevealUnderDeckDraw[2].trim()} from hand to place the revealed card beneath your draw deck and draw a card.`
                        .replace(/\s+/g, ' ')
                        .trim(),
                });
                return;
            }
        }

        // Spot Name to reveal your hand. Place all Shadow cards revealed
        // beneath your draw deck. Discard this condition. (Slippery as Fishes…)
        const revealShadowUnderDeck = bodyPlain.match(
            /^Spot\s+([A-ZÀ-ŸÉ][\p{L}'’\-]*)\s+to reveal your hand\.\s*Place all Shadow cards revealed beneath your draw deck\.\s*Discard this condition\.?$/iu
        );
        if (revealShadowUnderDeck) {
            const name = revealShadowUnderDeck[1].trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: 1,
                                target: [[name]],
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'REVEAL_HAND',
                        whose: 'SELF',
                        aftermath: {
                            putHandUnderDeck: 'SHADOW',
                            discardSource: true,
                        },
                    },
                ],
                source: 'SELF',
                text: `${marker.phase}: Spot ${name} to reveal your hand. Place all Shadow cards revealed beneath your draw deck. Discard this condition.`
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        // Remove twilightN and spot X burdens to make the Free Peoples player
        // reveal X cards at random from hand. You may discard 1 revealed card.
        // (Alive and Unspoiled…)
        const revealFpRandomBurdens = bodyPlain.match(
            /^Remove\s+(?:<symbol>)?twilight(\d+)(?:<\/symbol>)?\s+and spot X burdens to make the Free Peoples player reveal X cards at random from hand\.\s*You may discard 1 revealed card\.?$/i
        );
        if (revealFpRandomBurdens) {
            const twilight = parseInt(revealFpRandomBurdens[1] || '', 10);
            if (!Number.isFinite(twilight) || twilight <= 0) return;
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [{ removeTwilight: twilight }],
                effects: [
                    {
                        type: 'REVEAL_HAND',
                        whose: 'OPPONENT',
                        countEqualToBurdens: true,
                        random: true,
                        aftermath: { mayDiscardOne: true },
                    },
                ],
                source: 'SELF',
                text: `${marker.phase}: Remove twilight${twilight} and spot X burdens to make the Free Peoples player reveal X cards at random from hand. You may discard 1 revealed card.`
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        // Remove N burdens or N threats to take control of a site.
        // (Wandering Hillman…) — deux bulles distinctes, comme exert-or-threat.
        const removeBurdensOrThreatsControl = bodyPlain.match(
            /^Remove\s+(a|an|one|two|three|\d+)\s+burdens?\s+or\s+(a|an|one|two|three|\d+)\s+threats?\s+to (?:take )?control(?: of)? a site\.?$/i
        );
        if (removeBurdensOrThreatsControl) {
            const burdenCount = parseBurdenWord(
                removeBurdensOrThreatsControl[1]
            );
            const threatCount = parseBurdenWord(
                removeBurdensOrThreatsControl[2]
            );
            if (burdenCount && threatCount) {
                const effects = [{ type: 'TAKE_CONTROL_SITE' }];
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [{ removeBurdens: burdenCount }],
                    effects,
                    source: 'SELF',
                    text: `${marker.phase}: Remove ${burdenCount === 1 ? 'a' : burdenCount} burden${burdenCount > 1 ? 's' : ''} to take control of a site.`
                        .replace(/\s+/g, ' ')
                        .trim(),
                });
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [{ removeThreats: threatCount }],
                    effects,
                    source: 'SELF',
                    text: `${marker.phase}: Remove ${threatCount === 1 ? 'a' : threatCount} threat${threatCount > 1 ? 's' : ''} to take control of a site.`
                        .replace(/\s+/g, ' ')
                        .trim(),
                });
                return;
            }
        }

        // Exert X twice or remove a threat to make him strength +N
        // (avant makeMatch : sinon « Exert … or remove … to make » est mangé)
        const exertOrThreatMake = bodyPlain.match(
            /^Exert\s+([\s\S]+?)\s+or remove\s+(a|one|two|\d+)\s+threats?\s+to make\s+([\s\S]+)/i
        );
        if (exertOrThreatMake) {
            const subject = parseExertSubject(
                exertOrThreatMake[1],
                cardTitle,
                text
            );
            const threatCount = parseBurdenWord(exertOrThreatMake[2]);
            if (subject && threatCount) {
                const expiresAtPhase = parseUntilExpiry(
                    exertOrThreatMake[3],
                    marker.phase
                );
                const effectTarget = parseEffectTarget(
                    exertOrThreatMake[3],
                    subject.target
                );
                const effects = parseMakeEffects(
                    exertOrThreatMake[3],
                    effectTarget,
                    expiresAtPhase
                );
                if (effects && effects.length > 0) {
                    // Deux capacités distinctes (comme discard-or-remove) :
                    // le joueur choisit explicitement affaiblir OU menaces.
                    abilities.push({
                        id: `${cardId || 'ability'}:${abilities.length}`,
                        phases,
                        cost: [
                            {
                                exert: [
                                    {
                                        count: subject.count,
                                        target: subject.target,
                                        ...(subject.mode
                                            ? { mode: subject.mode }
                                            : {}),
                                    },
                                ],
                            },
                        ],
                        effects,
                        source:
                            subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                        text: `${marker.phase}: Exert ${exertOrThreatMake[1].trim()} to make ${exertOrThreatMake[3]}`
                            .replace(/<[^>]+>/g, '')
                            .replace(/\s+/g, ' ')
                            .replace(/\s+\./g, '.')
                            .trim(),
                    });
                    abilities.push({
                        id: `${cardId || 'ability'}:${abilities.length}`,
                        phases,
                        cost: [{ removeThreats: threatCount }],
                        effects,
                        source:
                            subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                        text: `${marker.phase}: Remove ${threatCount === 1 ? 'a' : threatCount} threat${threatCount > 1 ? 's' : ''} to make ${exertOrThreatMake[3]}`
                            .replace(/<[^>]+>/g, '')
                            .replace(/\s+/g, ' ')
                            .replace(/\s+\./g, '.')
                            .trim(),
                    });
                    return;
                }
            }
        }

        // Slippery Sneak : Add threats = vitality of skirmishing minions to discard self.
        const addThreatsEqualVitalityDiscard = bodyPlain.match(
            /^Add a number of threats equal to the total vitality of the minions\s+([\s\S]+?)\s+is skirmishing to discard\s+\1\.?$/i
        );
        if (addThreatsEqualVitalityDiscard) {
            const who = addThreatsEqualVitalityDiscard[1].trim();
            if (
                cardTitle &&
                who.toLowerCase() !== cardTitle.toLowerCase() &&
                !/^this$/i.test(who)
            ) {
                return;
            }
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        addThreatsEqualTo: 'SKIRMISHING_MINIONS_VITALITY',
                    },
                ],
                effects: [{ type: 'DISCARD', count: 1, target: 'SELF' }],
                source: 'SELF',
                text: `${marker.phase}: ${stripAbilityMarkup(bodyPlain)}`,
            });
            return;
        }

        // Slippery Sneak Regroup : Discard X to take a [culture] minion from discard into hand.
        const discardTakeMinionHand = body.match(
            /^Discard\s+([\s\S]+?)\s+to take\s+(?:a|an)\s+(<symbol>[^<]+<\/symbol>)\s+minion from your discard pile into hand\.?/i
        );
        if (discardTakeMinionHand) {
            const who = stripAbilityMarkup(discardTakeMinionHand[1]).trim();
            if (
                cardTitle &&
                who.toLowerCase() !== cardTitle.toLowerCase() &&
                !/^(this|him|her|it)$/i.test(who)
            ) {
                return;
            }
            const culture = parseCultureTokenSpec(discardTakeMinionHand[2]);
            if (!culture || culture === 'FREE_PEOPLES' || culture === 'ANY') {
                return;
            }
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [
                            { count: 1, target: 'SELF' },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'TAKE_FROM_DISCARD',
                        target: [[culture, 'MINION']],
                    },
                ],
                source: 'SELF',
                text: `${marker.phase}: ${stripAbilityMarkup(body)}`,
            });
            return;
        }

        // « Add a threat to make Gandalf strength +1. » (Shadowfax…)
        const addThreatMake = bodyPlain.match(
            /^Add\s+(a|an|one|\d+)\s+threats?\s+to make\s+([\s\S]+)/i
        );
        if (addThreatMake) {
            const threatCount = parseBurdenWord(addThreatMake[1]);
            if (!threatCount) return;
            let effectText = addThreatMake[2];
            if (/\bfor each\b/i.test(effectText.replace(/<[^>]+>/g, ' '))) {
                return;
            }
            const effectPlainCheck = effectText
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ');
            if (
                /\band\b/i.test(
                    effectPlainCheck.replace(/\(\s*limit\s*\+\d+\s*\)/i, '')
                )
            ) {
                return;
            }

            const { text: withoutLimit, limit } = stripMakeStatLimit(effectText);
            // « make Gandalf / bearer / him strength +N » → reste pour BEARER
            const remainder =
                withoutLimit
                    .replace(/<[^>]+>/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim()
                    .match(
                        /^(?:bearer|him|her|it|[A-ZÀ-Ÿ][a-zà-ÿ][\w'’-]*)\s+(.+)$/i
                    )?.[1] || withoutLimit;
            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const effects = parseMakeEffectsFromRemainder(
                remainder,
                'BEARER',
                expiresAtPhase
            );
            if (!effects || effects.length !== 1) return;
            const only = effects[0];
            if (!only || only.type !== 'ADD_TEMP_STAT') return;
            if (limit !== undefined) {
                (only as AddTempStatEffect).limit = limit;
            }

            const clause =
                `${marker.phase}: Add ${threatCount === 1 ? 'a' : threatCount} threat${threatCount > 1 ? 's' : ''} to make ${addThreatMake[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [{ addThreats: threatCount }],
                effects,
                source: 'ATTACHMENT',
                text: clause,
            });
            return;
        }

        // « Remove a threat to make this minion strength +3. » (Morgul Destroyer…)
        const removeThreatMake = bodyPlain.match(
            /^Remove\s+(a|an|one|\d+)\s+threats?\s+to make\s+([\s\S]+)/i
        );
        if (removeThreatMake) {
            const threatCount = parseBurdenWord(removeThreatMake[1]);
            if (!threatCount) return;
            let effectText = removeThreatMake[2];
            if (/\bfor each\b/i.test(effectText.replace(/<[^>]+>/g, ' '))) {
                return;
            }
            const effectPlainCheck = effectText
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ');
            if (
                /\band\b/i.test(
                    effectPlainCheck.replace(/\(\s*limit\s*\+\d+\s*\)/i, '')
                )
            ) {
                return;
            }

            const { text: withoutLimit, limit } = stripMakeStatLimit(effectText);
            effectText = rewriteNamedSelfMakeText(withoutLimit, cardTitle);
            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const parsedMake = parseMakeTargetAndEffects(
                effectText,
                'SELF',
                expiresAtPhase
            );
            if (!parsedMake || parsedMake.effects.length === 0) return;
            if (parsedMake.effects.length !== 1) return;
            const only = parsedMake.effects[0];
            if (!only || only.type !== 'ADD_TEMP_STAT') return;
            if (limit !== undefined) {
                (only as AddTempStatEffect).limit = limit;
            }

            const clause =
                `${marker.phase}: Remove ${threatCount === 1 ? 'a' : threatCount} threat${threatCount > 1 ? 's' : ''} to make ${removeThreatMake[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [{ removeThreats: threatCount }],
                effects: parsedMake.effects,
                source: 'SELF',
                text: clause,
            });
            return;
        }

        // « Remove twilightN to place a [culture] token here. »
        const placeTokenTwilight = body.match(
            /^Remove\s+<symbol>twilight(\d+)<\/symbol>\s+to place (a|an|one|\d+)\s+(<symbol>[^<]+<\/symbol>)\s+tokens? here\s*\.?$/i
        );
        if (placeTokenTwilight) {
            const twilight = parseInt(placeTokenTwilight[1], 10);
            const count = parseCultureTokenCount(placeTokenTwilight[2]);
            const culture = parseCultureTokenSpec(placeTokenTwilight[3]);
            if (
                Number.isFinite(twilight) &&
                twilight > 0 &&
                count &&
                culture &&
                culture !== 'FREE_PEOPLES' &&
                culture !== 'ANY'
            ) {
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [{ removeTwilight: twilight }],
                    effects: [
                        {
                            type: 'PLACE_CULTURE_TOKEN',
                            culture,
                            count,
                            target: 'SELF',
                        },
                    ],
                    source: 'SELF',
                    text: stripAbilityMarkup(
                        `${marker.phase}: ${placeTokenTwilight[0]}`
                    ),
                });
                return;
            }
        }

        // « Remove N [culture] tokens [from here]? to heal bearer|classe. »
        const removeTokensHeal = body.match(
            /^Remove (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?(\s+from here|\s+here)?\s+to heal\s+([\s\S]+)$/i
        );
        if (removeTokensHeal) {
            const count = parseCultureTokenCount(removeTokensHeal[1]);
            const culture = parseCultureTokenSpec(removeTokensHeal[2]);
            const fromSelf = Boolean(removeTokensHeal[3]);
            const healRaw = removeTokensHeal[4].trim();
            if (!count || !culture) return;
            const healPlain = healRaw
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            // Asfaloth « (or heal … another …) », multi-cibles, etc.
            if (
                /\b(and|or|another|each|all|skirmish|wound|exert|spot)\b/i.test(
                    healPlain
                )
            ) {
                return;
            }

            let healTarget: 'BEARER' | string[][] | null = null;
            if (/^bearer\.?$/i.test(healPlain)) {
                healTarget = 'BEARER';
            } else {
                const parsed = parseNounTarget(healRaw, [['']], cardTitle);
                if (
                    parsed &&
                    Array.isArray(parsed) &&
                    isCharacterishHealTarget(parsed)
                ) {
                    healTarget = parsed;
                }
            }
            if (!healTarget) return;

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        removeCultureTokens: {
                            culture,
                            count,
                            ...(fromSelf ? { from: 'SELF' as const } : {}),
                        },
                    },
                ],
                effects: [{ type: 'HEAL', count: 1, target: healTarget }],
                source: healTarget === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: stripAbilityMarkup(
                    `${marker.phase}: Remove ${removeTokensHeal[1]} ${stripAbilityMarkup(removeTokensHeal[2])} token${count > 1 ? 's' : ''}${fromSelf ? ' from here' : ''} to heal ${healPlain.replace(/\.+$/, '')}.`
                )
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        // « Discard this … to make a [classe] strength +N for each culture you can spot. »
        // (Unabated in Malice…)
        const discardSelfMakePerCulture = body.match(
            /^Discard this(?:\s+(?:condition|possession|card))?(?:\s+from play)?\s+to make\s+(?:a|an)\s+([\s\S]+?)\s+strength\s*\+(\d+)\s+for each culture you can spot\.?/i
        );
        if (discardSelfMakePerCulture) {
            const filters = parseClassFilters(discardSelfMakePerCulture[1]);
            if (filters.length === 0) return;
            const value = parseInt(discardSelfMakePerCulture[2], 10);
            if (!Number.isFinite(value) || value <= 0) return;
            const expiresAtPhase = parseUntilExpiry(body, marker.phase);
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    },
                ],
                effects: [
                    {
                        type: 'ADD_TEMP_STAT',
                        stat: 'STRENGTH',
                        value,
                        target: [filters],
                        expiresAtPhase,
                        perDistinctCulture: true,
                    },
                ],
                source: 'SELF',
                text: `${marker.phase}: ${stripAbilityMarkup(body)}`,
            });
            return;
        }

        // « Discard this to heal a companion and, if that companion is a
        // [culture] companion, you may discard a condition he or she bears. »
        // (Kingsfoil…)
        const discardSelfHealThenCondition = bodyPlain.match(
            /^Discard this(?:\s+(?:condition|possession|card))?(?:\s+from play)?\s+to heal (?:a|an) companion and, if that companion is an? ([\s\S]+?) companion, you may discard a condition (?:he or she|he|she) bears\.?$/i
        );
        if (discardSelfHealThenCondition) {
            const filters = parseClassFilters(discardSelfHealThenCondition[1]);
            if (filters.length === 0) return;
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    },
                ],
                effects: [
                    {
                        type: 'HEAL',
                        count: 1,
                        target: [['COMPANION']],
                    },
                    {
                        type: 'DISCARD',
                        count: 1,
                        target: [['CONDITION']],
                        optional: true,
                        borneBy: 'LAST_TARGET',
                        onlyIfLastTarget: [[...filters, 'COMPANION']],
                    },
                ],
                source: 'SELF',
                text: `${marker.phase}: ${stripAbilityMarkup(body)}`,
            });
            return;
        }

        // « Discard this possession to remove a burden. » (Salt from the Shire…)
        const discardSelfRemoveBurden = body.match(
            /^Discard this(?:\s+(?:condition|possession|card))?(?:\s+from play)?\s+to remove\s+(a|an|one|\d+)\s+burdens?\.?/i
        );
        if (discardSelfRemoveBurden) {
            const count = parseBurdenWord(discardSelfRemoveBurden[1]) || 1;
            if (count <= 0) return;
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    },
                ],
                effects: [{ type: 'REMOVE_BURDENS', count }],
                source: 'SELF',
                text: `${marker.phase}: Discard this to remove ${count === 1 ? 'a burden' : `${count} burdens`}.`,
            });
            return;
        }

        // « Discard this condition/minion to make an Uruk-hai / men minion strength +N. »
        // (Saruman's Ambition / Column of Easterlings…)
        const discardSelfMake = body.match(
            /^Discard this(?:\s+(?:condition|possession|card|minion|companion|ally|follower|artifact))?(?:\s+from play)?\s+to make\s+([\s\S]+)/i
        );
        if (discardSelfMake) {
            let effectText = discardSelfMake[1].trim();
            const effectPlain = effectText
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            if (
                /\b(reveal|stack|play|discard|cancel|archery|reconcile|spot|exert|wound|prevent|draw|for each|skirmishing|bearing|from your|or remove)\b/i.test(
                    effectPlain
                )
            ) {
                return;
            }
            if (/\bfor each\b/i.test(effectPlain)) return;

            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const parsedMake = parseMakeTargetAndEffects(
                effectText,
                'SELF',
                expiresAtPhase
            );
            if (
                !parsedMake ||
                parsedMake.effects.length === 0 ||
                !parsedMake.effects.every(
                    (e) =>
                        e.type === 'ADD_TEMP_STAT' ||
                        e.type === 'ADD_TEMP_KEYWORD'
                )
            ) {
                return;
            }

            const effectClause = stripAbilityMarkup(effectText)
                .replace(/\s+/g, ' ')
                .replace(/\s+\./g, '.')
                .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    },
                ],
                effects: parsedMake.effects,
                source: 'SELF',
                text: `${marker.phase}: Discard this to make ${effectClause}`,
            });
            return;
        }

        // « Remove N [culture]? tokens from here or discard this … to make/heal … »
        // Ordre inverse de discard-or-remove (Noble Leaders…).
        const removeOrDiscardToken = body.match(
            /^Remove\s+(a|an|one|\d+)\s+(?:((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+)?tokens?(?:\s+from here|\s+here)?\s+or discard this(?:\s+(?:condition|possession|card))?(?:\s+from play)?\s+to\s+([\s\S]+)/i
        );
        if (removeOrDiscardToken) {
            const count = parseCultureTokenCount(removeOrDiscardToken[1]);
            const cultureRaw = removeOrDiscardToken[2];
            const culture = cultureRaw
                ? parseCultureTokenSpec(cultureRaw)
                : 'ANY';
            let effectText = removeOrDiscardToken[3].trim();
            if (!count || !culture) return;
            const effectPlain = effectText
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            if (
                /\b(reveal|stack|play|discard|cancel|archery|reconcile|spot|exert|wound|prevent|draw|for each|skirmishing|from your|from his|from her)\b/i.test(
                    effectPlain
                )
            ) {
                return;
            }

            let effects: Record<string, unknown>[] | null = null;
            const healWho = effectText.match(/^heal\s+([\s\S]+)/i);
            if (healWho) {
                const healTarget = parseNounTarget(
                    healWho[1],
                    [['']],
                    cardTitle
                );
                if (
                    healTarget &&
                    Array.isArray(healTarget) &&
                    isCharacterishHealTarget(healTarget)
                ) {
                    effects = [
                        { type: 'HEAL', count: 1, target: healTarget },
                    ];
                }
            } else {
                const makeRaw = effectText.match(/^make\s+([\s\S]+)/i);
                if (makeRaw) {
                    if (/\bfor each\b/i.test(effectPlain)) return;
                    const expiresAtPhase = parseUntilExpiry(
                        makeRaw[1],
                        marker.phase
                    );
                    const parsedMake = parseMakeTargetAndEffects(
                        makeRaw[1],
                        'SELF',
                        expiresAtPhase
                    );
                    if (
                        parsedMake &&
                        parsedMake.effects.length > 0 &&
                        parsedMake.effects.every(
                            (e) =>
                                e.type === 'ADD_TEMP_STAT' ||
                                e.type === 'ADD_TEMP_KEYWORD'
                        )
                    ) {
                        effects = parsedMake.effects as Record<
                            string,
                            unknown
                        >[];
                    }
                }
            }
            if (!effects || effects.length === 0) return;

            const cultureLabel = cultureRaw
                ? stripAbilityMarkup(cultureRaw)
                : 'culture';
            const effectClause = stripAbilityMarkup(effectText)
                .replace(/\s+/g, ' ')
                .replace(/\s+\./g, '.')
                .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        removeCultureTokens: {
                            culture,
                            count,
                            from: 'SELF',
                        },
                    },
                ],
                effects,
                source: 'SELF',
                text: `${marker.phase}: Remove ${count} ${cultureLabel} token${count > 1 ? 's' : ''} from here to ${effectClause}`,
            });
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    },
                ],
                effects,
                source: 'SELF',
                text: `${marker.phase}: Discard this to ${effectClause}`,
            });
            return;
        }

        // « Discard this … or remove N [culture]? tokens [from here] to make/heal … »
        // Deux coûts en alternative (comme Fortitude prevent). Effets sûrs uniquement.
        const discardOrRemoveToken = body.match(
            /^Discard this(?:\s+(?:condition|possession|card))?(?:\s+from play)?\s+or remove\s+(a|an|one|\d+)\s+(?:((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+)?tokens?(?:\s+from here|\s+here)?\s+to\s+([\s\S]+)/i
        );
        if (discardOrRemoveToken) {
            const count = parseCultureTokenCount(discardOrRemoveToken[1]);
            const cultureRaw = discardOrRemoveToken[2];
            const culture = cultureRaw
                ? parseCultureTokenSpec(cultureRaw)
                : 'ANY';
            let effectText = discardOrRemoveToken[3].trim();
            if (!count || !culture) return;
            // Pas de multi-clauses hors make/heal simples.
            const effectPlain = effectText
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            const unassignedMakeSrc = effectText.replace(/\s+/g, ' ').trim();
            const unassignedMake = unassignedMakeSrc.match(
                /^make\s+(?:a|an)\s+(.+?)\s+strength\s+\+(\d+)\s+for each\s+(.+?)\s+not assigned to a skirmish\.?$/i
            );
            if (unassignedMake) {
                const targetFilters = parseClassFilters(unassignedMake[1]);
                const perFilters = parseClassFilters(unassignedMake[3]);
                const perValue = parseInt(unassignedMake[2], 10);
                if (
                    targetFilters.length === 0 ||
                    perFilters.length === 0 ||
                    !Number.isFinite(perValue) ||
                    perValue <= 0
                ) {
                    return;
                }
                const effects = [
                    {
                        type: 'ADD_TEMP_STAT',
                        stat: 'STRENGTH',
                        value: perValue,
                        target: [targetFilters],
                        expiresAtPhase: parseUntilExpiry(
                            effectText,
                            marker.phase
                        ),
                        perSpot: {
                            target: [perFilters],
                            notAssignedToSkirmish: true,
                        },
                    },
                ];
                const cultureLabel = cultureRaw
                    ? stripAbilityMarkup(cultureRaw)
                    : 'culture';
                const effectClause = stripAbilityMarkup(effectText)
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            discardFromPlay: [{ count: 1, target: 'SELF' }],
                        },
                    ],
                    effects,
                    source: 'SELF',
                    text: `${marker.phase}: Discard this to ${effectClause}`,
                });
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            removeCultureTokens: {
                                culture,
                                count,
                                from: 'SELF',
                            },
                        },
                    ],
                    effects,
                    source: 'SELF',
                    text: `${marker.phase}: Remove ${count} ${cultureLabel} token${count > 1 ? 's' : ''} from here to ${effectClause}`,
                });
                return;
            }
            if (
                /\b(reveal|stack|play|discard|cancel|archery|reconcile|spot|exert|wound|prevent|draw|for each|skirmishing|from your|from his|from her)\b/i.test(
                    effectPlain
                )
            ) {
                return;
            }

            let effects: Record<string, unknown>[] | null = null;
            const healWho = effectText.match(/^heal\s+([\s\S]+)/i);
            if (healWho) {
                const healTarget = parseNounTarget(
                    healWho[1],
                    [['']],
                    cardTitle
                );
                if (
                    healTarget &&
                    Array.isArray(healTarget) &&
                    isCharacterishHealTarget(healTarget)
                ) {
                    effects = [
                        { type: 'HEAL', count: 1, target: healTarget },
                    ];
                }
            } else {
                const makeRaw = effectText.match(/^make\s+([\s\S]+)/i);
                if (makeRaw) {
                    if (/\bfor each\b/i.test(effectPlain)) return;
                    const expiresAtPhase = parseUntilExpiry(
                        makeRaw[1],
                        marker.phase
                    );
                    const parsedMake = parseMakeTargetAndEffects(
                        makeRaw[1],
                        'SELF',
                        expiresAtPhase
                    );
                    if (
                        parsedMake &&
                        parsedMake.effects.length > 0 &&
                        parsedMake.effects.every(
                            (e) =>
                                e.type === 'ADD_TEMP_STAT' ||
                                e.type === 'ADD_TEMP_KEYWORD'
                        )
                    ) {
                        effects = parsedMake.effects as Record<
                            string,
                            unknown
                        >[];
                    }
                }
            }
            if (!effects || effects.length === 0) return;

            const cultureLabel = cultureRaw
                ? stripAbilityMarkup(cultureRaw)
                : 'culture';
            const effectClause = stripAbilityMarkup(effectText)
                .replace(/\s+/g, ' ')
                .replace(/\s+\./g, '.')
                .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    },
                ],
                effects,
                source: 'SELF',
                text: `${marker.phase}: Discard this to ${effectClause}`,
            });
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        removeCultureTokens: {
                            culture,
                            count,
                            from: 'SELF',
                        },
                    },
                ],
                effects,
                source: 'SELF',
                text: `${marker.phase}: Remove ${count} ${cultureLabel} token${count > 1 ? 's' : ''} from here to ${effectClause}`,
            });
            return;
        }

        // « Remove N [culture] tokens [from here|here]? to make … strength ±N »
        // (Glóin, Heavy Axe, Sudden Fury, Last Stand…) — un seul ADD_TEMP_STAT.
        // Refuse « from a machine / condition », « and Damage », « for each », skirmishing…
        const removeTokensMake = body.match(
            /^Remove\s+(a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?(?:\s+from here|\s+here|\s+from this card)?\s+to make\s+([\s\S]+)/i
        );
        if (removeTokensMake) {
            const count = parseCultureTokenCount(removeTokensMake[1]);
            const culture = parseCultureTokenSpec(removeTokensMake[2]);
            const locMatch = body.match(
                /^Remove\s+(?:a|an|one|\d+)\s+(?:(?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?(\s+from here|\s+here|\s+from this card)?\s+to make\s+/i
            );
            const fromSelf = Boolean(locMatch?.[1]);
            // « from a machine / from a condition » : pas dans le fragment (désignation).
            if (
                /\btokens?\s+from\s+a\b/i.test(
                    body.replace(/<[^>]+>/g, ' ')
                )
            ) {
                return;
            }
            if (count && culture) {
                let effectText = removeTokensMake[3];
                if (/\bfor each\b/i.test(effectText.replace(/<[^>]+>/g, ' '))) {
                    return;
                }
                const effectPlainCheck = effectText
                    .replace(/<[^>]+>/g, ' ')
                    .replace(/[–−]/g, '-')
                    .replace(/\s+/g, ' ');
                if (
                    /\band\b/i.test(
                        effectPlainCheck.replace(/\(\s*limit\s*\+\d+\s*\)/i, '')
                    )
                ) {
                    return;
                }

                const { text: withoutLimit, limit } =
                    stripMakeStatLimit(effectText);
                effectText = rewriteNamedSelfMakeText(
                    withoutLimit.replace(/[–−]/g, '-'),
                    cardTitle
                );

                const expiresAtPhase = parseUntilExpiry(
                    effectText,
                    marker.phase
                );
                const parsedMake = parseMakeTargetAndEffects(
                    effectText,
                    'SELF',
                    expiresAtPhase
                );
                if (!parsedMake || parsedMake.effects.length === 0) return;
                if (parsedMake.effects.length !== 1) return;
                const only = parsedMake.effects[0];
                if (!only || only.type !== 'ADD_TEMP_STAT') return;
                if (limit !== undefined) {
                    (only as AddTempStatEffect).limit = limit;
                }

                const source =
                    parsedMake.target === 'BEARER' ? 'ATTACHMENT' : 'SELF';
                const clause =
                    `${marker.phase}: Remove ${removeTokensMake[1]} ${stripAbilityMarkup(removeTokensMake[2])} token${count > 1 ? 's' : ''}${fromSelf ? ' from here' : ''} to make ${removeTokensMake[3]}`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .replace(/\s+\./g, '.')
                        .trim();

                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            removeCultureTokens: {
                                culture,
                                count,
                                ...(fromSelf ? { from: 'SELF' as const } : {}),
                            },
                        },
                    ],
                    effects: parsedMake.effects,
                    source,
                    text: clause,
                });
                return;
            }
        }

        // « Spot N burdens and remove ⓉX to make an Easterling strength +Y »
        // (Easterling Captain…) — spotBurdens = condition, removeTwilight = coût.
        const spotBurdensRemoveTwilightMake = body.match(
            /^Spot\s+(\d+)\s+burdens?\s+and\s+remove\s+<symbol>twilight(\d+)<\/symbol>\s+to make\s+([\s\S]+)/i
        );
        if (spotBurdensRemoveTwilightMake) {
            const burdens = parseInt(spotBurdensRemoveTwilightMake[1], 10);
            const twilight = parseInt(spotBurdensRemoveTwilightMake[2], 10);
            if (
                !Number.isFinite(burdens) ||
                burdens <= 0 ||
                !Number.isFinite(twilight) ||
                twilight <= 0
            ) {
                return;
            }

            let effectText = spotBurdensRemoveTwilightMake[3];
            if (/\bfor each\b/i.test(effectText.replace(/<[^>]+>/g, ' '))) {
                return;
            }
            const effectPlainCheck = effectText
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ');
            if (
                /\band\b/i.test(
                    effectPlainCheck.replace(/\(\s*limit\s*\+\d+\s*\)/i, '')
                )
            ) {
                return;
            }

            const { text: withoutLimit, limit } = stripMakeStatLimit(effectText);
            effectText = rewriteNamedSelfMakeText(withoutLimit, cardTitle);

            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const parsedMake = parseMakeTargetAndEffects(
                effectText,
                'SELF',
                expiresAtPhase
            );
            if (!parsedMake || parsedMake.effects.length === 0) return;
            if (parsedMake.effects.length !== 1) return;
            const only = parsedMake.effects[0];
            if (!only || only.type !== 'ADD_TEMP_STAT') return;
            if (limit !== undefined) {
                (only as AddTempStatEffect).limit = limit;
            }
            if (!Array.isArray(parsedMake.target)) return;

            const clause =
                `${marker.phase}: Spot ${burdens} burden${burdens > 1 ? 's' : ''} and remove twilight${twilight} to make ${spotBurdensRemoveTwilightMake[3]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spotBurdens: burdens,
                        removeTwilight: twilight,
                    },
                ],
                effects: parsedMake.effects,
                source: 'SELF',
                text: clause,
            });
            return;
        }

        const removeTwilightMake = body.match(
            /^Remove\s+<symbol>twilight(\d+)<\/symbol>\s+to make\s+([\s\S]+)/i
        );
        if (removeTwilightMake) {
            const twilight = parseInt(removeTwilightMake[1], 10);
            if (!Number.isFinite(twilight) || twilight <= 0) return;

            let effectText = removeTwilightMake[2];
            if (/\bfor each\b/i.test(effectText.replace(/<[^>]+>/g, ' '))) {
                return;
            }
            // Un seul effet force (pas « and fierce / and Damage »)
            const effectPlainCheck = effectText
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ');
            if (
                /\band\b/i.test(
                    effectPlainCheck.replace(/\(\s*limit\s*\+\d+\s*\)/i, '')
                )
            ) {
                return;
            }

            const { text: withoutLimit, limit } = stripMakeStatLimit(effectText);
            effectText = rewriteNamedSelfMakeText(withoutLimit, cardTitle);

            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const parsedMake = parseMakeTargetAndEffects(
                effectText,
                'SELF',
                expiresAtPhase
            );
            if (!parsedMake || parsedMake.effects.length === 0) return;
            if (parsedMake.effects.length !== 1) return;
            const only = parsedMake.effects[0];
            // Force (Uruk Slayer) ou mot-clé (Harad Standard-bearer : Damage +1).
            if (
                !only ||
                (only.type !== 'ADD_TEMP_STAT' &&
                    only.type !== 'ADD_TEMP_KEYWORD')
            ) {
                return;
            }
            if (limit !== undefined && only.type === 'ADD_TEMP_STAT') {
                (only as AddTempStatEffect).limit = limit;
            }

            const source =
                parsedMake.target === 'BEARER' ? 'ATTACHMENT' : 'SELF';
            const clause =
                `${marker.phase}: Remove twilight${twilight} to make ${removeTwilightMake[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [{ removeTwilight: twilight }],
                effects: parsedMake.effects,
                source,
                text: clause,
            });
            return;
        }

        // « If you cannot spot N threats, add a threat to make bearer strength +1. »
        const cannotSpotThreatMake = bodyPlain.match(
            /^If you cannot spot\s+(\d+)\s+threats?,\s+add\s+(a|an|one|\d+)\s+threats?\s+to make\s+([\s\S]+)/i
        );
        if (cannotSpotThreatMake) {
            const cannotSpot = parseInt(cannotSpotThreatMake[1], 10);
            const addCount = parseBurdenWord(cannotSpotThreatMake[2]);
            if (
                !Number.isFinite(cannotSpot) ||
                cannotSpot <= 0 ||
                !addCount
            ) {
                return;
            }
            const effectText = cannotSpotThreatMake[3];
            if (/\bfor each\b/i.test(effectText)) return;
            if (/\band\b/i.test(effectText.replace(/\(\s*limit\s*\+\d+\s*\)/i, ''))) {
                return;
            }

            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const effectTarget = parseEffectTarget(effectText, 'BEARER');
            const effects = parseMakeEffects(
                effectText,
                effectTarget,
                expiresAtPhase
            );
            if (!effects || effects.length === 0) return;

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        cannotSpotThreats: cannotSpot,
                        addThreats: addCount,
                    },
                ],
                effects,
                source:
                    effectTarget === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: `${marker.phase}: If you cannot spot ${cannotSpot} threat${cannotSpot > 1 ? 's' : ''}, add ${cannotSpotThreatMake[2]} threat${addCount > 1 ? 's' : ''} to make ${effectText}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim(),
            });
            return;
        }

        // Exert X twice to remove N threats. (Aragorn Driven by Need…)
        const exertRemoveThreats = bodyPlain.match(
            /^Exert\s+([\s\S]+?)\s+to remove\s+(a|an|one|two|three|\d+)\s+threats?\.?$/i
        );
        if (exertRemoveThreats) {
            if (/\b(and|or)\b/i.test(exertRemoveThreats[1])) return;
            const subject = parseExertSubject(
                exertRemoveThreats[1],
                cardTitle,
                text
            );
            const count = parseBurdenWord(exertRemoveThreats[2]);
            if (!subject || !count) return;

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode
                                    ? { mode: subject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [{ type: 'REMOVE_THREATS', count }],
                source:
                    subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: `${marker.phase}: Exert ${exertRemoveThreats[1].trim()} to remove ${exertRemoveThreats[2]} threat${count > 1 ? 's' : ''}.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        // Exert X to make him strength +N for each possession he bears. (Boromir…)
        const exertMakePerBornePossession = bodyPlain.match(
            /^Exert\s+([\s\S]+?)\s+to make\s+(him|her|it|bearer|this (?:companion|minion)|[\p{L}’'\-]+)\s+strength\s*\+\s*(\d+)\s+for each possession (?:he|she) bears\.?$/iu
        );
        if (exertMakePerBornePossession) {
            if (/\b(and|or)\b/i.test(exertMakePerBornePossession[1])) return;
            const subject = parseExertSubject(
                exertMakePerBornePossession[1],
                cardTitle,
                text
            );
            if (!subject) return;
            const whoRaw = exertMakePerBornePossession[2].trim();
            let makeTarget: 'SELF' | 'BEARER' | null = null;
            if (/^(him|her|it)$/i.test(whoRaw)) {
                makeTarget =
                    subject.target === 'BEARER' || subject.target === 'SELF'
                        ? subject.target
                        : 'SELF';
            } else if (/^bearer$/i.test(whoRaw)) {
                makeTarget = 'BEARER';
            } else if (/^this (?:companion|minion)$/i.test(whoRaw)) {
                makeTarget = 'SELF';
            } else if (
                cardTitle &&
                whoRaw.toLowerCase() === cardTitle.toLowerCase()
            ) {
                makeTarget = 'SELF';
            }
            if (!makeTarget) return;
            const value = parseInt(exertMakePerBornePossession[3], 10);
            if (!Number.isFinite(value) || value <= 0) return;
            const expiresAtPhase = parseUntilExpiry(bodyPlain, marker.phase);
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode
                                    ? { mode: subject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'ADD_TEMP_STAT',
                        stat: 'STRENGTH',
                        value,
                        target: makeTarget,
                        expiresAtPhase,
                        perBornePossessions: true,
                    },
                ],
                source: makeTarget === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: `${marker.phase}: Exert ${exertMakePerBornePossession[1].trim()} to make ${whoRaw} strength +${value} for each possession he bears.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        // Exert X to make him|a companion strength +N for each Y you spot (limit +M).
        // (Pippin's Sword… / Trust Me as You Once Did…)
        // Variante Dominator : (or +M for each if you can spot a companion who
        // has resistance K or less).
        const { text: perSpotBody, limit: perSpotLimit } =
            stripMakeStatLimit(bodyPlain);
        const exertMakePerSpot = perSpotBody.match(
            /^Exert\s+([\s\S]+?)\s+to make\s+(him|her|it|bearer|this (?:companion|minion)|(?:a|an)\s+[\s\S]+?|[\p{L}’'\-]+)\s+strength\s*\+\s*(\d+)\s+for each\s+([\s\S]+?)\s+you(?: can)? spot(?:\s*\(\s*or\s+\+(\d+)\s+for each if you can spot\s+(?:a|an)\s+companion who has resistance\s+(\d+)\s+or less\s*\))?\.?$/iu
        );
        if (exertMakePerSpot) {
            if (/\b(and|or)\b/i.test(exertMakePerSpot[1])) return;
            const subject = parseExertSubject(
                exertMakePerSpot[1],
                cardTitle,
                text
            );
            if (!subject) return;
            const whoRaw = exertMakePerSpot[2].trim();
            let makeTarget: 'SELF' | 'BEARER' | string[][] | null = null;
            if (/^(him|her|it)$/i.test(whoRaw)) {
                makeTarget =
                    subject.target === 'BEARER' || subject.target === 'SELF'
                        ? subject.target
                        : 'SELF';
            } else if (/^bearer$/i.test(whoRaw)) {
                makeTarget = 'BEARER';
            } else if (/^this (?:companion|minion)$/i.test(whoRaw)) {
                makeTarget = 'SELF';
            } else if (
                cardTitle &&
                whoRaw.toLowerCase() === cardTitle.toLowerCase()
            ) {
                makeTarget = 'SELF';
            } else if (/^(a|an)\s+/i.test(whoRaw)) {
                const filters = parseClassFilters(
                    whoRaw.replace(/^(a|an)\s+/i, '')
                );
                if (filters.length === 0) return;
                makeTarget = [filters];
            }
            if (!makeTarget) return;
            const value = parseInt(exertMakePerSpot[3], 10);
            if (!Number.isFinite(value) || value <= 0) return;
            const spotCollapsed = collapseSignetPhrases(exertMakePerSpot[4]);
            if (
                /\b(and|or|who|whose|that|with|from|to|may)\b/i.test(
                    spotCollapsed
                )
            ) {
                return;
            }
            const spotFilters = parseClassFilters(spotCollapsed);
            if (spotFilters.length === 0) return;
            const expiresAtPhase = parseUntilExpiry(
                bodyPlain,
                marker.phase
            );
            const orPerSpot =
                exertMakePerSpot[5] != null
                    ? parseInt(exertMakePerSpot[5], 10)
                    : null;
            const orResAtMost =
                exertMakePerSpot[6] != null
                    ? parseInt(exertMakePerSpot[6], 10)
                    : null;
            const valueIfSpot =
                orPerSpot != null &&
                orPerSpot > value &&
                orResAtMost != null &&
                Number.isFinite(orResAtMost) &&
                orResAtMost >= 0
                    ? {
                          count: 1,
                          target: [['COMPANION']],
                          value: orPerSpot,
                          resistanceAtMost: orResAtMost,
                      }
                    : undefined;

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode
                                    ? { mode: subject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'ADD_TEMP_STAT',
                        stat: 'STRENGTH',
                        value,
                        target: makeTarget,
                        expiresAtPhase,
                        perSpot: {
                            target: [spotFilters],
                            ...(perSpotLimit != null
                                ? { limit: perSpotLimit }
                                : {}),
                        },
                        ...(valueIfSpot ? { valueIfSpot } : {}),
                    },
                ],
                source:
                    subject.target === 'BEARER' || makeTarget === 'BEARER'
                        ? 'ATTACHMENT'
                        : 'SELF',
                text: `${marker.phase}: Exert ${exertMakePerSpot[1].trim()} to make ${whoRaw} strength +${value} for each ${stripAbilityMarkup(exertMakePerSpot[4])} you spot${perSpotLimit != null ? ` (limit +${perSpotLimit})` : ''}${valueIfSpot ? ` (or +${valueIfSpot.value} for each if you can spot a companion who has resistance ${valueIfSpot.resistanceAtMost} or less)` : ''}.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        // Exert X to make the opponent choose to either exert the Ring-bearer or add a burden.
        // (Cruel Caradhras…)
        const opponentChooseRbMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to make the opponent choose to either exert the Ring-bearer or add a burden\.?$/i
        );
        if (opponentChooseRbMatch) {
            if (/\b(and|or)\b/i.test(opponentChooseRbMatch[1])) return;
            const subject = parseExertSubject(
                opponentChooseRbMatch[1],
                cardTitle,
                text
            );
            if (!subject) return;
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode
                                    ? { mode: subject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'CHOOSE_ONE',
                        chooser: 'OPPONENT',
                        options: [
                            {
                                label: 'Affaiblir le Porteur de l’Anneau',
                                effects: [
                                    {
                                        type: 'EXERT',
                                        count: 1,
                                        target: [['RING-BEARER']],
                                    },
                                ],
                            },
                            {
                                label: 'Ajouter un fardeau',
                                effects: [
                                    { type: 'ADD_BURDENS', count: 1 },
                                ],
                            },
                        ],
                    },
                ],
                source: 'SELF',
                text: stripAbilityMarkup(
                    `${marker.phase}: Exert ${opponentChooseRbMatch[1].trim()} to make the opponent choose to either exert the Ring-bearer or add a burden.`
                ),
            });
            return;
        }

        // « Exert Gandalf to prevent all wounds to Faramir. » (Faramir…)
        const preventAllWoundsMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to prevent all wounds to\s+([\s\S]+)/i
        );
        if (preventAllWoundsMatch) {
            if (/\b(and|or)\b/i.test(preventAllWoundsMatch[1])) return;
            const subject = parseExertSubject(
                preventAllWoundsMatch[1],
                cardTitle,
                text
            );
            if (!subject) return;
            const woundTarget = parseNounTarget(
                preventAllWoundsMatch[2],
                subject.target,
                cardTitle
            );
            if (
                !woundTarget ||
                !isCharacterishHealTarget(woundTarget)
            ) {
                return;
            }
            if (
                effectTargetConflictsWithCost(subject.target, woundTarget)
            ) {
                return;
            }
            const expiresAtPhase =
                parseUntilExpiry(body, marker.phase) || 'REGROUP';
            const preventClause =
                `${marker.phase}: Exert ${preventAllWoundsMatch[1].trim()} to prevent all wounds to ${preventAllWoundsMatch[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [exertSelectorFromSubject(subject)],
                    },
                ],
                effects: [
                    {
                        type: 'FORBID_WOUNDS',
                        target: woundTarget,
                        expiresAtPhase,
                    },
                ],
                source:
                    subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: preventClause,
            });
            return;
        }

        // « If bearer is Bilbo or Frodo, exert him to make another companion resistance +2… »
        // (Sting…) — porteur nommé + coût BEARER + effet make. S’arrête au 1er point
        // (évite d’avaler la clause Sam du même paragraphe).
        const ifBearerExertMake = body.match(
            /^If bearer is ([^,]+?),\s*exert (?:him|her|them|bearer)\s+to make\s+(.+?)\s*\./i
        );
        if (ifBearerExertMake) {
            const namesRaw = stripAbilityMarkup(ifBearerExertMake[1])
                .replace(/\s+/g, ' ')
                .trim();
            const titles = namesRaw
                .split(/\s+or\s+/i)
                .map((n) => n.trim())
                .filter(Boolean);
            const namesOk =
                titles.length > 0 &&
                titles.every(
                    (t) =>
                        isProperNameToken(t.split(/\s+/)[0] || '') &&
                        !/\b(and|each|a|an|the)\b/i.test(t)
                );
            const effectText = ifBearerExertMake[2].trim();
            if (
                namesOk &&
                !/\bfor each\b/i.test(effectText.replace(/<[^>]+>/g, ' '))
            ) {
                const expiresAtPhase = parseUntilExpiry(
                    effectText,
                    marker.phase
                );
                const parsedMake = parseMakeTargetAndEffects(
                    effectText,
                    'BEARER',
                    expiresAtPhase
                );
                if (
                    parsedMake &&
                    parsedMake.effects.length > 0 &&
                    parsedMake.effects.every(
                        (e) =>
                            e.type === 'ADD_TEMP_STAT' ||
                            e.type === 'ADD_TEMP_KEYWORD'
                    )
                ) {
                    const clause =
                        `${marker.phase}: If bearer is ${namesRaw}, exert him to make ${effectText}.`
                            .replace(/<[^>]+>/g, '')
                            .replace(/\s+/g, ' ')
                            .replace(/\s+\./g, '.')
                            .trim();
                    abilities.push({
                        id: `${cardId || 'ability'}:${abilities.length}`,
                        phases,
                        cost: [
                            {
                                exert: [{ count: 1, target: 'BEARER' }],
                            },
                        ],
                        effects: parsedMake.effects,
                        source: 'ATTACHMENT',
                        requiresBearerTitles: titles,
                        text: clause,
                    });
                    return;
                }
            }
        }

        // Premier segment avant <br> : évite d’avaler « Each time… » (Saruman).
        const makeBody = body.split(/<br\s*\/?>/i)[0].trim();
        const makeMatch = makeBody.match(
            /^Exert\s+([\s\S]+?)\s+to make\s+([\s\S]+)/i
        );
        if (makeMatch) {
            if (/\b(and|or)\b/i.test(makeMatch[1])) return;
            const subject = parseExertSubject(makeMatch[1], cardTitle, text);
            if (!subject) return;
            const effectText = makeMatch[2];
            if (/\bfor each\b/i.test(effectText.replace(/<[^>]+>/g, ' '))) return;

            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const parsedMake = parseMakeTargetAndEffects(
                effectText,
                subject.target,
                expiresAtPhase
            );
            if (!parsedMake || parsedMake.effects.length === 0) return;

            const source = subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF';
            const clause = `${marker.phase}: Exert ${makeMatch[1].trim()} to make ${effectText}`
                .replace(/<[^>]+>/g, '')
                .replace(/\s+/g, ' ')
                .replace(/\s+\./g, '.')
                .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode ? { mode: subject.mode } : {}),
                            },
                        ],
                    },
                ],
                effects: parsedMake.effects,
                source,
                text: clause,
            });
            return;
        }

        // « Exert a [classe] to add/place N [culture] tokens here / on this card. »
        // (Last Stand, Battering Ram…) — trim <br> collé après le point CSV.
        const exertPlaceBody = body
            .replace(/<br\s*\/?>/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const exertPlaceTokens = exertPlaceBody.match(
            /^Exert\s+([\s\S]+?)\s+to (?:add|place)\s+(a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\s+(?:here|on this card)\s*\.?$/i
        );
        if (exertPlaceTokens) {
            if (/\b(and|or)\b/i.test(exertPlaceTokens[1])) return;
            const subject = parseExertSubject(
                exertPlaceTokens[1],
                cardTitle,
                text
            );
            const count = parseCultureTokenCount(exertPlaceTokens[2]);
            const culture = parseCultureTokenSpec(exertPlaceTokens[3]);
            if (
                subject &&
                count &&
                culture &&
                culture !== 'FREE_PEOPLES' &&
                culture !== 'ANY'
            ) {
                const source =
                    subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF';
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            exert: [
                                {
                                    count: subject.count,
                                    target: subject.target,
                                    ...(subject.mode
                                        ? { mode: subject.mode }
                                        : {}),
                                },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'PLACE_CULTURE_TOKEN',
                            culture,
                            count,
                            target: 'SELF',
                        },
                    ],
                    source,
                    text: stripAbilityMarkup(
                        `${marker.phase}: ${exertPlaceTokens[0]}`
                    ),
                });
                return;
            }
            return;
        }

        // « Make an unbound companion strength +1 for each [culture] token here
        // (limit +3). Discard this condition. » (Stout and Strong 4U57)
        const makePerTokenHere = body.match(
            /^Make\s+((?:a|an)\s+.+?)\s+strength\s*\+(\d+)\s+for each\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\s+here(?:\s*\(\s*limit\s*\+(\d+)\s*\))?\.\s*Discard this(?:\s+[\w’-]+)?\.?/i
        );
        if (makePerTokenHere) {
            const filters = parseClassFilters(
                makePerTokenHere[1].replace(/^(a|an)\s+/i, '')
            );
            const perToken = parseInt(makePerTokenHere[2], 10);
            const culture = parseCultureTokenSpec(makePerTokenHere[3]);
            const limitRaw = makePerTokenHere[4]
                ? parseInt(makePerTokenHere[4], 10)
                : undefined;
            if (
                filters.length > 0 &&
                culture &&
                Number.isFinite(perToken) &&
                perToken > 0 &&
                (limitRaw === undefined ||
                    (Number.isFinite(limitRaw) && limitRaw > 0))
            ) {
                const expiresAtPhase = parseUntilExpiry(body, marker.phase);
                const clause =
                    `${marker.phase}: Make ${makePerTokenHere[1].trim()} strength +${perToken} for each ${stripAbilityMarkup(makePerTokenHere[3])} token here${limitRaw ? ` (limit +${limitRaw})` : ''}. Discard this condition.`
                        .replace(/\s+/g, ' ')
                        .trim();
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [],
                    effects: [
                        {
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: perToken,
                            target: [filters],
                            expiresAtPhase,
                            perCultureTokensOnSelf: {
                                culture,
                                ...(limitRaw != null
                                    ? { limit: limitRaw }
                                    : {}),
                            },
                        },
                        { type: 'DISCARD', count: 1, target: 'SELF' },
                    ],
                    source: 'SELF',
                    text: clause,
                });
                return;
            }
        }

        const makeBareMatch = body.match(/^Make\s+((?:a|an)\s+[\s\S]+)/i);
        if (makeBareMatch) {
            const effectText = makeBareMatch[1];
            if (/\bfor each\b/i.test(effectText.replace(/<[^>]+>/g, ' '))) {
                return;
            }
            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const parsedMake = parseMakeTargetAndEffects(
                effectText,
                [['']],
                expiresAtPhase
            );
            if (
                !parsedMake ||
                parsedMake.effects.length === 0 ||
                !Array.isArray(parsedMake.target)
            ) {
                return;
            }

            const clause = `${marker.phase}: Make ${effectText}`
                .replace(/<[^>]+>/g, '')
                .replace(/\s+/g, ' ')
                .replace(/\s+\./g, '.')
                .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: parsedMake.effects,
                source: 'SELF',
                text: clause,
            });
            return;
        }

        const allowMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to allow\s+([\s\S]+?)\s+to skirmish/i
        );
        if (allowMatch) {
            if (/\b(and|or)\b/i.test(allowMatch[1])) return;
            const allowSubject = parseExertSubject(allowMatch[1], cardTitle, text);
            if (!allowSubject) return;
            if (parseAllowSkirmishTarget(allowMatch[2], cardTitle) !== 'SELF') {
                return;
            }

            const allowClause =
                `${marker.phase}: Exert ${allowMatch[1].trim()} to allow ${allowMatch[2].trim()} to skirmish`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: allowSubject.count,
                                target: allowSubject.target,
                                ...(allowSubject.mode
                                    ? { mode: allowSubject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [{ type: 'ALLOW_SKIRMISH', target: 'SELF' }],
                source:
                    allowSubject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: allowClause,
            });
            return;
        }

        const drawMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to draw\s+(a|\d+)\s+cards?\s*\.?$/i
        );
        if (drawMatch) {
            if (/\b(and|or)\b/i.test(drawMatch[1])) return;
            const drawSubject = parseExertSubject(drawMatch[1], cardTitle, text);
            if (!drawSubject) return;
            const drawCount = parseBurdenWord(drawMatch[2]);
            if (!drawCount) return;

            const drawClause =
                `${marker.phase}: Exert ${drawMatch[1].trim()} to draw ${drawMatch[2]} card${drawCount > 1 ? 's' : ''}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [exertSelectorFromSubject(drawSubject)],
                    },
                ],
                effects: [{ type: 'DRAW', count: drawCount }],
                source:
                    drawSubject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: drawClause,
            });
            return;
        }

        // « Play an artifact on Elendil to make the move limit +1 for this turn. »
        const playArtifactMoveLimitMatch = bodyPlain.match(
            /^Play an?\s+artifact\s+on\s+([\s\S]+?)\s+to make the move limit \+(\d+)\s+for this turn\.?$/i
        );
        if (playArtifactMoveLimitMatch) {
            const onName = stripAbilityMarkup(
                playArtifactMoveLimitMatch[1]
            ).trim();
            if (
                !onName ||
                onName.toLowerCase() !== (cardTitle || '').toLowerCase()
            ) {
                return;
            }
            const bonus = parseInt(playArtifactMoveLimitMatch[2] || '', 10);
            if (!Number.isFinite(bonus) || bonus <= 0) return;
            const clause =
                `${marker.phase}: Play an artifact on ${onName} to make the move limit +${bonus} for this turn.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [
                    {
                        type: 'PLAY_FROM_HAND',
                        target: [['ARTIFACT']],
                        attachTo: 'SELF',
                    },
                    {
                        type: 'MODIFY_MOVE_LIMIT',
                        value: bonus,
                        expiresAtPhase: 'TURN_END',
                    },
                ],
                source: 'SELF',
                text: clause,
            });
            return;
        }

        // « Play a rohan Man to heal Faramir. » (Faramir…)
        const playToHealMatch = body.match(
            /^Play an?\s+([\s\S]+?)\s+to heal\s+([\s\S]+)/i
        );
        if (playToHealMatch) {
            const playFilters = parseClassFilters(playToHealMatch[1].trim());
            if (playFilters.length === 0) return;
            const healTarget = parseNounTarget(
                playToHealMatch[2],
                [['']],
                cardTitle
            );
            if (!healTarget || !isCharacterishHealTarget(healTarget)) return;
            const playHealClause =
                `${marker.phase}: Play a ${stripAbilityMarkup(playToHealMatch[1]).trim()} to heal ${playToHealMatch[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [
                    {
                        type: 'PLAY_FROM_HAND',
                        target: [playFilters],
                    },
                    { type: 'HEAL', count: 1, target: healTarget },
                ],
                source: 'SELF',
                text: playHealClause,
            });
            return;
        }

        const healMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to heal\s+([\s\S]+)/i
        );
        if (healMatch) {
            if (/\b(and|or)\b/i.test(healMatch[1])) return;
            const healSubject = parseExertSubject(healMatch[1], cardTitle, text);
            if (!healSubject) return;
            const healTarget = parseNounTarget(
                healMatch[2],
                healSubject.target,
                cardTitle
            );
            if (!healTarget || !isCharacterishHealTarget(healTarget)) return;
            if (effectTargetConflictsWithCost(healSubject.target, healTarget)) {
                return;
            }

            const healClause =
                `${marker.phase}: Exert ${healMatch[1].trim()} to heal ${healMatch[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [exertSelectorFromSubject(healSubject)],
                    },
                ],
                effects: [{ type: 'HEAL', count: 1, target: healTarget }],
                source:
                    healSubject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: healClause,
            });
            return;
        }

        // Exert X to reinforce a [culture] token. (Soldier's Cache…)
        const exertReinforceMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to reinforce (a|an|one|\d+)\s+((?:Free Peoples(?:\s+culture)?)|(?:<symbol>[^<]+<\/symbol>)|(?:culture))\s+tokens?\.?$/i
        );
        if (exertReinforceMatch) {
            if (/\b(and|or)\b/i.test(exertReinforceMatch[1])) return;
            const subject = parseExertSubject(
                exertReinforceMatch[1].trim(),
                cardTitle,
                text
            );
            if (!subject) return;
            const count = parseCultureTokenCount(exertReinforceMatch[2]);
            const culture = parseCultureTokenSpec(exertReinforceMatch[3]);
            if (!count || !culture) return;
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [exertSelectorFromSubject(subject)],
                    },
                ],
                effects: [
                    {
                        type: 'REINFORCE_CULTURE_TOKEN',
                        culture,
                        count,
                    },
                ],
                source: subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: `${marker.phase}: Exert ${stripAbilityMarkup(exertReinforceMatch[1]).trim()} to reinforce ${exertReinforceMatch[2]} ${stripAbilityMarkup(exertReinforceMatch[3]).trim()} token${count > 1 ? 's' : ''}.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        const healBareMatch = body.match(/^Heal\s+([\s\S]+)/i);
        if (healBareMatch) {
            const healTarget = parseNounTarget(
                healBareMatch[1],
                [['']],
                cardTitle
            );
            if (
                !healTarget ||
                !Array.isArray(healTarget) ||
                !isCharacterishHealTarget(healTarget)
            ) {
                return;
            }

            const healBareClause = `${marker.phase}: Heal ${healBareMatch[1]}`
                .replace(/<[^>]+>/g, '')
                .replace(/\s+/g, ' ')
                .replace(/\s+\./g, '.')
                .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [{ type: 'HEAL', count: 1, target: healTarget }],
                source: 'SELF',
                text: healBareClause,
            });
            return;
        }

        // Nelya : Exert Self and spot an opponent’s site to replace it…
        const exertSpotOpponentReplace = body.match(
            /^Exert\s+([\s\S]+?)\s+and spot an? opponent[''\u2019]?s site to\s+(replace it with your site of the same number)\.?$/i
        );
        if (exertSpotOpponentReplace) {
            const subject = parseExertSubject(
                exertSpotOpponentReplace[1],
                cardTitle,
                text
            );
            const effect = parseReplaceSiteEffect(
                exertSpotOpponentReplace[2]
            );
            if (subject && effect) {
                const replaceClause =
                    `${marker.phase}: Exert ${exertSpotOpponentReplace[1].trim()} and spot an opponent's site to ${exertSpotOpponentReplace[2]}`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .replace(/\s+\./g, '.')
                        .trim();
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            exert: [
                                {
                                    count: subject.count,
                                    target: subject.target,
                                    ...(subject.mode
                                        ? { mode: subject.mode }
                                        : {}),
                                },
                            ],
                        },
                    ],
                    effects: [effect],
                    source:
                        subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                    text: replaceClause,
                });
                return;
            }
        }

        const replaceSiteMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to\s+(replace\s+[\s\S]+)/i
        );
        if (replaceSiteMatch) {
            if (/\b(and|or)\b/i.test(replaceSiteMatch[1])) return;
            const subject = parseExertSubject(
                replaceSiteMatch[1],
                cardTitle,
                text
            );
            const effect = parseReplaceSiteEffect(replaceSiteMatch[2]);
            if (!subject || !effect) return;

            const replaceClause =
                `${marker.phase}: Exert ${replaceSiteMatch[1].trim()} to ${replaceSiteMatch[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode ? { mode: subject.mode } : {}),
                            },
                        ],
                    },
                ],
                effects: [effect],
                source: subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: replaceClause,
            });
            return;
        }

        const takeControlMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to\s+(take control of a site)\s*\.?$/i
        );
        if (takeControlMatch) {
            if (/\b(and|or)\b/i.test(takeControlMatch[1])) return;
            const subject = parseExertSubject(
                takeControlMatch[1],
                cardTitle,
                text
            );
            const effect = parseTakeControlSiteEffect(takeControlMatch[2]);
            if (!subject || !effect) return;

            const takeControlClause =
                `${marker.phase}: Exert ${takeControlMatch[1].trim()} to take control of a site`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode ? { mode: subject.mode } : {}),
                            },
                        ],
                    },
                ],
                effects: [effect],
                source: subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: takeControlClause,
            });
            return;
        }

        // « Stack a [culture] card from hand here. » (Fragments de Narsil…)
        const stackFromHandHere = bodyPlain.match(
            /^Stack\s+(a\s+[\s\S]+?)\s+from hand here\.?$/i
        );
        if (stackFromHandHere) {
            const filters = parseClassFilters(stackFromHandHere[1]);
            if (filters.length === 0) return;
            const stackClause =
                `${marker.phase}: Stack ${stackFromHandHere[1].trim()} from hand here.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [
                    {
                        type: 'STACK_ON_SELF',
                        from: 'HAND',
                        target: [filters],
                    },
                ],
                source: 'SELF',
                text: stackClause,
            });
            return;
        }

        // « Add twilightN to take a card stacked here into hand. » (Narsil…)
        const takeStackedToHand = bodyPlain.match(
            /^Add\s+twilight(\d+)\s+to take a card stacked here into hand\.?$/i
        );
        if (takeStackedToHand) {
            const twilight = parseInt(takeStackedToHand[1], 10);
            if (!Number.isFinite(twilight) || twilight <= 0) return;
            const takeClause =
                `${marker.phase}: Add twilight${twilight} to take a card stacked here into hand.`
                    .replace(/\s+/g, ' ')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [{ addTwilight: twilight }],
                effects: [{ type: 'TAKE_FROM_STACK' }],
                source: 'SELF',
                text: takeClause,
            });
            return;
        }

        // « If there are fewer than N cards stacked here, spot your X to stack that minion here. » (Web…)
        const spotStackOnSelf = bodyPlain.match(
            /^If there are fewer than\s+(\d+)\s+cards?\s+stacked here,\s+spot\s+([\s\S]+?)\s+to stack that minion here\.?$/i
        );
        if (spotStackOnSelf) {
            const maxStacked = parseInt(spotStackOnSelf[1], 10);
            if (!Number.isFinite(maxStacked) || maxStacked <= 0) return;
            const whoRaw = spotStackOnSelf[2].trim();
            const whoPlain = whoRaw.replace(/^your\s+/i, '').trim();
            const orFilters = parseArticleOrFilters(
                /^(a|an)\s+/i.test(whoPlain) ? whoPlain : `a ${whoPlain}`
            );
            const target =
                orFilters ||
                (() => {
                    const filters = parseClassFilters(whoPlain);
                    return filters.length > 0 ? [filters] : null;
                })();
            if (!target) return;
            const stackClause =
                `${marker.phase}: If there are fewer than ${maxStacked} cards stacked here, spot ${whoRaw} to stack that minion here.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [
                    {
                        type: 'STACK_ON_SELF',
                        from: 'PLAY',
                        target,
                        maxStacked,
                    },
                ],
                source: 'SELF',
                text: stackClause,
            });
            return;
        }

        // « Play a/an [filtre] stacked here as if played from hand. » (Web / Goblin Swarms…)
        const playFromCardStack = bodyPlain.match(
            /^Play\s+((?:a|an)\s+[\s\S]+?)\s+stacked here as if played from hand\.?$/i
        );
        if (playFromCardStack) {
            const filters = parseClassFilters(playFromCardStack[1]);
            if (filters.length === 0) return;
            const playClause =
                `${marker.phase}: Play ${playFromCardStack[1].trim()} stacked here as if played from hand.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [
                    {
                        type: 'PLAY_FROM_CARD_STACK',
                        target: [filters],
                    },
                ],
                source: 'SELF',
                text: playClause,
            });
            return;
        }

        // « Stack this minion on a site you control. »
        const stackOnSiteMatch = bodyPlain.match(
            /^Stack (?:this minion|him|it|this) on a site you control\.?$/i
        );
        if (stackOnSiteMatch) {
            const stackClause = `${marker.phase}: Stack this minion on a site you control.`
                .replace(/\s+/g, ' ')
                .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [{ type: 'STACK_ON_CONTROLLED_SITE' }],
                source: 'SELF',
                text: stackClause,
            });
            return;
        }

        // « Stack a besieger on a site you control to make [Name] strength +2. »
        // (Gorgoroth Troop) — empiler un autre séide = coût, bonus sur la source.
        const stackToMakeMatch = bodyPlain.match(
            /^Stack\s+(a\s+[\s\S]+?)\s+on a site you control\s+to make\s+([\s\S]+?)\.?$/i
        );
        if (stackToMakeMatch) {
            const filters = parseClassFilters(stackToMakeMatch[1]);
            if (filters.length === 0) return;

            const makeTargetRaw = stackToMakeMatch[2].trim();
            const title = (cardTitle || '').trim();
            const titleEsc = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const namedSelf = title
                ? new RegExp(`^${titleEsc}\\s+(.+)$`, 'i').exec(makeTargetRaw)
                : null;
            const makeRemainder = namedSelf
                ? namedSelf[1]
                : /^(?:him|her|it|this(?:\s+\w+)?)\s+(.+)$/i.exec(
                      makeTargetRaw
                  )?.[1];
            if (!makeRemainder) return;

            const expiresAtPhase = parseUntilExpiry(bodyPlain, marker.phase);
            const makeEffects = parseMakeEffectsFromRemainder(
                makeRemainder,
                'SELF',
                expiresAtPhase
            );
            if (!makeEffects || makeEffects.length === 0) return;

            const stackClause =
                `${marker.phase}: Stack ${stackToMakeMatch[1].trim()} on a site you control to make ${makeTargetRaw}.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [
                    {
                        type: 'STACK_ON_CONTROLLED_SITE',
                        target: [filters],
                    },
                    ...makeEffects,
                ],
                source: 'SELF',
                text: stackClause,
            });
            return;
        }

        // « Exert X to stack a besieger / a Sauron minion on a site you control. »
        const exertStackOtherMatch = bodyPlain.match(
            /^Exert\s+([\s\S]+?)\s+to\s+stack\s+(a\s+[\s\S]+?)\s+on a site you control\.?$/i
        );
        if (exertStackOtherMatch) {
            if (/\b(and|or)\b/i.test(exertStackOtherMatch[1])) return;
            const subject = parseExertSubject(
                exertStackOtherMatch[1],
                cardTitle,
                text
            );
            const filters = parseClassFilters(exertStackOtherMatch[2]);
            if (!subject || filters.length === 0) return;

            const stackClause = `${marker.phase}: Exert ${exertStackOtherMatch[1].trim()} to stack ${exertStackOtherMatch[2].trim()} on a site you control.`
                .replace(/<[^>]+>/g, '')
                .replace(/\s+/g, ' ')
                .replace(/\s+\./g, '.')
                .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode ? { mode: subject.mode } : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'STACK_ON_CONTROLLED_SITE',
                        target: [filters],
                    },
                ],
                source: subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: stackClause,
            });
            return;
        }

        // « Remove a threat to stack your Sauron minion on a site you control. »
        const threatStackOtherMatch = bodyPlain.match(
            /^Remove\s+(\d+|a|one)\s+threats?\s+to\s+stack\s+your\s+([\s\S]+?)\s+on a site you control\.?$/i
        );
        if (threatStackOtherMatch) {
            const rawCount = threatStackOtherMatch[1].toLowerCase();
            const threatCount =
                rawCount === 'a' || rawCount === 'one'
                    ? 1
                    : parseInt(rawCount, 10);
            const filters = parseClassFilters(threatStackOtherMatch[2]);
            if (
                !Number.isFinite(threatCount) ||
                threatCount < 1 ||
                filters.length === 0
            ) {
                return;
            }

            const stackClause =
                `${marker.phase}: Remove ${threatCount === 1 ? 'a' : threatCount} threat${threatCount > 1 ? 's' : ''} to stack your ${threatStackOtherMatch[2].trim()} on a site you control.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [{ removeThreats: threatCount }],
                effects: [
                    {
                        type: 'STACK_ON_CONTROLLED_SITE',
                        target: [filters],
                    },
                ],
                source: 'SELF',
                text: stackClause,
            });
            return;
        }

        // « Discard N cards from hand to stack a … on a site you control
        // (or discard 1 if that … is a besieger). » — Gorgoroth Garrison
        const discardStackOtherMatch = bodyPlain.match(
            /^Discard\s+(\d+|a|one|two)\s+cards?\s+from hand\s+to\s+stack\s+(a\s+[\s\S]+?)\s+on a site you control\s*\(\s*or discard\s+(\d+|a|one)\s+cards?\s+from hand if that\s+\w+\s+is a besieger\s*\)\.?$/i
        );
        if (discardStackOtherMatch) {
            const discardCount = parseBurdenWord(discardStackOtherMatch[1]);
            const filters = parseClassFilters(discardStackOtherMatch[2]);
            const reducedCount = parseBurdenWord(discardStackOtherMatch[3]);
            if (!discardCount || filters.length === 0 || !reducedCount) return;

            const stackClause =
                `${marker.phase}: Discard ${discardCount} card${discardCount > 1 ? 's' : ''} from hand to stack ${discardStackOtherMatch[2].trim()} on a site you control.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromHand: discardCount,
                        discardFromHandIfEffectHasKeyword: {
                            keyword: 'BESIEGER',
                            count: reducedCount,
                        },
                    },
                ],
                effects: [
                    {
                        type: 'STACK_ON_CONTROLLED_SITE',
                        target: [filters],
                    },
                ],
                source: 'SELF',
                text: stackClause,
            });
            return;
        }

        // « Discard N cards from hand to play a … stacked on a site you control. »
        // Optionnel : That … is fierce and strength +N until the regroup phase.
        // Optionnel : (discard 1 instead if that … is a besieger) — Sapper.
        // (Gorgoroth Officer / Sapper)
        const discardPlayStackedMatch = bodyPlain.match(
            /^Discard\s+(\d+|a|one|two)\s+cards?\s+from hand\s+to\s+play\s+(a\s+[\s\S]+?)\s+stacked on a site you control(?:\s*\(\s*discard\s+(\d+|a|one)\s+cards?\s+from hand instead if that\s+\w+\s+is a besieger\s*\))?\.(\s*That\s+\w+\s+is\s+fierce\s+and\s+strength\s*\+\s*(\d+)\s+until the regroup phase\.?)?$/i
        );
        if (discardPlayStackedMatch) {
            const discardCount = parseBurdenWord(discardPlayStackedMatch[1]);
            const filters = parseClassFilters(discardPlayStackedMatch[2]);
            if (!discardCount || filters.length === 0) return;

            const reducedCount = discardPlayStackedMatch[3]
                ? parseBurdenWord(discardPlayStackedMatch[3])
                : null;
            const strengthBonus = discardPlayStackedMatch[5]
                ? parseInt(discardPlayStackedMatch[5], 10)
                : null;
            const grantsFierce = Boolean(discardPlayStackedMatch[4]);

            const playEffect: Record<string, unknown> = {
                type: 'PLAY_FROM_STACK',
                target: [filters],
            };
            if (grantsFierce) {
                playEffect.grantsTempKeywords = [
                    { keyword: 'FIERCE', expiresAtPhase: 'REGROUP' },
                ];
            }
            if (
                strengthBonus != null &&
                Number.isFinite(strengthBonus) &&
                strengthBonus > 0
            ) {
                playEffect.grantsTempStats = [
                    {
                        stat: 'STRENGTH',
                        value: strengthBonus,
                        expiresAtPhase: 'REGROUP',
                    },
                ];
            }

            const cost: Record<string, unknown> = {
                discardFromHand: discardCount,
            };
            if (reducedCount) {
                cost.discardFromHandIfEffectHasKeyword = {
                    keyword: 'BESIEGER',
                    count: reducedCount,
                };
            }

            const playClause =
                `${marker.phase}: Discard ${discardCount} card${discardCount > 1 ? 's' : ''} from hand to play ${discardPlayStackedMatch[2].trim()} stacked on a site you control.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [cost],
                effects: [playEffect],
                source: 'SELF',
                text: playClause,
            });
            return;
        }

        // « Remove a threat to play a Sauron minion stacked on a site you control. »
        const threatPlayStackedMatch = bodyPlain.match(
            /^Remove\s+(\d+|a|one)\s+threats?\s+to\s+play\s+(a\s+[\s\S]+?)\s+stacked on a site you control\.?$/i
        );
        if (threatPlayStackedMatch) {
            const rawCount = threatPlayStackedMatch[1].toLowerCase();
            const threatCount =
                rawCount === 'a' || rawCount === 'one'
                    ? 1
                    : parseInt(rawCount, 10);
            const filters = parseClassFilters(threatPlayStackedMatch[2]);
            if (
                !Number.isFinite(threatCount) ||
                threatCount < 1 ||
                filters.length === 0
            ) {
                return;
            }

            const playClause =
                `${marker.phase}: Remove ${threatCount === 1 ? 'a' : threatCount} threat${threatCount > 1 ? 's' : ''} to play ${threatPlayStackedMatch[2].trim()} stacked on a site you control.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [{ removeThreats: threatCount }],
                effects: [
                    {
                        type: 'PLAY_FROM_STACK',
                        target: [filters],
                    },
                ],
                source: 'SELF',
                text: playClause,
            });
            return;
        }

        // « If stacked on a site you control, play this minion. Its/His twilight cost is -N. »
        const playFromStackMatch = bodyPlain.match(
            /^If stacked on a site you control,\s*play this minion\.?\s*(?:Its|His|Her) twilight cost is -(\d+)\.?$/i
        );
        if (playFromStackMatch) {
            const reduce = parseInt(playFromStackMatch[1], 10);
            if (!Number.isFinite(reduce) || reduce < 0) return;
            const playClause =
                `${marker.phase}: If stacked on a site you control, play this minion. Its twilight cost is -${reduce}.`
                    .replace(/\s+/g, ' ')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [
                    { type: 'PLAY_FROM_STACK', twilightReduce: reduce },
                ],
                source: 'SELF',
                requiresStackedOnControlledSite: true,
                text: playClause,
            });
            return;
        }

        // « If this minion is stacked on a site you control, discard him to make a … strength +N (or +M if you have initiative). »
        const discardStackedMakeMatch = bodyPlain.match(
            /^If this minion is stacked on a site you control,\s*discard (?:him|her|it|this)\s+to make\s+(a\s+[\s\S]+?)\.?$/i
        );
        if (discardStackedMakeMatch) {
            const makeRaw = discardStackedMakeMatch[1].trim();
            const initiativeMake = makeRaw.match(
                /^([\s\S]+?)\s+strength\s*\+\s*(\d+)\s*\(\s*or\s*\+\s*(\d+)\s+if you have initiative\s*\)$/i
            );
            const plainMake = makeRaw.match(
                /^([\s\S]+?)\s+strength\s*\+\s*(\d+)$/i
            );
            const makeParts = initiativeMake || plainMake;
            if (!makeParts) return;
            const filters = parseClassFilters(makeParts[1]);
            if (filters.length === 0) return;
            const base = parseInt(makeParts[2], 10);
            if (!Number.isFinite(base) || base === 0) return;
            const ifInit = initiativeMake
                ? parseInt(initiativeMake[3], 10)
                : undefined;
            if (
                ifInit != null &&
                (!Number.isFinite(ifInit) || ifInit === 0)
            ) {
                return;
            }

            const expiresAtPhase = parseUntilExpiry(bodyPlain, marker.phase);
            const effect: Record<string, unknown> = {
                type: 'ADD_TEMP_STAT',
                stat: 'STRENGTH',
                value: base,
                target: [filters],
                expiresAtPhase,
            };
            if (ifInit != null) effect.valueIfInitiative = ifInit;

            const clause =
                `${marker.phase}: If this minion is stacked on a site you control, discard him to make ${makeRaw}.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    },
                ],
                effects: [effect],
                source: 'SELF',
                text: clause,
                requiresStackedOnControlledSite: true,
            });
            return;
        }

        // « Discard a besieger to take control of a site. Discard this condition. »
        const discardBesiegerControlMatch = bodyPlain.match(
            /^Discard\s+(a\s+[\s\S]+?)\s+to take control of a site\.?\s*Discard this condition\.?$/i
        );
        if (discardBesiegerControlMatch) {
            const filters = parseClassFilters(discardBesiegerControlMatch[1]);
            if (filters.length === 0) return;
            const clause =
                `${marker.phase}: Discard ${discardBesiegerControlMatch[1].trim()} to take control of a site. Discard this condition.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [
                            {
                                count: 1,
                                target: [filters],
                                mode: 'DESIGNATION',
                            },
                        ],
                    },
                ],
                effects: [
                    { type: 'TAKE_CONTROL_SITE' },
                    { type: 'DISCARD', count: 1, target: 'SELF' },
                ],
                source: 'SELF',
                text: clause,
            });
            return;
        }

        const discardMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to discard\s+([\s\S]+)/i
        );
        if (discardMatch) {
            if (/\b(and|or)\b/i.test(discardMatch[1])) return;
            const discardSubject = parseExertSubject(
                discardMatch[1],
                cardTitle,
                text
            );
            if (!discardSubject) return;

            // Cantëa : « discard a weapon borne by a character he is skirmishing »
            const weaponBorne = stripAbilityMarkup(discardMatch[2])
                .replace(/\s+/g, ' ')
                .trim()
                .match(
                    /^a weapon borne by a character (?:he|she|it|they) (?:is|are) skirmishing\.?$/i
                );
            if (weaponBorne) {
                const discardClause =
                    `${marker.phase}: Exert ${discardMatch[1].trim()} to discard a weapon borne by a character he is skirmishing.`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .trim();
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            exert: [exertSelectorFromSubject(discardSubject)],
                        },
                    ],
                    effects: [
                        {
                            type: 'DISCARD',
                            count: 1,
                            target: [['WEAPON']],
                            borneBy: 'SKIRMISHING',
                        },
                    ],
                    source:
                        discardSubject.target === 'BEARER'
                            ? 'ATTACHMENT'
                            : 'SELF',
                    text: discardClause,
                });
                return;
            }

            // Enquëa : « discard a condition (or two … if you can spot 5 FP conditions) »
            const condOrTwo = stripAbilityMarkup(discardMatch[2])
                .replace(/\s+/g, ' ')
                .trim()
                .match(
                    /^a condition\s*\(\s*or two conditions? if you can spot (\d+)\s+Free Peoples player['\u2019]?s? conditions?\)\.?$/i
                );
            if (condOrTwo) {
                const spotMin = parseInt(condOrTwo[1], 10);
                if (!Number.isFinite(spotMin) || spotMin <= 0) return;
                const discardClause =
                    `${marker.phase}: Exert ${discardMatch[1].trim()} to discard a condition (or two conditions if you can spot ${spotMin} Free Peoples player's conditions).`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .trim();
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            exert: [exertSelectorFromSubject(discardSubject)],
                        },
                    ],
                    effects: [
                        {
                            type: 'DISCARD',
                            count: 1,
                            target: [['CONDITION']],
                            countIfSpot: {
                                target: [['FREE_PEOPLES', 'CONDITION']],
                                min: spotMin,
                                count: 2,
                            },
                        },
                    ],
                    source:
                        discardSubject.target === 'BEARER'
                            ? 'ATTACHMENT'
                            : 'SELF',
                    text: discardClause,
                });
                return;
            }

            if (isDiscardEveryAll(discardMatch[2])) {
                const discardClause =
                    `${marker.phase}: Exert ${discardMatch[1].trim()} to discard ${discardMatch[2]}`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .replace(/\s+\./g, '.')
                        .trim();
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            exert: [exertSelectorFromSubject(discardSubject)],
                        },
                    ],
                    effects: [
                        { type: 'DISCARD_ALL', target: [['CONDITION']] },
                    ],
                    source:
                        discardSubject.target === 'BEARER'
                            ? 'ATTACHMENT'
                            : 'SELF',
                    text: discardClause,
                });
                return;
            }

            const discardTarget = parseNounTarget(
                discardMatch[2],
                discardSubject.target,
                cardTitle
            );
            if (!discardTarget) return;
            if (
                effectTargetConflictsWithCost(
                    discardSubject.target,
                    discardTarget
                )
            ) {
                return;
            }

            const discardClause =
                `${marker.phase}: Exert ${discardMatch[1].trim()} to discard ${discardMatch[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [exertSelectorFromSubject(discardSubject)],
                    },
                ],
                effects: [
                    { type: 'DISCARD', count: 1, target: discardTarget },
                ],
                source:
                    discardSubject.target === 'BEARER'
                        ? 'ATTACHMENT'
                        : 'SELF',
                text: discardClause,
            });
            return;
        }

        // Spot X to add twilightN and exchange Y
        const spotTwilightExchangeMatch = body.match(
            /^Spot\s+([\s\S]+?)\s+to\s+add\s+<symbol>twilight(\d+)<\/symbol>\s+and\s+(exchange\s+[\s\S]+)/i
        );
        if (spotTwilightExchangeMatch) {
            if (/\b(and|or)\b/i.test(spotTwilightExchangeMatch[1])) return;
            const spotSubject = parseExertSubject(
                spotTwilightExchangeMatch[1],
                cardTitle,
                text
            );
            const twilight = parseInt(spotTwilightExchangeMatch[2], 10);
            const exchange = parseExchangeSiteEffect(
                spotTwilightExchangeMatch[3]
            );
            if (
                !spotSubject ||
                !exchange ||
                !Number.isFinite(twilight) ||
                twilight <= 0
            ) {
                return;
            }

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                                ...(spotSubject.excludeSource
                                    ? { excludeSource: true }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    { type: 'ADD_TWILIGHT', count: twilight },
                    exchange,
                ],
                source: 'SELF',
                text: stripAbilityMarkup(
                    `${marker.phase}: Spot ${spotTwilightExchangeMatch[1].trim()} to add twilight${twilight} and ${spotTwilightExchangeMatch[3]}`
                )
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim(),
            });
            return;
        }

        // Spot X to replace Y (events / special abilities)
        const spotReplaceMatch = body.match(
            /^Spot\s+([\s\S]+?)\s+to\s+(replace\s+[\s\S]+)/i
        );
        if (spotReplaceMatch) {
            if (/\b(and|or)\b/i.test(spotReplaceMatch[1])) return;
            const spotSubject = parseExertSubject(
                spotReplaceMatch[1],
                cardTitle,
                text
            );
            const effect = parseReplaceSiteEffect(spotReplaceMatch[2]);
            if (!spotSubject || !effect) return;

            const spotReplaceClause =
                `${marker.phase}: Spot ${spotReplaceMatch[1].trim()} to ${spotReplaceMatch[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                                ...(spotSubject.excludeSource
                                    ? { excludeSource: true }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [effect],
                source: 'SELF',
                text: spotReplaceClause,
            });
            return;
        }

        // Spot X and discard this (condition) to …
        const spotAndDiscardSelfMatch = body.match(
            /^Spot\s+([\s\S]+?)\s+and\s+discard\s+this(?:\s+(?:condition|possession|card))?\s+to\s+([\s\S]+)/i
        );
        if (spotAndDiscardSelfMatch) {
            if (/\b(and|or)\b/i.test(spotAndDiscardSelfMatch[1])) return;
            const spotSubject = parseExertSubject(
                spotAndDiscardSelfMatch[1],
                cardTitle,
                text
            );
            const effect =
                parseForceChooseMoveAgainEffect(spotAndDiscardSelfMatch[2]) ||
                parseTakeControlSiteEffect(spotAndDiscardSelfMatch[2]) ||
                parseLiberateSiteEffect(spotAndDiscardSelfMatch[2]) ||
                parseDiscardToEffect(spotAndDiscardSelfMatch[2], cardTitle);
            if (!spotSubject || !effect) return;
            if (
                spotSubject.target !== 'SELF' &&
                spotSubject.target !== 'BEARER' &&
                !Array.isArray(spotSubject.target)
            ) {
                return;
            }

            const clause =
                `${marker.phase}: Spot ${spotAndDiscardSelfMatch[1].trim()} and discard this condition to ${spotAndDiscardSelfMatch[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                                ...(spotSubject.excludeSource
                                    ? { excludeSource: true }
                                    : {}),
                            },
                        ],
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                    },
                ],
                effects: [effect],
                source: 'SELF',
                text: clause,
            });
            return;
        }

        // Spot X and exert Y to liberate / …
        const spotAndExertMatch = body.match(
            /^Spot\s+([\s\S]+?)\s+and\s+exert\s+([\s\S]+?)\s+to\s+([\s\S]+)/i
        );
        if (spotAndExertMatch) {
            if (/\b(and|or)\b/i.test(spotAndExertMatch[1])) return;
            if (/\b(and|or)\b/i.test(spotAndExertMatch[2])) return;
            const spotSubject = parseExertSubject(
                spotAndExertMatch[1],
                cardTitle,
                text
            );
            const exertSubject = parseExertSubject(
                spotAndExertMatch[2],
                cardTitle,
                text
            );
            const effect =
                parseLiberateSiteEffect(spotAndExertMatch[3]) ||
                parseTakeControlSiteEffect(spotAndExertMatch[3]) ||
                parseDiscardToEffect(spotAndExertMatch[3], cardTitle);
            if (!spotSubject || !exertSubject || !effect) return;

            const clause =
                `${marker.phase}: Spot ${spotAndExertMatch[1].trim()} and exert ${spotAndExertMatch[2].trim()} to ${spotAndExertMatch[3]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                                ...(spotSubject.excludeSource
                                    ? { excludeSource: true }
                                    : {}),
                            },
                        ],
                        exert: [
                            {
                                count: exertSubject.count,
                                target: exertSubject.target,
                                ...(exertSubject.mode
                                    ? { mode: exertSubject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [effect],
                source:
                    exertSubject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: clause,
            });
            return;
        }

        // Discard this and exert X to liberate / …
        const discardSelfAndExertMatch = body.match(
            /^Discard\s+this(?:\s+(?:condition|possession|card))?\s+and\s+exert\s+([\s\S]+?)\s+to\s+([\s\S]+)/i
        );
        if (discardSelfAndExertMatch) {
            if (/\b(and|or)\b/i.test(discardSelfAndExertMatch[1])) return;
            const exertSubject = parseExertSubject(
                discardSelfAndExertMatch[1],
                cardTitle,
                text
            );
            const effect =
                parseLiberateSiteEffect(discardSelfAndExertMatch[2]) ||
                parseTakeControlSiteEffect(discardSelfAndExertMatch[2]) ||
                parseDiscardToEffect(discardSelfAndExertMatch[2], cardTitle);
            if (!exertSubject || !effect) return;

            const clause =
                `${marker.phase}: Discard this and exert ${discardSelfAndExertMatch[1].trim()} to ${discardSelfAndExertMatch[2]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [{ count: 1, target: 'SELF' }],
                        exert: [
                            {
                                count: exertSubject.count,
                                target: exertSubject.target,
                                ...(exertSubject.mode
                                    ? { mode: exertSubject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [effect],
                source: 'SELF',
                text: clause,
            });
            return;
        }

        // Exert X or spot Y to transfer this condition … to a minion.
        // (Second Level / First Level…) — deux bulles (exert OU spot).
        const exertOrSpotTransfer = bodyPlain.match(
            /^Exert\s+([\s\S]+?)\s+or spot\s+([\s\S]+?)\s+to transfer this condition from your support area to a minion\.?$/i
        );
        if (exertOrSpotTransfer) {
            const exertSubject = parseExertSubject(
                exertOrSpotTransfer[1].trim(),
                cardTitle,
                text
            );
            const spotSubject = parseExertSubject(
                exertOrSpotTransfer[2].trim(),
                cardTitle,
                text
            );
            if (exertSubject && spotSubject) {
                const transferEffect = {
                    type: 'TRANSFER_SELF',
                    from: ['SUPPORT'],
                    attachTo: 'TARGET',
                    attachTarget: [['MINION']],
                };
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            exert: [exertSelectorFromSubject(exertSubject)],
                        },
                    ],
                    effects: [transferEffect],
                    source: 'SELF',
                    text: `${marker.phase}: Exert ${stripAbilityMarkup(exertOrSpotTransfer[1]).trim()} to transfer this condition from your support area to a minion.`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .trim(),
                });
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            // Spot = condition d’existence, pas une désignation.
                            spot: [
                                {
                                    count: spotSubject.count,
                                    target: spotSubject.target,
                                },
                            ],
                        },
                    ],
                    effects: [transferEffect],
                    source: 'SELF',
                    text: `${marker.phase}: Spot ${stripAbilityMarkup(exertOrSpotTransfer[2]).trim()} to transfer this condition from your support area to a minion.`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .trim(),
                });
                return;
            }
        }

        // Spot X to heal a Y [twice]. (Hard Choice…)
        const spotHealMatch = bodyPlain.match(
            /^Spot\s+([\s\S]+?)\s+to heal\s+(?:a|an)\s+([\s\S]+?)(?:\s+(twice))?\.?$/i
        );
        if (spotHealMatch) {
            if (/\b(and|or)\b/i.test(spotHealMatch[1])) return;
            const spotSubject = parseExertSubject(
                spotHealMatch[1].trim(),
                cardTitle,
                text
            );
            if (!spotSubject) return;
            const healFilters = parseClassFilters(spotHealMatch[2].trim());
            if (healFilters.length === 0) return;
            const healCount = spotHealMatch[3] ? 2 : 1;
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'HEAL',
                        count: healCount,
                        target: [healFilters],
                    },
                ],
                source: 'SELF',
                text: `${marker.phase}: Spot ${spotHealMatch[1].trim()} to heal a ${stripAbilityMarkup(spotHealMatch[2]).trim()}${healCount > 1 ? ' twice' : ''}.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        // Exert X to play a companion who has the Y signet. Twilight cost −N.
        // (Gandalf 1P364…)
        const exertPlaySignetMatch = bodyPlain.match(
            /^Exert\s+([\s\S]+?)\s+to play\s+(?:a|an)\s+([\s\S]+?)\s*\.\s*The twilight cost of that companion is\s*-\s*(\d+)\.?$/i
        );
        if (exertPlaySignetMatch) {
            if (/\b(and|or)\b/i.test(exertPlaySignetMatch[1])) return;
            const subject = parseExertSubject(
                exertPlaySignetMatch[1].trim(),
                cardTitle,
                text
            );
            if (!subject) return;
            const playFilters = parseClassFilters(
                exertPlaySignetMatch[2].trim()
            );
            if (playFilters.length === 0) return;
            if (!playFilters.includes('COMPANION')) return;
            const reduce = parseInt(exertPlaySignetMatch[3], 10);
            if (!Number.isFinite(reduce) || reduce <= 0) return;
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode
                                    ? { mode: subject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'PLAY_FROM_HAND',
                        target: [playFilters],
                        twilightReduce: reduce,
                    },
                ],
                source: 'SELF',
                text: `${marker.phase}: Exert ${exertPlaySignetMatch[1].trim()} to play a ${stripAbilityMarkup(exertPlaySignetMatch[2]).trim()}. The twilight cost of that companion is -${reduce}.`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .trim(),
            });
            return;
        }

        // Spot X to discard Y [. FP may add twilightN|N burdens to prevent]
        // (Trample : mounted raider Man ; Acharné Face au Désespoir…)
        const spotDiscardMatch = body.match(
            /^Spot\s+([\s\S]+?)\s+to discard\s+([\s\S]+)/i
        );
        if (spotDiscardMatch) {
            if (/\band\b/i.test(spotDiscardMatch[1])) return;
            const mountedSpot = parseMountedSpotSubject(spotDiscardMatch[1]);
            const spotSubject =
                mountedSpot ||
                parseExertSubject(spotDiscardMatch[1], cardTitle, text);
            if (!spotSubject) return;
            if (
                /\bor\b/i.test(spotDiscardMatch[1]) &&
                !(
                    Array.isArray(spotSubject.target) &&
                    spotSubject.target.length >= 2
                )
            ) {
                return;
            }

            const discardChunk = spotDiscardMatch[2];
            const discardSentence = discardChunk.split(/\./)[0] || '';
            const leftoverAfterDot = discardChunk
                .slice(discardSentence.length)
                .replace(/^\./, '')
                .trim();
            if (!isOnlyFpPreventClause(leftoverAfterDot)) return;

            const discardParsed = parseCountedDiscardTarget(
                discardSentence,
                cardTitle
            );
            if (!discardParsed) return;

            const fpMayPrevent =
                parseFpMayPrevent(leftoverAfterDot) || undefined;

            const spotDiscardClause =
                `${marker.phase}: Spot ${spotDiscardMatch[1].trim()} to discard ${discardSentence.trim()}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            // Spot = condition (existence), pas une désignation à cliquer.
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                                ...('bearing' in spotSubject &&
                                spotSubject.bearing
                                    ? { bearing: spotSubject.bearing }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'DISCARD',
                        count: discardParsed.count,
                        target: discardParsed.target,
                        ...(discardParsed.excludeRingBearer
                            ? { excludeRingBearer: true }
                            : {}),
                        ...(fpMayPrevent ? { fpMayPrevent } : {}),
                    },
                ],
                source: 'SELF',
                text: spotDiscardClause,
            });
            return;
        }

        // Spot X to make Y strength +N [and Damage +1] (Still Sharp…)
        // « Spot Saruman or an isengard Man… » (Men Will Fall) : OR via parseExertSubject.
        const spotMakeMatch = body.match(
            /^Spot\s+([\s\S]+?)\s+to make\s+([\s\S]+)/i
        );
        if (spotMakeMatch) {
            if (/\band\b/i.test(spotMakeMatch[1])) return;
            const spotSubject = parseExertSubject(
                spotMakeMatch[1],
                cardTitle,
                text
            );
            if (!spotSubject) return;
            if (
                /\bor\b/i.test(spotMakeMatch[1]) &&
                !(
                    Array.isArray(spotSubject.target) &&
                    spotSubject.target.length >= 2
                )
            ) {
                return;
            }
            let effectText = spotMakeMatch[2].trim();
            const effectPlain = effectText
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            if (
                /\b(for each|skirmishing|from|reveal|stack|play|discard|cancel|prevent|draw|wound|heal|except)\b/i.test(
                    effectPlain
                )
            ) {
                return;
            }
            const expiresAtPhase = parseUntilExpiry(effectText, marker.phase);
            const parsedMake = parseMakeTargetAndEffects(
                effectText,
                'SELF',
                expiresAtPhase
            );
            if (
                !parsedMake ||
                parsedMake.effects.length === 0 ||
                !parsedMake.effects.every(
                    (e) =>
                        e.type === 'ADD_TEMP_STAT' ||
                        e.type === 'ADD_TEMP_KEYWORD'
                )
            ) {
                return;
            }
            // Cible classe uniquement (pas SELF / BEARER / named-only fragile).
            if (!Array.isArray(parsedMake.target)) return;

            const spotMakeClause =
                `${marker.phase}: Spot ${spotMakeMatch[1].trim()} to make ${effectText}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            // Spot multi-branche (Saruman or an isengard Man) = condition
            // d’existence, pas une désignation.
            const spotIsOrBranches =
                Array.isArray(spotSubject.target) &&
                spotSubject.target.length >= 2;
            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                                ...(!spotIsOrBranches && spotSubject.mode
                                    ? { mode: spotSubject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: parsedMake.effects,
                source: 'SELF',
                text: spotMakeClause,
            });
            return;
        }

        // Spot X to exhaust Name [. FP may add N burdens to prevent this]
        const spotExhaustMatch = body.match(
            /^Spot\s+([\s\S]+?)\s+to exhaust\s+([\s\S]+)/i
        );
        if (spotExhaustMatch) {
            if (/\b(and|or)\b/i.test(spotExhaustMatch[1])) return;
            const spotSubject = parseExertSubject(
                spotExhaustMatch[1],
                cardTitle,
                text
            );
            if (!spotSubject) return;

            const exhaustChunk = spotExhaustMatch[2];
            const exhaustSentence = exhaustChunk.split(/\./)[0] || '';
            const leftoverAfterDot = exhaustChunk
                .slice(exhaustSentence.length)
                .replace(/^\./, '')
                .trim();
            if (!isOnlyFpPreventClause(leftoverAfterDot)) return;

            const exhaustTarget = parseNounTarget(
                exhaustSentence,
                [['']],
                cardTitle
            );
            if (!exhaustTarget || !Array.isArray(exhaustTarget)) return;

            const fpMayPrevent =
                parseFpMayPrevent(leftoverAfterDot) || undefined;

            const spotExhaustClause =
                `${marker.phase}: Spot ${spotExhaustMatch[1].trim()} to exhaust ${exhaustSentence.trim()}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                                ...(spotSubject.mode
                                    ? { mode: spotSubject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'EXHAUST',
                        target: exhaustTarget,
                        ...(fpMayPrevent ? { fpMayPrevent } : {}),
                    },
                ],
                source: 'SELF',
                text: spotExhaustClause,
            });
            return;
        }

        const discardAndSpotMatch = body.match(
            /^Discard\s+([\s\S]+?)\s+and\s+spot\s+([\s\S]+?)\s+to\s+([\s\S]+)/i
        );
        if (discardAndSpotMatch) {
            const discardTarget = parseNounTarget(
                discardAndSpotMatch[1],
                [['']],
                cardTitle
            );
            const spotSubject = parseExertSubject(
                discardAndSpotMatch[2],
                cardTitle,
                text
            );
            const effect = parseCountFromSpotEffect(discardAndSpotMatch[3]);
            if (
                !discardTarget ||
                !spotSubject ||
                !Array.isArray(spotSubject.target) ||
                !effect
            ) {
                return;
            }

            const discardAndSpotClause =
                `${marker.phase}: Discard ${discardAndSpotMatch[1].trim()} and spot ${discardAndSpotMatch[2].trim()} to ${discardAndSpotMatch[3]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            const discardCost =
                discardTarget === 'SELF' || discardTarget === 'BEARER'
                    ? { count: 1, target: discardTarget }
                    : Array.isArray(discardTarget)
                      ? {
                            count: 1,
                            target: discardTarget,
                            mode: 'DESIGNATION' as const,
                        }
                      : null;
            if (!discardCost) return;

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        discardFromPlay: [discardCost],
                        spot: [
                            {
                                count: spotSubject.count,
                                target: spotSubject.target,
                            },
                        ],
                    },
                ],
                effects: [effect],
                source: 'SELF',
                text: discardAndSpotClause,
            });
            return;
        }

        // « If you have initiative, discard N cards from hand to make the
        // site number of a minion +2 until the regroup phase. »
        // (Gondorian Merchant…)
        const initiativeDiscardSiteNumber = bodyPlain.match(
            /^If you have initiative,\s*discard\s+(\d+|a|one|two|three)\s+cards?\s+from hand\s+to make the site number of\s+((?:a|an)\s+[\s\S]+?)\s*([+\-–−]\d+)\s+until the regroup phase\.?/i
        );
        if (initiativeDiscardSiteNumber) {
            const discardCount = parseBurdenWord(
                initiativeDiscardSiteNumber[1]
            );
            const filters = parseClassFilters(
                initiativeDiscardSiteNumber[2]
            );
            const value = parseInt(
                initiativeDiscardSiteNumber[3].replace(/[–−]/g, '-'),
                10
            );
            if (
                discardCount &&
                filters.length > 0 &&
                Number.isFinite(value) &&
                value !== 0
            ) {
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    requiresInitiative: true,
                    cost: [{ discardFromHand: discardCount }],
                    effects: [
                        {
                            type: 'ADD_TEMP_SITE_NUMBER',
                            target: [filters],
                            value,
                            expiresAtPhase: 'REGROUP',
                        },
                    ],
                    source: 'SELF',
                    text: `${marker.phase}: If you have initiative, discard ${discardCount} card${discardCount > 1 ? 's' : ''} from hand to make the site number of ${stripAbilityMarkup(initiativeDiscardSiteNumber[2]).trim()} ${value > 0 ? '+' : ''}${value} until the regroup phase.`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .replace(/\s+\./g, '.')
                        .trim(),
                });
                return;
            }
        }

        // « Discard N cards from hand to exhaust a minion. » (Ranger of Osgiliath)
        const discardHandExhaust = bodyPlain.match(
            /^Discard\s+(\d+|a|one|two|three)\s+cards?\s+from hand\s+to exhaust\s+((?:a|an)\s+.+)$/i
        );
        if (discardHandExhaust) {
            const discardCount = parseBurdenWord(discardHandExhaust[1]);
            const exhaustRaw = discardHandExhaust[2]
                .replace(/\.$/, '')
                .trim();
            const exhaustTarget = parseNounTarget(
                exhaustRaw,
                [['']],
                cardTitle
            );
            if (discardCount && Array.isArray(exhaustTarget)) {
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [{ discardFromHand: discardCount }],
                    effects: [
                        {
                            type: 'EXHAUST',
                            target: exhaustTarget,
                        },
                    ],
                    source: 'SELF',
                    text: `${marker.phase}: Discard ${discardCount} card${discardCount > 1 ? 's' : ''} from hand to exhaust ${exhaustRaw}`
                        .replace(/<[^>]+>/g, '')
                        .replace(/\s+/g, ' ')
                        .replace(/\s+\./g, '.')
                        .trim(),
                });
                return;
            }
        }

        // « Discard N cards from hand to make a Nazgûl strength +3. »
        const discardHandMake = bodyPlain.match(
            /^Discard\s+(\d+|a|one|two|three)\s+cards?\s+from hand\s+to make\s+((?:a|an)\s+.+)$/i
        );
        if (discardHandMake) {
            const discardCount = parseBurdenWord(discardHandMake[1]);
            const effectText = discardHandMake[2].trim();
            if (
                discardCount &&
                !/\bfor each\b/i.test(effectText)
            ) {
                const expiresAtPhase = parseUntilExpiry(
                    effectText,
                    marker.phase
                );
                const parsedMake = parseMakeTargetAndEffects(
                    effectText,
                    [['']],
                    expiresAtPhase
                );
                if (
                    parsedMake &&
                    Array.isArray(parsedMake.target) &&
                    parsedMake.effects.length > 0 &&
                    parsedMake.effects.every(
                        (e) =>
                            e.type === 'ADD_TEMP_STAT' ||
                            e.type === 'ADD_TEMP_KEYWORD'
                    )
                ) {
                    abilities.push({
                        id: `${cardId || 'ability'}:${abilities.length}`,
                        phases,
                        cost: [{ discardFromHand: discardCount }],
                        effects: parsedMake.effects,
                        source: 'SELF',
                        text: `${marker.phase}: Discard ${discardCount} card${discardCount > 1 ? 's' : ''} from hand to make ${effectText}`
                            .replace(/<[^>]+>/g, '')
                            .replace(/\s+/g, ' ')
                            .replace(/\s+\./g, '.')
                            .trim(),
                    });
                    return;
                }
            }
        }

        const discardToMatch = body.match(
            /^Discard\s+([\s\S]+?)\s+to\s+([\s\S]+)/i
        );
        if (discardToMatch) {
            const discardRaw = discardToMatch[1];
            const isAnother = /^another\b/i.test(
                stripAbilityMarkup(discardRaw).trim()
            );
            let effectRemainder = discardToMatch[2].trim();
            // « … Discard this condition. » en fin de clause (Long-stemmed Pipe…)
            const discardSelfTail =
                /\.\s*Discard this(?:\s+(?:condition|possession|card))?\s*\.?$/i;
            const alsoDiscardSelf = discardSelfTail.test(effectRemainder);
            if (alsoDiscardSelf) {
                effectRemainder = effectRemainder
                    .replace(discardSelfTail, '')
                    .trim();
            }
            const discardTarget = parseNounTarget(
                discardRaw,
                [['']],
                cardTitle
            );
            const effect = parseDiscardToEffect(
                effectRemainder,
                cardTitle
            );
            if (!discardTarget || !effect) return;

            const discardToClause =
                `${marker.phase}: Discard ${discardRaw.trim()} to ${effectRemainder}${alsoDiscardSelf ? '. Discard this condition' : ''}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            const discardCost =
                discardTarget === 'SELF' || discardTarget === 'BEARER'
                    ? { count: 1, target: discardTarget }
                    : {
                          count: 1,
                          target: discardTarget,
                          mode: 'DESIGNATION' as const,
                          ...(isAnother ? { excludeSource: true } : {}),
                      };

            const effects: Record<string, unknown>[] = [effect];
            if (alsoDiscardSelf) {
                effects.push({
                    type: 'DISCARD',
                    count: 1,
                    target: 'SELF',
                });
            }

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [{ discardFromPlay: [discardCost] }],
                effects,
                source: 'SELF',
                text: discardToClause,
            });
            return;
        }

        const discardBareMatch = body.match(/^Discard\s+([\s\S]+)/i);
        if (discardBareMatch) {
            const discardTarget = parseNounTarget(
                discardBareMatch[1],
                [['']],
                cardTitle
            );
            if (!discardTarget || !Array.isArray(discardTarget)) return;

            const discardBareClause =
                `${marker.phase}: Discard ${discardBareMatch[1]}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [],
                effects: [
                    { type: 'DISCARD', count: 1, target: discardTarget },
                ],
                source: 'SELF',
                text: discardBareClause,
            });
            return;
        }

        // Hobbit Intuition : At sites A to B, cancel… At any other site, make… +N.
        const siteRangeCancelOrMake = body.match(
            /^At sites\s+(\d+)\s+to\s+(\d+),\s*cancel a skirmish involving\s+([^.]+)\.\s*At any other site,\s*make\s+((?:a|an)\s+[^.]+?)\s+strength\s*\+(\d+)\.?/i
        );
        if (siteRangeCancelOrMake) {
            const from = parseInt(siteRangeCancelOrMake[1], 10);
            const to = parseInt(siteRangeCancelOrMake[2], 10);
            const involving = parseCancelInvolving(
                siteRangeCancelOrMake[3],
                [['']],
                cardTitle
            );
            const makeFilters = parseClassFilters(
                siteRangeCancelOrMake[4].replace(/^(a|an)\s+/i, '')
            );
            const buff = parseInt(siteRangeCancelOrMake[5], 10);
            if (
                involving &&
                makeFilters.length > 0 &&
                Number.isFinite(from) &&
                Number.isFinite(to) &&
                from >= 1 &&
                to <= 9 &&
                from <= to &&
                Number.isFinite(buff) &&
                buff > 0
            ) {
                const expiresAtPhase = parseUntilExpiry(
                    `until the ${marker.phase} phase`,
                    marker.phase
                );
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [],
                    requiresAtSiteNumberAtMost: to,
                    effects: [
                        {
                            type: 'CANCEL_SKIRMISH',
                            involving,
                        },
                    ],
                    source: 'SELF',
                    text: `${marker.phase}: At sites ${from} to ${to}, cancel a skirmish involving ${stripAbilityMarkup(siteRangeCancelOrMake[3]).trim()}.`,
                });
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [],
                    requiresAtSiteNumberAtLeast: to + 1,
                    effects: [
                        {
                            type: 'ADD_TEMP_STAT',
                            stat: 'STRENGTH',
                            value: buff,
                            target: [makeFilters],
                            expiresAtPhase,
                        },
                    ],
                    source: 'SELF',
                    text: `${marker.phase}: At any other site, make ${stripAbilityMarkup(siteRangeCancelOrMake[4]).trim()} strength +${buff}.`,
                });
            }
            return;
        }

        // Salt : If bearer is an unbound Hobbit, discard this to prevent
        // him/her from being overwhelmed unless strength is tripled.
        const discardPreventOverwhelmBearer = body.match(
            /^If bearer is ((?:a|an)\s+[\s\S]+?),\s*discard this(?:\s+(?:condition|possession|card))?(?:\s+from play)?\s+to prevent (?:him or her|him|her|bearer|it)\s+from being overwhelmed unless (?:his or her|his|her|its|their)\s+strength is tripled\.?/i
        );
        if (discardPreventOverwhelmBearer) {
            const filters = parseClassFilters(
                discardPreventOverwhelmBearer[1].replace(/^(a|an)\s+/i, '')
            );
            if (filters.length > 0) {
                const expiresAtPhase = parseUntilExpiry(
                    `until the ${marker.phase} phase`,
                    marker.phase
                );
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            discardFromPlay: [
                                { count: 1, target: 'SELF' },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'SET_OVERWHELM_FACTOR',
                            target: 'BEARER',
                            factor: 3,
                            expiresAtPhase,
                        },
                    ],
                    source: 'ATTACHMENT',
                    requiresBearerFilters: [filters],
                    text: `${marker.phase}: If bearer is ${stripAbilityMarkup(discardPreventOverwhelmBearer[1]).trim()}, discard this to prevent bearer from being overwhelmed unless strength is tripled.`,
                });
            }
            return;
        }

        // Everyone Knows : Prevent an unbound Hobbit from being overwhelmed
        // unless … tripled. Discard this condition.
        const preventOverwhelm = body.match(
            /^Prevent\s+((?:a|an)\s+[\s\S]+?)\s+from being overwhelmed unless (?:his or her|his|her|its|their)\s+strength is tripled\.\s*Discard this(?:\s+(?:condition|possession|card))?\.?/i
        );
        if (preventOverwhelm) {
            const filters = parseClassFilters(
                preventOverwhelm[1].replace(/^(a|an)\s+/i, '')
            );
            if (filters.length > 0) {
                const expiresAtPhase = parseUntilExpiry(
                    `until the ${marker.phase} phase`,
                    marker.phase
                );
                abilities.push({
                    id: `${cardId || 'ability'}:${abilities.length}`,
                    phases,
                    cost: [
                        {
                            discardFromPlay: [
                                { count: 1, target: 'SELF' },
                            ],
                        },
                    ],
                    effects: [
                        {
                            type: 'SET_OVERWHELM_FACTOR',
                            target: [filters],
                            factor: 3,
                            expiresAtPhase,
                        },
                    ],
                    source: 'SELF',
                    text: `${marker.phase}: Prevent ${stripAbilityMarkup(preventOverwhelm[1]).trim()} from being overwhelmed unless strength is tripled. Discard this condition.`,
                });
            }
            return;
        }

        // Filibert : cancel a fierce skirmish involving that Hobbit.
        const cancelSkirmishMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to cancel a\s+(fierce\s+)?skirmish involving\s+([\s\S]+)/i
        );
        if (cancelSkirmishMatch) {
            if (/\b(and|or)\b/i.test(cancelSkirmishMatch[1])) return;
            const subject = parseExertSubject(
                cancelSkirmishMatch[1],
                cardTitle,
                text
            );
            if (!subject) return;

            const requiresFierce = Boolean(cancelSkirmishMatch[2]);
            const involvingChunk = cancelSkirmishMatch[3];
            const involvingSentence = involvingChunk.split(/\./)[0] || '';
            const leftoverAfterDot = involvingChunk
                .slice(involvingSentence.length)
                .replace(/^\./, '')
                .trim();
            if (!isOnlyShadowPreventClause(leftoverAfterDot)) return;

            const involvingPlain = stripAbilityMarkup(involvingSentence)
                .replace(/[.\s]+$/, '')
                .trim();
            let involving: 'SELF' | 'BEARER' | 'COST_TARGET' | string[][] | null =
                null;
            if (
                /^that\b/i.test(involvingPlain) &&
                Array.isArray(subject.target)
            ) {
                involving = 'COST_TARGET';
            } else {
                involving = parseCancelInvolving(
                    involvingSentence,
                    subject.target,
                    cardTitle
                );
            }
            if (!involving) return;

            const shadowMayPrevent =
                parseShadowMayPrevent(leftoverAfterDot) || undefined;

            const cancelClause =
                `${marker.phase}: Exert ${cancelSkirmishMatch[1].trim()} to cancel a${requiresFierce ? ' fierce' : ''} skirmish involving ${involvingSentence.trim()}`
                    .replace(/<[^>]+>/g, '')
                    .replace(/\s+/g, ' ')
                    .replace(/\s+\./g, '.')
                    .trim();

            abilities.push({
                id: `${cardId || 'ability'}:${abilities.length}`,
                phases,
                cost: [
                    {
                        exert: [
                            {
                                count: subject.count,
                                target: subject.target,
                                ...(subject.mode
                                    ? { mode: subject.mode }
                                    : {}),
                            },
                        ],
                    },
                ],
                effects: [
                    {
                        type: 'CANCEL_SKIRMISH',
                        involving,
                        ...(requiresFierce ? { requiresFierce: true } : {}),
                        ...(shadowMayPrevent
                            ? { shadowMayPrevent }
                            : {}),
                    },
                ],
                source:
                    subject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF',
                text: cancelClause,
            });
            return;
        }

        const woundMatch = body.match(
            /^Exert\s+([\s\S]+?)\s+to wound\s+([\s\S]+)/i
        );
        if (!woundMatch) return;
        if (/\b(and|or)\b/i.test(woundMatch[1])) return;

        const woundSubject = parseExertSubject(woundMatch[1], cardTitle, text);
        if (!woundSubject) return;

        const woundClauseRaw = woundMatch[2]
            .split(';')[0]
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\.$/, '');
        const woundClause = woundClauseRaw
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const woundTimesMatch = woundClause.match(
            /\s+(once|twice|(?:\d+)\s+times?)$/i
        );
        const woundClauseBase = woundTimesMatch
            ? woundClause.slice(0, woundTimesMatch.index).trim()
            : woundClause;
        const woundClauseRawBase = woundTimesMatch
            ? woundClauseRaw.replace(/\s+(once|twice|(?:\d+)\s+times?)$/i, '')
            : woundClauseRaw;
        let woundCount = 1;
        if (woundTimesMatch) {
            const timesRaw = woundTimesMatch[1].toLowerCase();
            if (timesRaw === 'once') woundCount = 1;
            else if (timesRaw === 'twice') woundCount = 2;
            else {
                const n = parseInt(timesRaw, 10);
                if (!Number.isFinite(n) || n < 1) return;
                woundCount = n;
            }
        }

        const skirmishingWound =
            /^(?:a|an) character(?: that)? (?:he or she|he|she|it|this \w+|bearer) is skirmishing$/i.test(
                woundClauseBase
            );

        // « an Orc or Uruk-hai he is skirmishing » / « an Orc he or she is… »
        const skirmishingClassMatch = woundClauseRawBase.match(
            /^(?:a|an)\s+([\s\S]+?)\s+(?:he or she|he|she|it|this \w+|bearer) is skirmishing$/i
        );

        let woundTarget: 'SELF' | 'BEARER' | 'SKIRMISHING' | string[][] | null =
            null;
        let skirmishMatch: string[][] | undefined;
        let woundAll = false;
        let woundInvolvingCostTarget = false;
        if (skirmishingWound) {
            woundTarget = 'SKIRMISHING';
        } else if (skirmishingClassMatch) {
            const classRaw = skirmishingClassMatch[1].trim();
            const classPlain = classRaw
                .replace(/<[^>]+>/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            // « character » déjà couvert ; refuse conditions / bearing…
            if (
                /^character$/i.test(classPlain) ||
                /\b(if|that|who|whose|bearing|with|from|except)\b/i.test(
                    classPlain
                )
            ) {
                return;
            }
            const withArticle = /^(a|an)\s+/i.test(classRaw)
                ? classRaw
                : `a ${classRaw}`;
            const dnf =
                parseArticleOrFilters(withArticle) ||
                (() => {
                    const filters = parseClassFilters(classRaw);
                    return filters.length > 0 ? [filters] : null;
                })();
            if (!dnf) return;
            woundTarget = 'SKIRMISHING';
            skirmishMatch = dnf;
        } else {
            // « every / all / each minion » (À leurs Trousses…).
            const woundEvery = woundClauseBase.match(
                /^(every|all|each)\s+(.+)$/i
            );
            if (woundEvery) {
                const woundFilters = parseClassFilters(woundEvery[2]);
                if (woundFilters.length === 0) return;
                woundTarget = [woundFilters];
                woundAll = true;
            } else {
                const woundArticle = woundClauseBase.match(
                    /^(a|an|the)\s+(.+)$/i
                );
                if (!woundArticle) return;
                const woundFilters = parseClassFilters(woundArticle[2]);
                if (woundFilters.length === 0) return;
                woundTarget = [woundFilters];
            }
        }

        // Événement / capacité : « affaiblir un X pour blesser … qu’il combat »
        // → adversaires de la cible du coût, pas de la source.
        if (
            woundTarget === 'SKIRMISHING' &&
            (woundSubject.mode === 'DESIGNATION' ||
                Array.isArray(woundSubject.target))
        ) {
            woundInvolvingCostTarget = true;
            woundTarget = [['CHARACTER']];
        }

        const omitFromArcheryTotal =
            /does not add to the fellowship archery total/i.test(body);
        const woundSource =
            woundSubject.target === 'BEARER' ? 'ATTACHMENT' : 'SELF';
        const woundText = `${marker.phase}: Exert ${woundMatch[1].trim()} to wound ${woundMatch[2]}`
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .replace(/\s+\./g, '.')
            .trim();

        abilities.push({
            id: `${cardId || 'ability'}:${abilities.length}`,
            phases,
            cost: [
                {
                    exert: [
                        {
                            count: woundSubject.count,
                            target: woundSubject.target,
                            ...(woundSubject.mode
                                ? { mode: woundSubject.mode }
                                : {}),
                        },
                    ],
                },
            ],
            effects: [
                woundInvolvingCostTarget
                    ? {
                          type: 'WOUND',
                          count: woundCount,
                          target: woundTarget,
                          involving: 'COST_TARGET',
                          ...(skirmishMatch ? { match: skirmishMatch } : {}),
                      }
                    : {
                          type: 'WOUND',
                          count: woundCount,
                          target: woundTarget,
                          ...(woundAll ? { all: true } : {}),
                          ...(skirmishMatch ? { match: skirmishMatch } : {}),
                      },
            ],
            source: woundSource,
            text: woundText,
            ...(omitFromArcheryTotal ? { omitFromArcheryTotal: true } : {}),
        });
        } finally {
            if (requiresUnassigned) {
                for (
                    let i = abilitiesBeforeMarker;
                    i < abilities.length;
                    i++
                ) {
                    abilities[i] = {
                        ...abilities[i],
                        requiresUnassigned: true,
                    };
                }
            }
        }
    });

    parseWhenPlayedAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhenPlayedMayPlayNextSiteAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhenPlayedMayExertCompanionAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseBearerIsKeywordAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parsePhaseAtSiteExertPlayNextSiteAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseSkirmishAtSiteExertExertSkirmishingAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseCurrentSiteGainsKeywordAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseCultureTokenAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachVitalityOverStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseEachWoundsResistanceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseFpCultureOverStrengthAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileBearerInRegionMusterAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseResponsePlayDiscardHealEachAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseDiscardSelfMakePerTrueConditionAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseDiscardSelfIfFellowshipMovedAtMostOnceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseStartOfSkirmishInvolvingAndWoundedDrawAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseResponsePlayEventPlaceOnDeckAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseManeuverLoseLurkerAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseForEachStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseSpotOrMakeStrengthEventAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeYouPlayAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeYouPlaySpotMinionFierceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeNamedPlayedAddThreatsAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeWinsRemoveBurdenAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeWinsHealAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeWinsEachOtherStrengthAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhenPlayedEachStrengthUntilRegroupAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeMovesExertReturnToHandAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhenFpAssignsToExertAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseCompanionKilledHealAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseKilledInSkirmishMakeSelfStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseEachTimeWinsMakeSelfOrBearerStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhenAssignedToExhaustedCompanionFierceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhenAssignedExertCompanionAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseRegroupDiscardOrExertIfNextSiteReturnAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhenAssignedNotAtSiteRemoveTwilightOrDiscardAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhenPlayedExertSelfFierceUntilRegroupAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseToAssignFpMustMakeStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseDiscardSelfDiscardMinionsSkirmishingThenDeadPileAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parsePlayFromHandDespiteDeadPileAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseAddThreatOrDiscardSelfThenChooseAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseAddBurdenPlayNamedFromDiscardAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseAnySiteIsKeywordAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseAtSitePlayNamedFromDiscardAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseCancelFpManeuverOrArcheryAbilityResponses(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parsePreventMinionExertCostReturnResponses(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseCancelCompanionResistanceAbilityResponses(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parsePutsOnRingDiscardPerIsengardResponses(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseRemoveTwilightPlayFromDiscardAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseRemoveThreatPlayFromDiscardAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseRemoveTwilightExertPlayFromDiscardAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseExertPlayFromDiscardAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseExertPlayFromDrawDeckAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseSuppressPlayRestrictionsAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileEachStrengthAndDamageAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseSpotBurdensExertExhaustCompanionAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseDiscardSelfReturnToHandAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseSpotDiscardWoundSkirmishingAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhenPlayedForbidAssignAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseAssignmentForceAssignAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseLosesSkirmishStackPossessionAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseManeuverReturnAttachmentsAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseLosesSkirmishOpponentChooseAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseLosesFierceSkirmishShuffleDiscardAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeTakeControlSiteAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeMovesWoundPerSpotAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseStartOfRegroupExertGainMusterAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseStartOfRegroupRemoveTwilightGainMusterAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseStandaloneCancelSkirmishWeakerMinionAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileRingBearerExhaustedOrBurdensMoveLimitAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileRingBearerResistanceTwilightCostAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeMovesAddTwilightAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeMovesRemoveTokenReinforceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeWinsPlaceCultureTokenAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeWinsReinforceAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeWinsAddThreatAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotThreatsWinsKillSkirmishingAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseForbidRemoveThreatsByFpCardsAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseRemoveTwilightPlayAddThreatAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseStartOfManeuverSpotOrExertTransferWoundAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileNoOppControlStartRegroupWoundAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeWinsAddTwilightAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachTimeOverwhelmsAddTwilightAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeWinsDiscardSkirmishingAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeWinsFpDiscardTopDeckAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileBearerWinsFpDiscardAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseBecomeMinionConditionAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeTakesWoundExertAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseStartOfSkirmishExertOpponentsAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseStartOfSkirmishRemoveTwilightWoundSkirmishingAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseStartOfSkirmishExertTakeSkirmishEventAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseLoseInitiativeSpotRemoveBurdenAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseLoseInitiativeWoundAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseRingBearerStartOfSkirmishChoiceAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhenPlayedPlayPossessionFromDeckAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhenPlayedPlayFromDiscardOnHostAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseStrengthPerMinionStackedOnCulturePossessionAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeLosesExertTakeFromDiscardAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeLosesPlaceCultureTokenAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWinsSkirmishStackOnSiteAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWinsSkirmishPlayFromStackAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileNoOpponentControlsStrengthAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotWoundLimitAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileAnotherAssignedWoundLimitAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotTwilightCostAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotCultureTokenStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotPerAssignedCompanionStrengthAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseForEachCultureTokenStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseForEachCardInHandStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotMinStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileHandSizeBetweenStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseStartOfEachTurnHealAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseStartOfFellowshipReinforceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseWhileHaveInitiativeStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseEachIsKeywordAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseDiscardSelfAtEndOfTurnAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseWhileHaveInitiativeEachKeywordAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseIfHaveInitiativeBearerAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseWhileBearerKeywordOrAtSiteKeywordAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseIfCannotSpotThreatKeywordAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseNamedNotOverwhelmedUnlessTripledAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseWhileInRegionStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileMatchingTokensOnNamedCardStrengthAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileAtSiteStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileAtSiteKeywordAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileNamedAtSiteAndSpotKeywordAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileAtSiteEachOtherYoursResistanceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseExertSkirmishMinionPerOtherAssignedAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseRevealOwnTopIfCultureAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileStackedOnControlledSiteKeywordAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseTwilightCostPerStackedAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseTwilightCostOfYourEventsAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseEachPhaseEventTwilightCostAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseRoamingPenaltyAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseCostPlayedOnNamedAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhenTokensHereDiscardSelfAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseIfBearerWinsRemoveBurdenAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachTimeFpHealsAddBurdenAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseStrengthPerStackedAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileAtAttachedSiteAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotSiteEachKeywordAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotEachStrengthAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotEachResistanceStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseForEachOtherUnboundAssignedStrengthAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachOtherCompanionResistanceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotEachUnboundResistanceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseEachUnboundBearingShadowConditionStrengthAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotCompanionBearingConditionStrengthAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotTwoNamedNeitherExhaustedEachStrengthAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseEachBearingOrUnwoundedStatAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseDiscardSelfTransferNamedToSkirmishingCompanionAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWoundBearerStartOfFellowshipAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseTransferSelfSkirmishingWithAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWoundTargetSkirmishingClassAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseExertToAddTwilightAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseForbidBearerSpecialAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseMinionSkirmishingBearerLoseDamageAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseExertBearerSuppressSkirmishingFierceAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotKeywordAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotBurdensOrRingBearerWoundsKeywordAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotEachKeywordAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSkirmishingStrengthAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseWhileAtSiteStrengthAndDamageAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseWhileAtSiteStrengthAndKeywordAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseWhileAtSiteStrengthAndResistanceAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseWhileSpotAnotherHasKeywordAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseWhileAtSiteForbidWoundsAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseWhileSpotCompanionsEachForbidWoundsAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseWhileSkirmishingResistanceStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseWhileSkirmishingExhaustedCompanionStrengthAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseEachSkirmishingCharacterResistanceStrengthAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSpotMountedForbidWoundsAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSkirmishingResistanceForbidWoundsAbilities(
        text,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseSkirmishingSuppressWeaponStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSpotSuppressPossessionStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileSkirmishingResistanceKeywordAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileBearingAbilities(text, cardTitle, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseIfBearerMountedKeywordAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileBearingRingOrArtifactGroupAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseWhileSkipArcheryAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseDiscardWhenCannotSpotAnotherAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseWhileSkirmishingCharactersStrengthAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseWhileBearerAtSiteUnwoundedKeywordAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseDwellingOrOtherSiteExertEventAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseEachTimeCompanionExertsAddTwilightAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseEachTimeShadowConditionExertMinionAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );
    parseEachTimeFpSkirmishEventWoundSkirmishingAbilities(
        text,
        cardTitle,
        cardId
    ).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });
    parseDiscardIfNotUndergroundAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseWhileCannotReplaceSiteAbilities(text, cardId).forEach((ability) => {
        abilities.push({
            ...ability,
            id: `${cardId || 'ability'}:${abilities.length}`,
        });
    });

    parseForbidSkirmishActionAbilities(text, cardTitle, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseStartOfPhaseDiscardHandTwilightAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    parseStartOfPhaseDiscardCultureHealAbilities(text, cardId).forEach(
        (ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        }
    );

    if (markers.length === 0) {
        parseStandaloneExertWoundSkirmishingAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneExertMakeStatAbilities(text, cardTitle, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneExertRingBearerAndClassResistanceStrengthAbilities(
            text,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneExertRemoveTwilightPerSpotAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneExertMakePerThreatAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneSpotDiscardAbilities(text, cardTitle, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneSpotRemoveBurdensAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneDiscardHandMakeAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneSpotTwilightExchangeAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneSpotReplaceAbilities(text, cardTitle, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneRemoveTokenHealAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneHealOrCancelSkirmishAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneHealForEachSpotAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneRemoveTokenAddThreatAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneRemoveThreatReinforceAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneMakeInitiativeAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneMakeOrRemoveBurdensAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneSpotHealEachMinResistanceAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneHealEachMinResistanceAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseForEachPathSiteKeywordsMakeStrengthAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseWinsSkirmishPlayNextSiteAbilities(text, cardTitle, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseWinsSkirmishDiscardSelfDiscardFpConditionAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseCompanionKilledInSkirmishInvolvingBurdenAbilities(
            text,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneExertAndSpotMinResWoundSkirmishingAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneRevealHandMakePerHandMatchAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneSpotRevealHandPerHandSiteBonusAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneMakePerSiteKeywordAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneMakePerMinResistanceAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneMakePerWoundSkirmishingAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneSpotMakePerWoundOnThatAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneSpotXMakeResistanceAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandaloneDiscardCountMakePerSpotAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneSpotDrawThenDiscardChoiceAbilities(
            text,
            cardTitle,
            cardId
        ).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseStandalonePreventOverwhelmEventAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneMakeWinsRemoveBurdenAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandaloneMakeIfSkirmishingForbidAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseStandalonePlayFromDeckOrDiscardAbilities(text, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
        parseRevealOpponentTopAbilities(text, cardId).forEach((ability) => {
            abilities.push({
                ...ability,
                id: `${cardId || 'ability'}:${abilities.length}`,
            });
        });
        parseRevealOwnUntilShadowAbilities(text, cardTitle, cardId).forEach(
            (ability) => {
                abilities.push({
                    ...ability,
                    id: `${cardId || 'ability'}:${abilities.length}`,
                });
            }
        );
    }

    abilities.forEach(attachWinsRemoveBurdenFollowUp);

    return abilities.length > 0 ? abilities : undefined;
}
