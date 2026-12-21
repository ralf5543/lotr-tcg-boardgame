import fs from 'fs';
import path from 'path';
import {
    CSV_PATH,
    OUTPUT_CARDS_PATH,
    OUTPUT_SITES_PATH,
    FEMALE_TITLES,
    SHADOW_CULTURES,
} from './constants.ts';
import { resolveCardVisualUrl } from './resolveCardVisualUrl.ts';
import {
    parseCsvContent,
    mapCulture,
    parseSignet,
    parseStat,
    buildLangBlock,
    parseGrantsKeywords,
    parseStartingFellowshipTwilightReduce,
    parseKeywords,
    parseClassAndPhases,
    parseAttachedTo,
    parseRequiresControlledSite,
    parseAllowsExtraHandWeapon,
    parsePlayFromDiscard,
    parseToPlayConditions,
    parseAidCost,
    parseAbilities,
    expandEventAlternatePlayAbilities,
    parseSiteAbilities,
    parseCharacterPlayRestrictions,
    coerceOrphanGameTextAsLore,
    attachAbilityTextFr,
    formatGameText,
} from './parsers.ts';

function langTextAndLore(
    text: string | undefined,
    lore: string | undefined,
    englishHasGameText: boolean
): [string | undefined, string | undefined] {
    const coerced = coerceOrphanGameTextAsLore(text, lore, englishHasGameText);
    return [coerced.gameText, coerced.lore];
}

/** « 2T & 8T » / « 1 » → `["2T","8T"]` / `["1"]`. */
function parseAllyHomeSites(raw: string | undefined): string[] | undefined {
    if (!raw || !String(raw).trim()) return undefined;
    const sites = String(raw)
        .split(/\s*&\s*/)
        .map((s) => s.trim())
        .filter(Boolean);
    return sites.length > 0 ? sites : undefined;
}

async function convert() {
    console.log('🔄 Lecture et traitement du CSV des cartes...');

    if (!fs.existsSync(CSV_PATH)) {
        console.error(`❌ Fichier introuvable : ${CSV_PATH}`);
        return;
    }

    const buffer = fs.readFileSync(CSV_PATH);
    const decoder = new TextDecoder('windows-1252');
    let fileContent = decoder.decode(buffer);

    if (fileContent.charCodeAt(0) === 0xfeff) {
        fileContent = fileContent.slice(1);
    }

    const allRows = parseCsvContent(fileContent);
    if (allRows.length === 0) {
        console.error('❌ Le fichier CSV est vide !');
        return;
    }

    const headers = allRows[0].map((h) => h.trim());
    const cardMap = new Map();
    const siteMap = new Map();

    for (let i = 1; i < allRows.length; i++) {
        const row = allRows[i];
        if (row.length < 2) continue;

        const data: Record<string, string> = {};
        headers.forEach((h, index) => {
            data[h] = row[index] || '';
        });

        const cardId = data['Collectors Info'];
        if (!cardId) continue;

        const type = (data['Type'] || '').toUpperCase();
        const isSite = type === 'SITE';

        const frenchText = data['French Text'] || '';
        const englishText = data['Text'] || '';
        const englishHasGameText = Boolean(englishText.trim());
        const targetMap = isSite ? siteMap : cardMap;

        if (targetMap.has(cardId)) {
            const existing = targetMap.get(cardId);
            const existingTextLen = (
                existing.i18n?.fr?.gameText ||
                existing.i18n?.en?.gameText ||
                ''
            ).length;
            const newTextLen = (frenchText || englishText).length;
            if (newTextLen <= existingTextLen) continue;
            // Ligne traduction sans Text EN : ne pas réécraser abilities
            // parsées depuis l’anglais (Shelob force +3 empilés, etc.).
            if (!englishText.trim() && existing.abilities?.length) {
                const langs = ['fr', 'de', 'it', 'es'] as const;
                for (const lang of langs) {
                    const titleKey =
                        lang === 'fr'
                            ? 'French Title'
                            : lang === 'de'
                              ? 'German Title'
                              : lang === 'it'
                                ? 'Italian Title'
                                : 'Spanish Title';
                    const subKey =
                        lang === 'fr'
                            ? 'French Subtitle'
                            : lang === 'de'
                              ? 'German Subtitle'
                              : lang === 'it'
                                ? 'Italian Subtitle'
                                : 'Spanish Subtitle';
                    const textKey =
                        lang === 'fr'
                            ? 'French Text'
                            : lang === 'de'
                              ? 'German Text'
                              : lang === 'it'
                                ? 'Italian Text'
                                : 'Spanish Text';
                    const loreKey =
                        lang === 'fr'
                            ? 'French Lore'
                            : lang === 'de'
                              ? 'German Lore'
                              : lang === 'it'
                                ? 'Italian Lore'
                                : 'Spanish Lore';
                    if (!(data[textKey] || '').trim() && !(data[titleKey] || '').trim()) {
                        continue;
                    }
                    existing.i18n = existing.i18n || {};
                    existing.i18n[lang] = buildLangBlock(
                        data[titleKey],
                        data[subKey],
                        ...langTextAndLore(
                            data[textKey],
                            data[loreKey],
                            Boolean(existing.i18n?.en?.gameText?.trim())
                        )
                    );
                }
                if (existing.abilities?.length && existing.i18n?.fr?.gameText) {
                    attachAbilityTextFr(
                        existing.abilities,
                        existing.i18n.fr.gameText
                    );
                }
                continue;
            }
        }

        const culture = mapCulture(data['Culture']);
        const background = (data['Background'] || '').trim();

        let kind = 'FREE_PEOPLE';
        if (culture && SHADOW_CULTURES.includes(culture)) {
            kind = 'SHADOW';
        } else if (culture === 'GOLLUM') {
            kind = background.toLowerCase().startsWith('gollum_')
                ? 'SHADOW'
                : 'FREE_PEOPLE';
        }
        if (isSite) kind = 'SITE';

        const titleVO = (data['Title'] || '').trim();
        const bottomIcon = (data['Bottom Icon'] || '').trim();
        // CSV : parfois Icon_ringbearer (set 9), parfois Icon_Ringbearer (13/17…).
        // Tout Frodon peut être Porteur, sauf 13R149 (ruling : compagnon seulement).
        const isRingbearer =
            cardId !== '13R149' &&
            (bottomIcon.toLowerCase() === 'icon_ringbearer' ||
                titleVO.toLowerCase() === 'frodo');
        const isFemale = FEMALE_TITLES.has(titleVO) ? true : undefined;
        const rawImageCode = (data['Image'] || '').trim();
        const imageUrl = rawImageCode
            ? resolveCardVisualUrl(rawImageCode)
            : undefined;

        let { subtype, phases, actionPhases } = parseClassAndPhases(
            data['Class'],
            englishText,
            type
        );
        const keywords = parseKeywords(
            englishText,
            titleVO,
            type,
            isRingbearer
        );
        const attachmentData = parseAttachedTo(englishText, type);
        const requiresControlledSite =
            parseRequiresControlledSite(englishText) || undefined;
        const allowsExtraHandWeapon =
            parseAllowsExtraHandWeapon(englishText) || undefined;

        const computedStrength = parseStat(data['Strength'], data['Top Text']);
        const computedVitality = parseStat(
            data['Vitality'],
            data['Middle Text']
        );
        const rawResistance = parseStat(
            data['Resistance'],
            data['Bottom Text']
        );
        // Sceau = pas de résistance imprimée (défaut moteur 6). Le CSV met parfois
        // une valeur tirée du gametext (« Ring-bearer (resistance 5) ») — à ignorer.
        // Les Porteurs (Frodon, Icon_ringbearer) gardent leur résistance réelle.
        const signet = parseSignet(bottomIcon);
        const computedResistance =
            signet && !isRingbearer ? undefined : rawResistance;
        const toPlayData = parseToPlayConditions(englishText);
        const grantsKeywords = parseGrantsKeywords(englishText);
        const startingFellowshipTwilightReduce = isSite
            ? undefined
            : parseStartingFellowshipTwilightReduce(englishText, titleVO);
        const playRestrictions = isSite
            ? undefined
            : parseCharacterPlayRestrictions(englishText);
        const aidCost = type === 'FOLLOWER' ? parseAidCost(englishText) : undefined;
        const abilities = attachAbilityTextFr(
            isSite
                ? parseSiteAbilities(englishText, cardId)
                : parseAbilities(englishText, titleVO, cardId),
            formatGameText(frenchText) || frenchText
        );

        if (!isSite && type === 'EVENT' && abilities?.length) {
            // Exception « may … during the X phase » : ability dédiée seulement
            // (phases imprimées = Class, pas de bandeau multi-phases).
            expandEventAlternatePlayAbilities(
                englishText,
                abilities,
                phases,
                titleVO,
                cardId
            );
        }

        // actionPhases = phases d’abilities réellement parsées (hors RESPONSE).
        // Pas de repli sur les mots-clés du texte : sinon bouton « combat » sans capacité.
        // Événements : ignorer les phases d’exception (« may play during X ») —
        // le bandeau / Class reste seul dans `phases`.
        const printedEventPhases = new Set(
            type === 'EVENT'
                ? (phases || []).map((p: string) => String(p).toUpperCase())
                : []
        );
        const parsedActionPhases = [
            ...new Set(
                (abilities || [])
                    .flatMap((ability: { phases?: string[] }) => ability.phases || [])
                    .map((p: string) => String(p).toUpperCase())
                    .filter((p: string) => {
                        if (!p || p === 'RESPONSE') return false;
                        if (type === 'EVENT' && printedEventPhases.size > 0) {
                            return printedEventPhases.has(p);
                        }
                        return true;
                    })
            ),
        ];

        const cardObj: any = {
            id: cardId,
            set: parseInt(data['Set'], 10) || 0,
            rarity: data['Rarity'] || undefined,
            isUnique: data['Unique'] === '1',
            canBeRingbearer: isRingbearer ? true : undefined,
            isFemale: isFemale,
            kind: kind,
            type: type,
            subtype: subtype,
            keywords: keywords,
            aidCost: aidCost,
            grantsKeywords: grantsKeywords,
            startingFellowshipTwilightReduce,
            attachedTo: attachmentData || undefined,
            requiresControlledSite,
            allowsExtraHandWeapon,
            playFromDiscard: parsePlayFromDiscard(englishText),
            toPlay: toPlayData,
            ...(playRestrictions || {}),
            abilities: abilities,
            phases: phases,
            actionPhases:
                parsedActionPhases.length > 0 ? parsedActionPhases : undefined,
            culture: culture,
            race: data['Race'] ? data['Race'].toUpperCase() : undefined,
            signet,
            twilightCost:
                data['Twilight Cost'] !== ''
                    ? parseInt(data['Twilight Cost'], 10)
                    : 0,
            strength: computedStrength,
            vitality: computedVitality,
            resistance: computedResistance,
            minionSiteNumber:
                data['Minion Site Number'] !== ''
                    ? parseInt(data['Minion Site Number'], 10)
                    : undefined,
            home: parseAllyHomeSites(data['Ally Home Sites']),
            siteNumber:
                data['Site Number'] !== ''
                    ? parseInt(data['Site Number'], 10)
                    : undefined,
            siteArrow: data['Site Arrow'] || undefined,
            imageUrl: imageUrl,
            i18n: {
                en: buildLangBlock(
                    data['Title'],
                    data['Subtitle'],
                    data['Text'],
                    data['Lore']
                ),
                fr: buildLangBlock(
                    data['French Title'],
                    data['French Subtitle'],
                    ...langTextAndLore(
                        data['French Text'],
                        data['French Lore'],
                        englishHasGameText
                    )
                ),
                de: buildLangBlock(
                    data['German Title'],
                    data['German Subtitle'],
                    ...langTextAndLore(
                        data['German Text'],
                        data['German Lore'],
                        englishHasGameText
                    )
                ),
                it: buildLangBlock(
                    data['Italian Title'],
                    data['Italian Subtitle'],
                    ...langTextAndLore(
                        data['Italian Text'],
                        data['Italian Lore'],
                        englishHasGameText
                    )
                ),
                es: buildLangBlock(
                    data['Spanish Title'],
                    data['Spanish Subtitle'],
                    ...langTextAndLore(
                        data['Spanish Text'],
                        data['Spanish Lore'],
                        englishHasGameText
                    )
                ),
            },
        };

        Object.keys(cardObj.i18n).forEach((lang) => {
            if (!cardObj.i18n[lang]) delete cardObj.i18n[lang];
        });

        Object.keys(cardObj).forEach((key) => {
            if (cardObj[key] === undefined) delete cardObj[key];
        });

        targetMap.set(cardId, cardObj);
    }

    const cardsArray = Array.from(cardMap.values());
    const sitesArray = Array.from(siteMap.values());

    const outputDir = path.dirname(OUTPUT_CARDS_PATH);
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }

    fs.writeFileSync(
        OUTPUT_CARDS_PATH,
        JSON.stringify(cardsArray, null, 2),
        'utf-8'
    );
    fs.writeFileSync(
        OUTPUT_SITES_PATH,
        JSON.stringify(sitesArray, null, 2),
        'utf-8'
    );

    console.log(`✅ Conversion réussie !`);
    console.log(`🃏 Cartes : ${cardsArray.length} -> ${OUTPUT_CARDS_PATH}`);
    console.log(`🏞️ Sites  : ${sitesArray.length} -> ${OUTPUT_SITES_PATH}`);
}

convert().catch(console.error);
