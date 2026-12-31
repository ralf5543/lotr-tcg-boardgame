import type { FnContext } from 'boardgame.io';
import type { JournalNotice } from '../i18n/journal/types';
import type { StatusNotice } from '../i18n/status/types';
import type { StatModifier, StatType } from './logic/stats/types';

export type CardKind = 'FREE_PEOPLE' | 'SHADOW' | 'NONE' | 'SITE';

export type CardKeyword =
    | 'AID'
    | 'AMBUSH 1'
    | 'AMBUSH 2'
    | 'AMBUSH 3'
    | 'AMBUSH 5'
    | 'ARCHER'
    | 'BATTLEGROUND'
    | 'BESIEGER'
    | 'CORSAIR'
    | 'DAMAGE'
    | 'DAMAGE +1'
    | 'DAMAGE +2'
    | 'DAMAGE +3'
    | 'DAMAGE +4'
    | 'DEFENDER +1'
    | 'DEFENDER +2'
    | 'DEFENDER +3'
    | 'DEFENDER +4'
    | 'DWELLING'
    | 'EASTERLING'
    | 'ENDURING'
    | 'ENGINE'
    | 'FIERCE'
    | 'FOREST'
    | 'FORTIFICATION'
    | 'HUNTER 1'
    | 'HUNTER 2'
    | 'HUNTER 3'
    | 'HUNTER 4'
    | 'KNIGHT'
    | 'LURKER'
    | 'MACHINE'
    | 'MARSH'
    | 'MOUNTAIN'
    | 'MUSTER'
    | 'PIPEWEED'
    | 'PLAINS'
    | 'RANGER'
    | 'RING-BEARER'
    | 'RING-BOUND'
    | 'RIVER'
    | 'SANCTUARY'
    | 'SEARCH'
    | 'SOUTHRON'
    | 'SPELL'
    | 'STEALTH'
    | 'TALE'
    | 'TENTACLE'
    | 'TOIL 1'
    | 'TOIL 2'
    | 'TOIL 3'
    | 'TRACKER'
    | 'TWILIGHT'
    | 'UNBOUND'
    | 'UNDERGROUND'
    | 'UNHASTY'
    | 'VALIANT'
    | 'VILLAGER'
    | 'WARG-RIDER'
    | 'WEATHER';

/** « for each of the following that is true » (Standing Tall…). */
export type TrueCondition =
    | { kind: 'skirmishingCompanionMinResistance'; min: number }
    | { kind: 'targetWounded' }
    | { kind: 'spot'; target: string[][] }
    | { kind: 'fellowshipAtSiteKeyword'; keyword: CardKeyword }
    | { kind: 'targetMinResistance'; min: number }
    | { kind: 'targetAtSiteKeyword'; keywords: CardKeyword[] }
    | { kind: 'targetBearing'; attachment: string[][] }
    | { kind: 'skirmishingMatch'; match: string[][] }
    | { kind: 'fierceSkirmish' };

export type CardSignet = 'ARAGORN' | 'FRODO' | 'GANDALF' | 'THEODEN';

export type CardType =
    | 'ALLY'
    | 'ARTIFACT'
    | 'COMPANION'
    | 'CONDITION'
    | 'EVENT'
    | 'FOLLOWER'
    | 'MINION'
    | 'POSSESSION'
    | 'RING'
    | 'SITE'
    | 'SHADOW_SUPPORT';

export type CardSubtype =
    | 'ARMOR'
    | 'BOX'
    | 'BROOCH'
    | 'BRACERS'
    | 'CLOAK'
    | 'EVENT'
    | 'GAUNTLETS'
    | 'HAND-WEAPON'
    | 'HELM'
    | 'MOUNT'
    | 'PALANTIR'
    | 'PHIAL'
    | 'PIPE'
    | 'RANGED-WEAPON'
    | 'RING'
    | 'SHIELD'
    | 'SUPPORT-AREA'
    | 'STAFF';

export type CardRace =
    | 'BALROG'
    | 'CREATURE'
    | 'DWARF'
    | 'ELF'
    | 'ENT'
    | 'HALF-TROLL'
    | 'HOBBIT'
    | 'MAIA'
    | 'MAN'
    | 'NAZGÛL'
    | 'ORC'
    | 'SPIDER'
    | 'TROLL'
    | 'URUK-HAI'
    | 'WIZARD'
    | 'WRAITH';

export type CardCulture =
    | 'DUNLAND'
    | 'DWARVEN'
    | 'ELVEN'
    | 'GANDALF'
    | 'GOLLUM'
    | 'GONDOR'
    | 'ISENGARD'
    | 'MEN'
    | 'MORIA'
    | 'ORC'
    | 'RAIDER'
    | 'ROHAN'
    | 'SAURON'
    | 'SHIRE'
    | 'THE-ONE-RING'
    | 'URUK-HAI'
    | 'WRAITH'
    | 'NONE'
    | 'FREE_PEOPLES';

/**
 * Spécifie un jeton de culture dans un effet / coût.
 * `FREE_PEOPLES` = n’importe quelle culture Peuples Libres déjà présente.
 * `ANY` = n’importe quel jeton de culture.
 */
export type CultureTokenSpec = CardCulture | 'FREE_PEOPLES' | 'ANY';

export interface CardI18nContent {
    title: string;
    subtitle?: string;
    gameText?: string;
    loreText?: string;
}

export type CardI18nMap = Partial<
    Record<'fr' | 'en' | 'de' | 'it' | 'es', CardI18nContent>
>;

export type AbilityTargetToken =
    | 'SELF'
    | 'BEARER'
    | 'SKIRMISHING'
    | 'WINNER'
    /** Cible déjà désignée au coût (Ettenmoors : exert → force +2). */
    | 'COST_TARGET'
    /**
     * Source de la capacité dans `pendingEvent` ABOUT_TO_USE_ABILITY
     * (Rush of Steeds : renvoyer le séide qui payait).
     */
    | 'PENDING_ABILITY_SOURCE';

/** SELF / BEARER, ou DNF de titres / filtres (ex. `[['Sam']]`). */
export type AbilityTargetRef = AbilityTargetToken | string[][];

export type SpotMode = 'CONDITION' | 'DESIGNATION';

export interface CostSelector {
    count: number;
    target: AbilityTargetRef;
    mode?: SpotMode;
    /**
     * « Exert 2 hunter companions » : N cibles distinctes (1 affaiblissement chacune).
     * Absent / false + count>1 = « twice » sur la même carte.
     */
    distinctTargets?: boolean;
    /**
     * « three times (or twice if you have initiative) » — si le proprio
     * a l’initiative, ce compte remplace `count`.
     */
    countIfInitiative?: number;
    /** « another … » : la source ne compte pas pour le spot / exert. */
    excludeSource?: boolean;
    /** Spot avec vitalité minimale (Seeing Stone…). */
    minVitality?: number;
    /** « except an enduring character » (Ettenmoors…). */
    excludeKeywords?: CardKeyword[];
    /**
     * « spot a companion bearing an isengard condition » —
     * la cible doit porter au moins un attachement matchant.
     */
    bearing?: string[][];
    /**
     * « bearing N or more cards » (Gríma Wormtongue…) —
     * nombre mini d’attachements sur la cible.
     */
    minAttachments?: number;
    /**
     * « minion with less strength than bearer » (Desertion…) —
     * force calculée < force du porteur de la source.
     */
    lessStrengthThanBearer?: boolean;
    /**
     * « companions who each have resistance 7 or more »
     * (Prolonged Struggle…) — résistance effective minimale.
     */
    minResistance?: number;
}

export interface CostOption {
    spot?: CostSelector[];
    exert?: CostSelector[];
    discardFromPlay?: CostSelector[];
    discardFromHand?: number;
    /**
     * Filtre de kind sur les cartes défaussées de la main
     * (Slopes : Free Peoples cards from hand).
     */
    discardFromHandKind?: 'FREE_PEOPLE' | 'SHADOW';
    /**
     * Filtre culture / type sur les cartes défaussées
     * (Halbarad : a gondor card from hand).
     */
    discardFromHandFilters?: string[][];
    /**
     * Si la cible d’effet a ce mot-clé, défausser `count` au lieu de
     * `discardFromHand` (Garrison / Sapper : 1 si assiégeant).
     */
    discardFromHandIfEffectHasKeyword?: {
        keyword: CardKeyword;
        count: number;
    };
    spotBurdens?: number;
    removeBurdens?: number;
    addBurdens?: number;
    spotThreats?: number;
    /** « If you cannot spot N threats » — menaces FP < N. */
    cannotSpotThreats?: number;
    removeThreats?: number;
    /** « add a threat » comme coût. */
    addThreats?: number;
    /**
     * Coût : ajouter autant de menaces que la vitalité totale des séides
     * qui escarmouchent la source (Slippery Sneak…). Surplus ignoré (plafond).
     */
    addThreatsEqualTo?: 'SKIRMISHING_MINIONS_VITALITY';
    addTwilight?: number;
    removeTwilight?: number;
    spotTwilight?: number;
    /** Spotter N jetons de culture (cartes actives). */
    spotCultureTokens?: { culture: CultureTokenSpec; count: number };
    /**
     * Retirer N jetons (coût). `from: 'SELF'` = « from here » ;
     * sinon n’importe laquelle de tes cartes éligibles (désignation si plusieurs).
     */
    removeCultureTokens?: {
        culture: CultureTokenSpec;
        count: number;
        from?: 'SELF';
    };
    /**
     * Placer N jetons (coût). `on: 'SELF'` = « here » / « on this card »
     * (Scouring of the Shire…).
     */
    placeCultureTokens?: {
        culture: CardCulture;
        count: number;
        on?: 'SELF';
    };
    /** « if you have N or more cards in hand » */
    spotHand?: number;
    /** « discard your hand » — toute la main. */
    discardEntireHand?: boolean;
}

export type AbilityCost = CostOption[];

export type AbilityEffectExpiry = 'REGROUP' | 'SKIRMISH' | 'TURN_END';

export type AbilityEffect =
    | {
          type: 'ADD_TEMP_KEYWORD';
          keyword: CardKeyword;
          target: AbilityTargetRef;
          expiresAtPhase: AbilityEffectExpiry;
          /** « another … » : exclure la source des cibles. */
          excludeSource?: boolean;
          /**
           * N’accorde le mot-clé que si la cible a résistance ≥ `min`
           * (War Now Calls Us : damage +1 si résistance 5+).
           */
          ifResistance?: { min: number };
      }
    | {
          /**
           * Perd un mot-clé jusqu’à une phase (Northern Pelennor : lose lurker ;
           * Mithril : chaque séide escarmouché perd Fierce).
           */
          type: 'SUPPRESS_KEYWORD';
          keyword: CardKeyword;
          target: AbilityTargetRef;
          expiresAtPhase: AbilityEffectExpiry;
          /** Tous les matchs (pas une seule désignation). */
          all?: boolean;
      }
    | {
          type: 'ADD_TEMP_STAT';
          stat: StatType;
          value: number;
          target: AbilityTargetRef;
          expiresAtPhase: AbilityEffectExpiry;
          bearingBonus?: {
              value: number;
              attachment: string[][];
          };
          /** Copie la force actuelle de la source au moment de l’activation (Merry…). */
          valueFromSourceStat?: 'STRENGTH';
          /**
           * Copie une carac de la **cible** au moment de l’activation
           * (Fallen Lord : force +X = résistance du Nain).
           */
          valueFromTargetStat?: 'RESISTANCE';
          /**
           * Bonus = value × jetons de culture sur cette carte (SELF).
           * « +1 for each [culture] token here (limit +3) ».
           */
          perCultureTokensOnSelf?: {
              culture: CardCulture;
              /** Plafond du bonus total (pas le plafond multi-activations). */
              limit?: number;
          };
          /**
           * Tous les matchs (Light the Beacons : chaque compagnon dissocié
           * de la culture choisie). Pas de désignation.
           */
          all?: boolean;
          /** « another companion » : exclure la source des cibles. */
          excludeSource?: boolean;
          /** Plafond cumulé des bonus de cette capacité (ex. limit +5). */
          limit?: number;
          /** Exige un attachement matchant (Héritiers du Gondor : arme de mêlée). */
          bearing?: string[][];
          /**
           * Bonus = value × possessions portées par la cible
           * (Boromir : +1 par possession qu’il détient).
           */
          perBornePossessions?: boolean;
          /** Si tu as l’initiative, utiliser cette valeur à la place de `value`. */
          valueIfInitiative?: number;
          /**
           * Si tu peux spotter `count` cartes matchant `target`, utiliser `value`
           * (Furor : +3 si compagnon épuisé).
           * Avec `perSpot` : `value` = unité avant × spot (Dominator…).
           * `resistanceAtMost` : filtre résistance sur les cartes spotées.
           */
          valueIfSpot?: {
              count: number;
              target: string[][];
              value: number;
              resistanceAtMost?: number;
          };
          /**
           * Cible légale seulement si résistance ≥ `min`
           * (Rally Cry / Hrothlac côté effet).
           */
          targetMinResistance?: number;
          /**
           * Bonus = value × somme des blessures sur chaque séide
           * escarmouchant la cible (Rally Cry…).
           */
          perWoundOnSkirmishing?: boolean;
          /**
           * Bonus = value × blessures sur la cible du coût spot
           * (Bring Down the Wall : +1 par blessure sur le compagnon désigné).
           */
          perWoundsOnCostTarget?: boolean;
          /**
           * Si la cible a résistance effective ≥ `min`, utiliser `value`
           * (Pledge of Loyalty : +3 si résistance 4+).
           */
          valueIfResistance?: {
              min: number;
              value: number;
          };
          /**
           * Si la cible escarmouche un adversaire matchant `match`,
           * utiliser `value` à la place (Fine Lame… : +4 vs séide errant).
           */
          valueIfSkirmishing?: {
              value: number;
              match: string[][];
          };
          /**
           * Si le propriétaire a moins de `fewerThan` cartes en main,
           * utiliser `value` à la place.
           */
          valueIfFewerCardsInHand?: {
              fewerThan: number;
              value: number;
          };
          /**
           * Remplace `value` (avant × main / spot) si la compagnie est
           * au site avec ce mot-clé (Inspiration : –4 au champ de bataille).
           * `keywords` = au moins un (Overrun : battleground or plains).
           */
          valueIfAtSiteKeyword?: {
              keyword?: CardKeyword;
              keywords?: CardKeyword[];
              value: number;
          };
          /**
           * Si la compagnie s’est déplacée plus d’une fois ce tour
           * (Dernier Trait : +5).
           */
          valueIfFellowshipMovedMoreThanOnce?: number;
          /**
           * Si la cible a ce mot-clé (Force dans les Ténèbres : +4 si embusqué).
           */
          valueIfTargetKeyword?: {
              keyword: CardKeyword;
              value: number;
          };
          /** Bonus = value × cartes spotées (Pippin's Sword…). */
          perSpot?: {
              target: string[][];
              /** « who has resistance N or more ». */
              minResistance?: number;
              /** Plafond du bonus (Trust Me… limit +3). */
              limit?: number;
              /** « assigned to a skirmish ». */
              assignedToSkirmish?: boolean;
              /** « not assigned to a skirmish ». */
              notAssignedToSkirmish?: boolean;
              /** « for each other … » : exclure la source. */
              excludeSource?: boolean;
          };
          /**
           * Bonus = value × sites du chemin avec ce terrain
           * (Conquered Halls : +1 par site souterrain).
           */
          perSpotSiteKeyword?: {
              keyword: CardKeyword;
              limit?: number;
          };
          /**
           * Bonus = value × sites du chemin matchant **au moins un**
           * des terrains (Concerning Hobbits : dwelling and forest).
           */
          perSpotSiteKeywords?: {
              keywords: CardKeyword[];
              limit?: number;
          };
          /** Bonus = value × menaces FP (At His Command…). */
          perThreats?: boolean;
          /** Bonus = value × cultures distinctes spotées (Unabated…). */
          perDistinctCulture?: boolean;
          /**
           * Bonus = value × cartes du coût spot
           * (A Task Now to Be Done : résistance +X).
           */
          countFromSpot?: boolean;
          /**
           * Bonus = value × cartes en main (Riders in Black…).
           * `match` filtre culture / type (ex. séides Nazgûl).
           */
          perCardsInHand?: {
              whose: 'OWNER' | 'FREE_PEOPLES';
              match?: string[][];
              limit?: number;
          };
          /**
           * « strength ±N for each of the following that is true »
           * (Standing Tall…).
           */
          perTrueConditions?: TrueCondition[];
          /**
           * Cible seulement si elle escarmouche une carte matchant ce filtre
           * (Standing Tall : séide qui combat un Elfe).
           */
          skirmishingWith?: string[][];
      }
    | {
          /** Modificateur passif (While…) — pas d’expiration de phase. */
          type: 'MODIFY_STAT';
          stat: StatType;
          value: number;
          target: AbilityTargetRef;
          /**
           * Bonus = value × nombre de cartes matchant `target` spotées.
           * (ex. +1 for each companion you can spot)
           */
          perSpot?: {
              target: string[][];
              /** Uniquement la compagnie FP (défaut : tout en jeu). */
              inFellowship?: boolean;
              /** Compter les cartes empilées sur les sites (pas en jeu). */
              stackedOnSites?: boolean;
              /**
               * Compter les cartes empilées sur des hôtes matchant ce filtre
               * (Shelob : minions stacked on a gollum possession).
               */
              stackedOnHost?: string[][];
              /**
               * « assigned to a skirmish » — compagnons déjà en escarmouche
               * (présents comme companionId dans G.skirmishes).
               */
              assignedToSkirmish?: boolean;
              /** « for each other … » : exclure la source. */
              excludeSource?: boolean;
              limit?: number;
          };
          /** Bonus = value × menaces FP (Aragorn / Pippin Driven…). */
          perThreats?: boolean;
          /**
           * Bonus = value × races distinctes listées présentes
           * (ex. Gandalf 1R72 : Hobbit, Dwarf, Elf, Man).
           */
          perDistinctRace?: {
              races: string[];
              inFellowship?: boolean;
          };
          /**
           * Bonus = value × min(jetons culture sur SELF, jetons culture sur
           * une carte en jeu au titre donné), plafonné.
           * « While X [c1] tokens on this card and the same number of [c2]
           * tokens on [Card Name], … strength +X (limit +N) ».
           */
          perMatchingTokensOnNamedCard?: {
              selfCulture: CardCulture;
              otherCulture: CardCulture;
              /** Titre VO (ex. « Final Count »). */
              otherCardTitle: string;
              limit?: number;
          };
          /**
           * Bonus = value × jetons de culture spotables (cartes actives).
           * « strength +1 for each Free Peoples culture token you can spot »
           */
          perCultureTokens?: {
              culture: CultureTokenSpec;
              limit?: number;
          };
          /**
           * Bonus = value × cartes matchant `target` qui portent ≥ 1 jeton.
           * « strength +1 for each gondor card that has a culture token on it »
           */
          perCardWithCultureToken?: {
              target: string[][];
              limit?: number;
          };
          /**
           * Bonus = value × cartes en main.
           * « +1 for each card in your hand » / « in the Free Peoples player's hand »
           * `match` = filtre optionnel (séides Nazgûl…).
           */
          perCardsInHand?: {
              whose: 'OWNER' | 'FREE_PEOPLES';
              match?: string[][];
              limit?: number;
          };
          /** « each other companion » : exclure la source des bénéficiaires. */
          excludeSource?: boolean;
          /** « your … » : seulement les cartes du propriétaire de la source. */
          yours?: boolean;
          /**
           * Bonus = value × max(0, vitalité effective − seuil)
           * (Everyone Knows : +1 for each vitality over 3).
           */
          perVitalityOver?: number;
          /**
           * Bonus = value × blessures sur le bénéficiaire
           * (Uruk Desecrator : −2 résist. par blessure).
           */
          perWounds?: boolean;
          /**
           * Bonus = value × max(0, cultures FP distinctes spotées − seuil)
           * (Agents of Orthanc : over 2).
           */
          perDistinctFpCultureOver?: number;
          /** Exige un attachement matchant (Helm's Gate : hand weapon). */
          bearing?: string[][];
          /**
           * Uniquement si le bénéficiaire combat ≥ N séides
           * (Flats of Rohan : more than 1 → atLeast 2).
           */
          skirmishingMinionsAtLeast?: number;
          /**
           * Bonus = value × cartes attachées au bénéficiaire
           * (Fords of Isen : for each card borne).
           */
          perBorneCards?: boolean;
          /**
           * Uniquement les cartes du joueur qui contrôle le site source
           * (Nurn : your hunter minions).
           */
          ownerIsSiteController?: boolean;
          /**
           * Breeding pit : −N seulement sur le premier hunter minion
           * joué chaque phase d’Ombre (`hunterMinionPlayedThisShadowPhase`).
           */
          firstHunterMinionEachShadowPhase?: boolean;
          /**
           * Doors of Durin : uniquement les compagnons d’une race
           * qui a (à égalité) le plus de compagnons en jeu.
           */
          majorityRaceCompanions?: boolean;
          /**
           * Frodo : −N seulement pour les cartes jouées **sur** cet hôte
           * (`SELF` = la source du While doit être l’hôte d’attachement).
           */
          playedOn?: 'SELF';
          /**
           * Pénalité d’errance seulement (Éclaireurs Orques…) :
           * ne s’applique pas au coût de base d’un séide non errant.
           */
          onlyIfRoaming?: boolean;
          /**
           * N’applique le malus/bonus que si le bénéficiaire escarmouche
           * un adversaire matchant (Frenzied Orc : skirmishing an orc).
           */
          onlyIfSkirmishing?: string[][];
          /** Résistance effective minimale du bénéficiaire (inclus). */
          minResistance?: number;
          /** Résistance effective maximale du bénéficiaire (inclus). */
          maxResistance?: number;
      }
    | {
          /** Mot-clé passif (While…) — pas d’expiration de phase. */
          type: 'MODIFY_KEYWORD';
          keyword: CardKeyword;
          target: AbilityTargetRef;
          /** Exige un attachement matchant (Moria Stairway : hand weapon). */
          bearing?: string[][];
          /**
           * Répéter le mot-clé × max(0, cultures FP − seuil)
           * (Agents of Orthanc : Damage +1 for each … over 2).
           */
          perDistinctFpCultureOver?: number;
          /**
           * Suppression au lieu d’ajout (Harrowdale : un séide en combat
           * contre un compagnon Rohan perd Fierce et ne peut pas le gagner).
           * Lu dans `getEffectiveKeywords` via `getWhileKeywordSuppressions`.
           */
          suppress?: boolean;
          /**
           * Harrowdale : le déclencheur `skirmishing` décrit le combat du
           * **bénéficiaire** de l’effet (le séide), pas celui de la source
           * (le site ne combat pas). Voir `getWhileKeywordSuppressions`.
           */
          skirmishingHostedByEffect?: boolean;
          /**
           * Mithril-coat : séides en combat contre le **porteur** de la source
           * (attachement) perdent ce mot-clé.
           */
          skirmishingBearerOfSource?: boolean;
      }
    | {
          /**
           * Site : plafond de séides par combat (Caras Galadhon…).
           * S’applique FP et Ombre (écrase Defender +X si plus bas).
           */
          type: 'LIMIT_ASSIGN_MINIONS';
          count: number;
      }
    | {
          /** Passif While : ignorer une phase tant que la condition tient. */
          type: 'SKIP_PHASE';
          phase: 'ARCHERY';
      }
    | {
          /**
           * Passif While : le joueur indiqué ne peut pas remplacer
           * le site courant / la région / n’importe quel site.
           * Mount Doom : `SOURCE_REGION` + `activeOnPath` (Legacy Ruling 3).
           */
          type: 'CANNOT_REPLACE_SITE';
          player: 'FREE_PEOPLE' | 'ALL';
          scope: 'CURRENT' | 'REGION' | 'ANY' | 'SOURCE_REGION';
          /** Actif dès que le site est sur le chemin (pas seulement site courant). */
          activeOnPath?: boolean;
      }
    | {
          /**
           * Passif : interdit événements et/ou capacités spéciales Skirmish.
           * Faramir (adversaire, combat impliquant la source) ;
           * Cavern Entrance (tous, site courant).
           */
          type: 'FORBID_SKIRMISH_ACTIONS';
          /** Qui est bloqué. OPPONENT = adversaire du propriétaire de la source. */
          who: 'OPPONENT' | 'ALL' | 'FREE_PEOPLE' | 'SHADOW';
          events?: boolean;
          specialAbilities?: boolean;
          /** Uniquement pendant un combat impliquant la source (Faramir). */
          involvingSource?: boolean;
          /**
           * Concealment : n’interdit que si la cible désignée combat
           * un adversaire matchant (séide errant…).
           */
          onlyIfTargetSkirmishing?: string[][];
      }
    | {
          /** Streets of Bree : les suivants ne peuvent pas être transférés. */
          type: 'FORBID_FOLLOWER_TRANSFER';
      }
    | {
          /**
           * Chamber of Mazarbul : le FP peut transférer ses artefacts et
           * possessions sans coût de crépuscule (lecture dans le move
           * de transfert, pas d’application d’effet).
           */
          type: 'FREE_FP_ATTACHMENT_TRANSFER';
          target: string[][];
      }
    | {
          /** Redhorn Pass : jetons de culture intouchables. */
          type: 'FORBID_CULTURE_TOKEN_CHANGES';
      }
    | {
          /** Steward's Tomb : les blessures ne peuvent pas être soignées. */
          type: 'FORBID_HEAL';
      }
    | {
          /**
           * Rohan Uplands : pendant l’archerie, les cibles matchant
           * ne peuvent pas prendre de blessures d’archerie.
           */
          type: 'FORBID_ARCHERY_WOUNDS';
          target: string[][];
      }
    | {
          /**
           * Armure de Pippin : le bénéficiaire ne peut pas prendre plus
           * de `max` blessures dans une même escarmouche (passif lu par
           * `skirmishWoundLimit`, appliqué au point central des blessures).
           */
          type: 'LIMIT_WOUNDS_IN_SKIRMISH';
          max: number;
          target: AbilityTargetRef;
      }
    | {
          /**
           * Immunité aux blessures :
           * - passif While (Patrol of Uruk-hai, Easterling Polearm…) ;
           * - capacité activée jusqu’à une phase (Faramir : prevent all wounds).
           * - `exceptDuringSkirmishes` : Ligne de Défense — blessures OK si
           *   la carte est affectée à un combat.
           */
          type: 'FORBID_WOUNDS';
          target: AbilityTargetRef;
          expiresAtPhase?: AbilityEffectExpiry;
          exceptDuringSkirmishes?: boolean;
      }
    | {
          /**
           * Les cibles n’obtiennent pas le bonus de force des armes
           * (Troop of Uruk-hai : personnages au combat contre la source).
           */
          type: 'SUPPRESS_WEAPON_STRENGTH';
          target: AbilityTargetRef;
      }
    | {
          /**
           * Les cibles n’obtiennent pas le bonus de force des possessions
           * (Radagast Tender of Beasts : séides vs porteur).
           */
          type: 'SUPPRESS_POSSESSION_STRENGTH';
          target: AbilityTargetRef;
      }
    | {
          /** Shores of Nen Hithoel : pas de 2ᵉ déplacement ce tour. */
          type: 'PREVENT_MOVE_AGAIN';
      }
    | {
          /**
           * Modifie la limite de déplacement du tour
           * (Voix du Traître While : −1, min 1 ;
           * Elendil activé : +1 jusqu’à fin de tour).
           */
          type: 'MODIFY_MOVE_LIMIT';
          value: number;
          min?: number;
          /** Absent = passif While ; sinon bonus / malus temporaire. */
          expiresAtPhase?: AbilityEffectExpiry;
      }
    | {
          /** Steward's Tomb : les blessures ne peuvent pas être prévenues. */
          type: 'FORBID_WOUND_PREVENTION';
      }
    | {
          /** Steward's Tomb : les fardeaux ne peuvent pas être retirés. */
          type: 'FORBID_REMOVE_BURDENS';
      }
    | {
          /**
           * Rallying Call : les menaces ne peuvent pas être retirées
           * par des cartes Peuples Libres.
           */
          type: 'FORBID_REMOVE_THREATS';
          by: 'FREE_PEOPLE_CARDS';
      }
    | {
          /**
           * Foot of Mount Doom : chaque carte sur le point d’être placée
           * dans une pile de défausse est retirée du jeu à la place.
           */
          type: 'REMOVE_FROM_GAME_INSTEAD_OF_DISCARD';
      }
    | {
          /**
           * Remplace un site du chemin par un site du deck d’aventure.
           * La cible choisie = id du site dans sitesDeck (avant activateAbility).
           */
          type: 'REPLACE_SITE';
          /**
           * CURRENT = site de la compagnie ;
           * REGION = un site de la région courante ;
           * OPPONENT = un site adverse du chemin (Nelya…) → path puis deck.
           */
          scope: 'CURRENT' | 'REGION' | 'OPPONENT';
          from: 'SITES_DECK';
          /** Filtre terrain optionnel (underground, plains…). */
          siteKeyword?: CardKeyword;
      }
    | {
          /**
           * Échange un de tes sites du path avec un site de ton deck d’aventure.
           * (≠ replace : pas bloqué par cannot replace ; uniquement sites dont tu es propriétaire.)
           * Cibles : [pathSiteId, deckSiteId].
           */
          type: 'EXCHANGE_SITE';
          from: 'SITES_DECK';
      }
    | {
          /**
           * Prend le contrôle du site non contrôlé de plus bas numéro
           * déjà passé par la compagnie (CR Standard). Pas de choix joueur.
           */
          type: 'TAKE_CONTROL_SITE';
      }
    | {
          /**
           * Oblige le joueur FP à se déplacer à nouveau ce tour
           * (si la limite de moves le permet) — No Retreat, etc.
           */
          type: 'FORCE_CHOOSE_MOVE_AGAIN';
      }
    | {
          /**
           * Libère le site adverse contrôlé de plus haut numéro (CR).
           * Site reste sur le path ; attachments défaussés.
           */
          type: 'LIBERATE_SITE';
      }
    | {
          /**
           * Empile une carte sur la source (SELF).
           * `from: 'HAND'` = depuis la main ; `PLAY` = séide du champ.
           * `target: 'WINNER'` = vainqueur d’escarmouche (Goblin Swarms…).
           * `maxStacked` : plafond (Web : 3).
           */
          type: 'STACK_ON_SELF';
          from: 'HAND' | 'PLAY';
          target: string[][] | 'WINNER';
          maxStacked?: number;
      }
    | {
          /** Remet en main une carte empilée sur la source. */
          type: 'TAKE_FROM_STACK';
      }
    | {
          /**
           * Empile un séide sur un site que tu contrôles.
           * Sans `target` : empile la source. Avec filtre (ex. besieger) : désigner le séide.
           * Cibles choisies : `[minionId?, siteId?]` (site seulement si plusieurs contrôlés).
           */
          type: 'STACK_ON_CONTROLLED_SITE';
          target?: AbilityTargetRef;
      }
    | {
          /**
           * Joue un séide depuis la pile d’un site que tu contrôles.
           * Sans `target` : joue la source. Avec filtre : désigner un séide empilé.
           * Coût crépuscule = coût effectif − twilightReduce (min 0).
           * `grantsTempKeywords` : appliqués au séide joué (ex. Olog → Fierce + Damage).
           */
          type: 'PLAY_FROM_STACK';
          twilightReduce?: number;
          target?: AbilityTargetRef;
          grantsTempKeywords?: {
              keyword: CardKeyword;
              expiresAtPhase: AbilityEffectExpiry;
          }[];
          /** Bonus de stats sur le séide joué (ex. Officer → force +6). */
          grantsTempStats?: {
              stat: StatType;
              value: number;
              expiresAtPhase: AbilityEffectExpiry;
          }[];
      }
    | {
          /**
           * Joue un séide empilé sur la source (Web) comme depuis la main.
           * Paie le crépuscule effectif.
           */
          type: 'PLAY_FROM_CARD_STACK';
          target: string[][];
      }
    | {
          /**
           * Joue une carte depuis la pioche ou la défausse (Captured by the Ring…).
           * Paie le crépuscule ; mélange la pioche après recherche.
           * Cible choisie : id de la carte dans deck|discard.
           * `attachTo: 'SELF'` : attache sur la source (Gandalf Returned…).
           * `from: 'DECK'` : pioche seule (Shelob Eater of Light…).
           */
          type: 'PLAY_FROM_DECK_OR_DISCARD';
          target: string[][];
          /**
           * `'SELF'` : attache sur la source (Gandalf Returned…).
           * Filtre : attache sur un hôte désigné (Vautours Gobelins…).
           */
          attachTo?: 'SELF' | string[][];
          from?: 'DECK' | 'DISCARD' | 'DECK_OR_DISCARD' | 'DEAD_PILE';
          /**
           * Coût crépuscule = coût effectif − twilightReduce (min 0).
           * (A Fell Voice… : weather −2)
           */
          twilightReduce?: number;
      }
    | {
          /**
           * Joue une carte depuis la main du joueur qui active (famille
           * sites « Shadow: play… » : The Angle, Buckland, Marshland).
           * Paie le coût crépuscule effectif (− twilightReduce, min 0).
           */
          type: 'PLAY_FROM_HAND';
          target: string[][];
          twilightReduce?: number;
          /**
           * Sent Back : jouer même si une autre copie unique est
           * dans votre pile de mort (l’unicité en jeu reste).
           */
          ignoreDeadPile?: boolean;
          /**
           * Attache sur la source (Elendil : jouer un artefact sur lui).
           */
          attachTo?: 'SELF';
      }
    | {
          /**
           * Prend une carte de votre défausse en main (filtre).
           * Désignation si plusieurs (Slippery Sneak…).
           */
          type: 'TAKE_FROM_DISCARD';
          target: string[][];
      }
    | {
          /**
           * Place une carte de votre défausse sur / dans votre pioche
           * (Gondor Still Stands… ; Hatred Stirred = SHUFFLE).
           */
          type: 'PLACE_FROM_DISCARD_ON_DECK';
          position: 'TOP' | 'SHUFFLE';
          target: string[][];
          /** Elfe Voilé : la carte qu’on vient de jouer, sans désignation. */
          lastPlayed?: boolean;
      }
    | {
          /**
           * Révèle (désignation) une carte de votre main matchant `target`,
           * la place sous votre pioche (Moving This Way…).
           */
          type: 'PUT_FROM_HAND_UNDER_DECK';
          target: string[][];
      }
    | {
          /**
           * Tue un personnage (pile de mort) — Mûmak Commander…
           * Pas une défausse.
           */
          type: 'KILL';
          target: AbilityTargetRef;
      }
    | {
          /**
           * Le joueur des Peuples Libres place une carte de sa pile de mort
           * hors jeu (retirée du jeu) — Falls of Rauros.
           */
          type: 'REMOVE_DEAD_PILE_CARD_FROM_GAME';
      }
    | {
          /**
           * Révèle le dessus de la pioche adverse, puis effets par carte.
           * Mélange ensuite cette pioche (Hidden Knowledge…).
           */
          type: 'REVEAL_OPPONENT_TOP';
          count: number;
          perShadowCard?: { type: 'ADD_THREATS'; count: number };
          /**
           * Pour chaque carte Peuples Libres : placer un jeton sur une de
           * vos situations qui a déjà ce jeton.
           */
          perFreePeoplesCard?: {
              type: 'PLACE_CULTURE_TOKEN';
              culture: CardCulture;
              onConditionWithToken: true;
          };
      }
    | {
          /**
           * Révèle le dessus de VOTRE pioche (Rúmil…).
           * `keepOnTop` : la carte reste en place (pas de mélange).
           */
          type: 'REVEAL_OWN_TOP';
          count: number;
          keepOnTop?: boolean;
          /** Si la carte révélée a cette culture, mot-clé sur la source. */
          ifCulture?: CardCulture;
          thenKeyword?: {
              keyword: CardKeyword;
              expiresAtPhase: AbilityEffectExpiry;
          };
      }
    | {
          /**
           * Révèle le dessus de VOTRE pioche jusqu’à une carte du `untilKind`
           * (Concertation…). Puis bonus de force × cartes révélées, et pose
           * sous la pioche dans l’ordre choisi.
           */
          type: 'REVEAL_OWN_UNTIL';
          untilKind: 'SHADOW' | 'FREE_PEOPLE';
          target: AbilityTargetRef;
          strengthPerCard: number;
          expiresAtPhase: AbilityEffectExpiry;
          placeBottomAnyOrder?: boolean;
      }
    | {
          /**
           * Révèle une main (grille + validation UI), puis effets différés.
           * Slippery as Fishes… ; Alive and Unspoiled…
           */
          type: 'REVEAL_HAND';
          whose: 'SELF' | 'OPPONENT';
          /**
           * Nombre de cartes = fardeaux du Porteur (Alive and Unspoiled…).
           * Omis = toute la main.
           */
          countEqualToBurdens?: boolean;
          /** Tirage aléatoire (sinon ordre de la main). */
          random?: boolean;
          aftermath?: {
              putHandUnderDeck?: 'SHADOW' | 'FREE_PEOPLE';
              discardSource?: boolean;
              /** Après révélation : défausser au plus 1 carte révélée (optionnel). */
              mayDiscardOne?: boolean;
          };
      }
    | {
          /**
           * Cherche une carte dans la pioche (filtre) et la place en défausse.
           * Mélange ensuite la pioche (Long-stemmed Pipe…).
           */
          type: 'SEARCH_DECK_TO_DISCARD';
          target: string[][];
      }
    | {
          /**
           * Modifie le total d’archerie (site Anduin Banks…).
           * `perCompanionOver` : +value × max(0, compagnons − seuil).
           */
          type: 'MODIFY_ARCHERY_TOTAL';
          side: 'SHADOW' | 'FREE_PEOPLE';
          value: number;
          perCompanionOver?: number;
      }
    | {
          type: 'DRAW';
          count: number;
      }
    | {
          type: 'HEAL';
          count?: number;
          /** Magnitude = nombre spoté (ex. soigner X fois). */
          countFromSpot?: boolean;
          /**
           * Soigner des compagnons distincts, 1 soin chacun.
           * N = min(pipes spotées, compagnons blessés) — autant que possible, jusqu’à X.
           */
          multiFromSpot?: boolean;
          /**
           * Soigner jusqu’à N cibles distinctes, 1 soin chacune
           * (Old Forest Road : heal 2 Elves).
           */
          multiCount?: number;
          /** Tous les matchs (site Neekerbreekers…). */
          all?: boolean;
          /**
           * Crossroads : soigner un compagnon blessé **par culture**
           * (désignation : exactement 1 cible par culture présente).
           */
          onePerCulture?: boolean;
          /** Résistance effective minimale (inclus). */
          minResistance?: number;
          /** « another … » — exclut la source (Aragorn…). */
          excludeSource?: boolean;
          target: AbilityTargetRef;
      }
    | {
          type: 'DISCARD';
          count: number;
          target: AbilityTargetRef;
          /**
           * Dol Guldur… : le joueur FP désigne la cible après paiement du coût
           * (`pendingFpDiscard`).
           */
          chooser?: 'FREE_PEOPLE';
          /**
           * Cantëa : arme **portée** par un personnage que la source
           * escarmouche (filtre sur l’hôte, pas sur la zone).
           */
          borneBy?: 'SKIRMISHING' | 'LAST_TARGET' | 'SOURCE';
          /**
           * Kingsfoil : n’appliquer que si la cible de l’effet précédent
           * matche (ex. compagnon de la Comté).
           */
          onlyIfLastTarget?: string[][];
          /** « you may » : toaster, pas une défausse forcée. */
          optional?: boolean;
          /** « … (except the Ring-bearer) » */
          excludeRingBearer?: boolean;
          /**
           * Enquëa : si tu peux spotter `min` cartes matchant `target`,
           * défausse `count` au lieu du compte de base.
           */
          countIfSpot?: {
              target: string[][];
              min: number;
              count: number;
          };
          /**
           * FP peut empêcher : +N fardeaux ou +N crépuscule
           * (Trample : add twilight4…).
           */
          fpMayPrevent?: { addBurdens: number } | { addTwilight: number };
      }
    | {
          /**
           * Transfère une carte nommée depuis l’aire de soutien / défausse
           * du propriétaire vers un compagnon que le porteur de la source
           * escarmouche (Morgul Blade → Blade Tip).
           */
          type: 'TRANSFER_NAMED_CARD';
          cardTitle: string;
          from: Array<'SUPPORT' | 'DISCARD'>;
          attachTo: 'BEARER_SKIRMISHING_COMPANION';
          /** « Limit 1 per character » sur la carte transférée. */
          limitOnePerCharacter?: boolean;
      }
    | {
          /**
           * Transfère **cette** carte (soutien → personnage).
           * Éclat de Lame (perdant) / Sauron’s Gaze (désigné) /
           * Second Level (séide désigné).
           */
          type: 'TRANSFER_SELF';
          from: Array<'SUPPORT' | 'DISCARD'>;
          attachTo: 'SKIRMISH_LOSER' | 'SKIRMISHING_WITH' | 'TARGET';
          /** Obligatoire si `attachTo: 'SKIRMISHING_WITH'` (ex. Nazgûl). */
          skirmishingWith?: string[][];
          /** Obligatoire si `attachTo: 'TARGET'` (ex. `[['MINION']]`). */
          attachTarget?: string[][];
          limitOnePerCharacter?: boolean;
      }
    | {
          /**
           * Passif : le joueur indiqué ne peut pas utiliser les capacités
           * spéciales du porteur (Sauron’s Gaze).
           */
          type: 'FORBID_SPECIAL_ABILITIES';
          target: 'BEARER';
          who: 'FREE_PEOPLE';
      }
    | {
          /** Défausse toutes les cartes en jeu qui matchent (ex. every condition). */
          type: 'DISCARD_ALL';
          /** Filtre DNF, ou adversaires d’escarmouche de la source. */
          target: string[][] | 'SKIRMISHING';
          /**
           * Défausse les cibles qui escarmouchent une carte matchant ce filtre
           * (Sent Back : each minion skirmishing a Wizard).
           */
          skirmishingWith?: string[][];
          /**
           * Après la défausse : place les cartes « with » (toujours en jeu)
           * dans la pile de mort du propriétaire (Sent Back).
           */
          thenDeadPileMatching?: string[][];
      }
    | {
          /**
           * Défausse les N cartes du dessus de la pioche
           * (Lurtz’s Sword, Uruk Rager, Uruk Spy…).
           */
          type: 'DISCARD_TOP_OF_DECK';
          count: number;
          whose: 'FREE_PEOPLES' | 'SHADOW' | 'OWNER' | 'OPPONENT';
          /** Multiplie `count` par le nombre de cartes matchant en jeu. */
          perSpot?: { target: string[][] };
          /**
           * Après la défausse : +1 fardeau par carte Ombre ainsi défaussée
           * (Uruk Spy…).
           */
          addBurdenPerShadowDiscarded?: boolean;
      }
    | {
          type: 'DISCARD_FROM_HAND';
          count: number;
          /** « up to N » : 0 à count, le joueur choisit. */
          upTo?: boolean;
          /** Défausse au hasard (Watch-tower…). */
          atRandom?: boolean;
          /** Main ciblée (défaut = propriétaire de la source). */
          whose?: 'OWNER' | 'FREE_PEOPLES' | 'SHADOW';
          /** DNF : seules ces cartes de main (« an uruk-hai minion »…). */
          filters?: string[][];
      }
    | {
          /**
           * Place sous la pioche les cartes de la main du propriétaire
           * filtrées par camp (Slippery as Fishes…).
           */
          type: 'PUT_HAND_UNDER_DECK';
          kind: 'SHADOW' | 'FREE_PEOPLE';
      }
    | {
          type: 'REMOVE_TWILIGHT';
          count?: number;
          /** X = nombre de cartes du spot du coût (pipes). */
          countFromSpot?: boolean;
      }
    | {
          type: 'REMOVE_BURDENS';
          count?: number;
          countFromSpot?: boolean;
      }
    | {
          type: 'REMOVE_THREATS';
          count: number;
      }
    | {
          type: 'ADD_THREATS';
          count: number;
          /** × max(0, compagnons − seuil) (City Gates…). */
          perCompanionOver?: number;
          /**
           * Si une carte matchant est spotée, utiliser `countIfSpot` à la place
           * de `count` (avant le facteur perCompanionOver).
           */
          countIfSpot?: { target: string[][]; count: number };
          /**
           * Le joueur des Peuples Libres peut blesser le Porteur pour empêcher
           * (Morgul Destroyer…).
           */
          fpMayPrevent?: { woundRingBearer: true };
      }
    | {
          /**
           * Place N jetons de culture sur la cible (même à 0).
           * « place a [culture] token on this card / here ».
           * `perSpot` : N × cartes matchant (When you play… for each X you spot).
           */
          type: 'PLACE_CULTURE_TOKEN';
          culture: CardCulture;
          count: number;
          target: AbilityTargetRef;
          /** N × cartes matchant (When you play… for each X you spot). */
          perSpot?: { target: string[][] };
      }
    | {
          /**
           * Reinforce : ajoute N jetons sur une/des de tes cartes
           * qui ont déjà ≥ 1 jeton de la culture (CR Bloodlines).
           * Cible désignée = carte(s) ; un seul id = les N sur cette carte.
           */
          type: 'REINFORCE_CULTURE_TOKEN';
          culture: CultureTokenSpec;
          count: number;
      }
    | {
          /**
           * Retire N jetons (effet). `target: 'SELF'` = from here.
           */
          type: 'REMOVE_CULTURE_TOKEN';
          culture: CultureTokenSpec;
          count: number;
          target: AbilityTargetRef;
      }
    | {
          /** Annule une escarmouche impliquant la cible (pas de vainqueur / blessures). */
          type: 'CANCEL_SKIRMISH';
          involving: AbilityTargetRef;
          /** Ombre peut retirer N crépuscule pour empêcher l’effet (Escape, etc.). */
          shadowMayPrevent?: { removeTwilight: number };
          /**
           * « cancel a fierce skirmish » (Filibert…) :
           * uniquement pendant la 2ᵉ salve d’affectation (`isFierceAssignment`).
           */
          requiresFierce?: boolean;
          /**
           * Crouched Down : force du séide < résistance du compagnon
           * du filtre `involving`.
           */
          requiresMinionStrengthLessThanCompanionResistance?: boolean;
      }
    | {
          /**
           * Pippin : remplace le compagnon désigné dans son combat
           * (la source devient `companionId` de l’escarmouche).
           */
          type: 'REPLACE_IN_SKIRMISH';
          target: AbilityTargetRef;
          /** Résistance du désigné < résistance de la source. */
          lessResistanceThanSource?: boolean;
      }
    | {
          /**
           * Change le seuil de submersion jusqu’à une phase
           * (Everyone Knows : ×3 au lieu de ×2).
           */
          type: 'SET_OVERWHELM_FACTOR';
          target: AbilityTargetRef;
          /** Force adverse ≥ factor × force pour submerger (défaut règles = 2). */
          factor: number;
          /**
           * Absent = passif WHILE (Boromir…). Présent = seuil temporaire
           * (Everyone Knows…).
           */
          expiresAtPhase?: AbilityEffectExpiry;
      }
    | {
          /**
           * Numéro de site temporaire d’un séide
           * (Marchand gondorien : +2 jusqu’au ralliement).
           */
          type: 'ADD_TEMP_SITE_NUMBER';
          target: AbilityTargetRef;
          value: number;
          expiresAtPhase: AbilityEffectExpiry;
      }
    | {
          type: 'WOUND';
          count: number;
          /** Aragorn 4P364 : N = Hobbits unbound spotés. */
          countFromSpot?: boolean;
          target: AbilityTargetRef;
          excludeRingBearer?: boolean;
          /**
           * Éclat de Lame : si la cible est le Porteur, ajoute un
           * point-fardeau à la place de la blessure.
           */
          burdenIfRingBearer?: boolean;
          /**
           * DNF : restreint les adversaires d’escarmouche
           * (`target: 'SKIRMISHING'` — Blade of Gondor, Poêle…).
           */
          match?: string[][];
          /** Ex. Hobbiton Market : séides non-lurker. */
          excludeKeywords?: CardKeyword[];
          /** Tous les matchs (Crags of Emyn Muil…). */
          all?: boolean;
          /**
           * Doorway to Doom : chaque joueur blesse N de **ses** personnages
           * (désignation séquentielle FP puis Ombre).
           */
          eachOwner?: boolean;
          /**
           * Westemnet Village : N = nombre d’alliés en jeu ; le FP assigne
           * lui-même ces blessures à ses compagnons (même pending Doorway,
           * mais `companionsOnly` et pas de passage à l’Ombre).
           */
          perAlly?: boolean;
          /**
           * Adversaires d’escarmouche d’un personnage (They Stole It : Gollum ;
           * Courroux Sanguinaire : `COST_TARGET` = Homme pillard affaibli).
           */
          involving?: string[][] | 'COST_TARGET';
          /** Blessures ×N si la cible a cette culture. */
          countIfCulture?: { culture: CardCulture; count: number };
      }
    | {
          /** Renvoie une carte en jeu dans la main de son propriétaire. */
          type: 'RETURN_TO_HAND';
          target: AbilityTargetRef;
      }
    | {
          /**
           * Remet en main les attachements du hôte (Gríma Wormtongue…).
           * `host` = compagnon désigné (souvent COST_TARGET).
           * `filter` = ex. Free Peoples cards only.
           */
          type: 'RETURN_ATTACHMENTS_TO_HAND';
          host: AbilityTargetRef;
          filter?: string[][];
      }
    | {
          /**
           * Pose / remplace le prochain site hors déplacement (Mere…).
           * Cible = id dans le sitesDeck du joueur qui active.
           * Si le prochain est déjà là : remplace (transfert attachés/stack).
           */
          type: 'PLAY_NEXT_SITE';
          from: 'SITES_DECK';
      }
    | {
          /**
           * Interdit l’affectation jusqu’à expiry (Shelob Her Ladyship…).
           * Désignation d’un compagnon.
           */
          type: 'FORBID_ASSIGN';
          target: AbilityTargetRef;
          expiresAtPhase: AbilityEffectExpiry;
      }
    | {
          /**
           * Affectation forcée (Saruman / Orthanc Champion…).
           * FP peut affaiblir le compagnon pour empêcher.
           * `COST_TARGET` = séide désigné au coût (spot).
           */
          type: 'FORCE_ASSIGN';
          minion: AbilityTargetRef | 'COST_TARGET';
          companion: AbilityTargetRef;
          excludeRingBearer?: boolean;
          /**
           * Empêcher : affaiblir le compagnon ciblé, ou défausser
           * un compagnon dissocié (Southron Commander…).
           */
          fpMayPrevent?:
              | { exert: true }
              | { discardUnboundCompanion: true };
      }
    | {
          /** Affaiblir (exert) une cible — effet, pas coût. */
          type: 'EXERT';
          count: number;
          target: AbilityTargetRef;
          /** Tous les matchs (each minion skirmishing must exert). */
          all?: boolean;
          /**
           * Affaiblir N cibles distinctes, 1 fois chacune
           * (Isildur RB : « exert 3 companions » dans un choix forcé).
           * `count` reste le nombre d’affaiblissements par cible (1).
           */
          multiCount?: number;
          /**
           * Résistance effective maximale (inclus) — Neekerbreekers
           * « each other » (séides exclus : pas de résistance).
           */
          maxResistance?: number;
          /**
           * Long Battle Bow… : le FP désigne et affaiblit (`pendingFpDiscard`
           * kind EXERT) — pas le joueur qui a joué la carte.
           */
          chooser?: 'FREE_PEOPLE';
      }
    | {
          /**
           * Exhaust : blesser jusqu’à 1 vitalité restante (CR).
           * « Exhaust a companion / minion ».
           */
          type: 'EXHAUST';
          target: AbilityTargetRef;
          excludeRingBearer?: boolean;
          /** FP peut ajouter N fardeaux pour empêcher (Can You Protect Me…). */
          fpMayPrevent?: { addBurdens: number };
      }
    | {
          type: 'ADD_TWILIGHT';
          count: number;
          /** +count × max(0, compagnons − seuil) (Fortress of Orthanc…). */
          perCompanionOver?: number;
          /** +count par carte en jeu matchant (Fangorn Glade — armes PL…). */
          perInPlay?: string[][];
          /** +count × cultures distinctes spotables (Gate of Mordor…). */
          perDistinctCulture?: boolean;
          /**
           * Demoralized : si tu peux spotter `min` cartes matchant `target`,
           * utiliser `count` à la place du crépuscule de base.
           */
          countIfSpot?: {
              target: string[][];
              min?: number;
              count: number;
          };
      }
    | {
          /** Ajoute N fardeaux au joueur FP (contraintes de Porteur alternatif…). */
          type: 'ADD_BURDENS';
          count: number;
      }
    | {
          /**
           * Choix forcé entre N suites d’effets (add 3 burdens or wound twice…).
           * Runtime : `pendingForcedChoice` + toaster, pas d’auto-application.
           * `chooser` : qui décide (défaut OWNER ; OPPONENT = adversaire de la source).
           * Aussi : choix d’effet après un coût d’une capacité activée (Seeing Stone…).
           */
          type: 'CHOOSE_ONE';
          chooser?: 'OWNER' | 'OPPONENT' | 'FREE_PEOPLE';
          title?: string;
          message?: string;
          options: {
              label: string;
              effects: AbilityEffect[];
              /**
               * Option légale seulement si le personnage du CANCEL_SKIRMISH
               * a plus de vitalité que la somme des séides de son escarmouche
               * (Sneaking!…).
               */
              requiresMoreVitalityThanSkirmishingMinions?: boolean;
              /** Option légale seulement au site courant ayant ce mot-clé. */
              requiresAtSiteKeyword?: CardKeyword;
          }[];
      }
    | {
          /**
           * « If that X wins this skirmish, you may … » (Hope is Kindled) :
           * arme `tempWinFollowUp` sur la cible (même désignation que
           * l’effet précédent) pour le combat actif.
           */
          type: 'ARM_WIN_FOLLOW_UP';
          target: AbilityTargetRef;
          effects: AbilityEffect[];
          optional?: boolean;
          /** Clause EN imprimée (alignée sur le gametext pour le toaster). */
          text?: string;
      }
    | {
          type: 'PREVENT_WOUND';
      }
    | {
          /** Empêche la défausse en cours (ABOUT_TO_DISCARD). */
          type: 'PREVENT_DISCARD';
      }
    | {
          /** Empêche un fardeau en cours d’ajout (ABOUT_TO_ADD_BURDEN). */
          type: 'PREVENT_BURDEN';
      }
    | {
          type: 'WEAR_RING';
          expiresAtPhase: AbilityEffectExpiry;
          replaceWoundWithBurdens: number;
          onlyInSkirmish?: boolean;
          strengthBonus?: number;
      }
    | {
          type: 'ALLOW_SKIRMISH';
          target: AbilityTargetRef;
      }
    | {
          type: 'MAKE_RING_BEARER';
          resistance: number;
      }
    | {
          /**
           * A Shadow Rises : cette condition devient un séide (force / vitalité /
           * mots-clés) jusqu’au début du regroupement ; reste aussi une situation.
           * Déplacée du soutien vers le champ de bataille.
           */
          type: 'BECOME_MINION';
          strength: number;
          vitality: number;
          keywords?: CardKeyword[];
          culture?: CardCulture;
          /** Race imprimée du séide animé (Pallando Deceived : Wizard). */
          race?: string;
          cannotBearCards?: boolean;
          /** Pallando / Radagast Deceived : ne peut pas prendre de blessures. */
          cannotTakeWounds?: boolean;
          expiresAtPhase: AbilityEffectExpiry;
          stillCondition?: boolean;
      }
    | {
          /** Retire tous les jetons de culture de la cible (souvent SELF). */
          type: 'CLEAR_CULTURE_TOKENS';
          target: AbilityTargetRef;
      }
    | {
          /**
           * Passif While : confère un terrain à un site du chemin
           * (Final Strike : site 9 = montagne ; Suffered Much Loss : tous).
           */
          type: 'GRANT_SITE_KEYWORD';
          keyword: CardKeyword;
          /** Emplacement Standard 1–9 ; omis = tout le chemin. */
          siteNumber?: number;
          /**
           * Uniquement le site courant de la Compagnie
           * (Skulking Goblin…).
           */
          currentSite?: boolean;
      }
    | {
          /** Annule l’effet d’une capacité en cours (coût déjà payé). */
          type: 'CANCEL_ABILITY_EFFECT';
      }
    | {
          /**
           * Bâton de Saroumane : ignore cannotBeAssigned / cannotTakeArchery
           * sur la cible jusqu’à expiresAtPhase.
           */
          type: 'SUPPRESS_CHARACTER_PLAY_RESTRICTIONS';
          target: AbilityTargetRef;
          expiresAtPhase: AbilityEffectExpiry;
      };

export type AbilityTrigger =
    | {
          type: 'ABOUT_TO_WOUND';
          target: AbilityTargetRef;
          inSkirmish?: boolean;
          /** « who has resistance N or more » (Hrothlac…). */
          minResistance?: number;
          /** « another … » — pas la source elle-même (Milice du Piquet). */
          excludeSource?: boolean;
      }
    | {
          /**
           * Carte sur le point d’être défaussée (Scouring…).
           * `byShadowCard` : seulement si la cause est une carte Ombre.
           */
          type: 'ABOUT_TO_DISCARD';
          target: AbilityTargetRef;
          byShadowCard?: boolean;
      }
    | {
          /**
           * Fardeaux sur le point d’être ajoutés (Tolman Cotton…).
           * `byShadowCard` : seulement si la cause est une carte Ombre.
           */
          type: 'ABOUT_TO_ADD_BURDEN';
          byShadowCard?: boolean;
      }
    | {
          /**
           * Après un soin réel (Enquëa…). `byFreePeoples` = le joueur PL soigne.
           */
          type: 'HEAL';
          target: AbilityTargetRef;
          byFreePeoples?: boolean;
      }
    | {
          /**
           * Après un affaiblissement réel (Demoralized…).
           * Déclenché via `pendingExertQueue` / `tryOpenExertResponse`.
           */
          type: 'EXERTS';
          target: AbilityTargetRef;
      }
    | {
          /**
           * Sur le point d’appliquer l’effet d’une capacité spéciale
           * (coût déjà payé). Final Strike / Brawling Uruk…
           */
          type: 'ABOUT_TO_USE_ABILITY';
          /** Qui active la capacité ciblée. */
          usedBy?: 'FREE_PEOPLE' | 'SHADOW';
          /** Phases de la capacité (MANEUVER, ARCHERY…). */
          abilityPhases?: string[];
          /**
           * La source de la capacité doit matcher (ex. COMPANION).
           * Brawling Uruk : « special ability of a companion… ».
           */
          sourceTarget?: AbilityTargetRef;
          /** Résistance effective max de la source (Brawling Uruk ≤5). */
          resistanceAtMost?: number;
          /**
           * La capacité payée doit inclure un coût d’exert
           * (Rush of Steeds…).
           */
          requiresExertCost?: boolean;
      }
    | {
          /**
           * Après qu’une blessure a réellement été prise (pas fardeaux Anneau).
           * « during a skirmish » = activeSkirmishId posé (y compris résolution).
           */
          type: 'TAKES_WOUND';
          target: AbilityTargetRef;
          inSkirmish?: boolean;
          involving?: AbilityTargetRef;
      }
    | {
          type: 'WINS_SKIRMISH';
          winner: AbilityTargetRef;
          yours?: boolean;
          /** « … overwhelms a character » — victoire par submersion seulement. */
          byOverwhelm?: boolean;
          /** « While you can spot N threats… » (Mûmak Commander). */
          spotThreats?: number;
          /** « another … » — pas la source elle-même (Saccageur Oriental). */
          excludeSource?: boolean;
      }
    | {
          type: 'LOSES_SKIRMISH';
          loser: AbilityTargetRef;
          yours?: boolean;
          /** « … loses a skirmish involving a dunland Man » */
          involving?: AbilityTargetRef;
          /** « loses a fierce skirmish » — salve acharnée seulement. */
          fierce?: boolean;
      }
    | {
          type: 'WHEN_PLAYED';
          /** Si présent : n’applique que si N sites path ont ce mot-clé. */
          spotSiteKeyword?: { keyword: CardKeyword; count: number };
          /**
           * « When you play this minion at a plains site… » —
           * le site courant de la compagnie doit avoir ce terrain.
           */
          atSiteKeyword?: CardKeyword;
          /**
           * « When you play this possession on a minion that has a twilight
           * cost of N or more… » — coût crépusculaire de l’hôte (Weapon…).
           */
          hostMinTwilightCost?: number;
          /** Ignore si la carte est membre de la fellowship de départ. */
          exceptStartingFellowship?: boolean;
      }
    | {
          /**
           * À l’affectation (Mad Thing…) : le joueur indiqué assigne ce séide.
           * Effet auto (ex. force +3 jusqu’au regroupement).
           * Sans `by` : toute affectation (Wrathful Hillman…).
           * `toExhaustedCompanion` : uniquement si le compagnon assigné est
           * épuisé (Brutal Easterling…).
           */
          type: 'WHEN_ASSIGNED';
          by?: 'FREE_PEOPLE' | 'SHADOW';
          toExhaustedCompanion?: boolean;
          /** « resistance 5 or less » (Mountain Orc…). */
          companionMaxResistance?: number;
      }
    | {
          /**
           * Unferth : chaque fois que le FP assigne un compagnon/allié
           * à un séide matchant `to`, ce personnage est affaibli.
           */
          type: 'WHEN_FP_ASSIGNS_TO';
          to: string[][];
      }
    | {
          /**
           * Début d’un combat précis (selectSkirmish), pas la phase startOfSkirmish.
           * `involving` : SELF / BEARER / filtre — le combat doit impliquer cette carte.
           * `whileRingBearer` : uniquement si la source est le Porteur.
           */
          type: 'START_OF_SKIRMISH';
          involving: AbilityTargetRef;
          whileRingBearer?: boolean;
          /** « involving an Elf and a wounded minion » — second participant. */
          alsoInvolving?: AbilityTargetRef;
          alsoInvolvingWounded?: boolean;
      }
    | {
          /**
           * Début de phase de compagnie (Éclat de Lame : blesser le porteur).
           * Auto-appliqué, pas une fenêtre d’actions.
           */
          type: 'START_OF_FELLOWSHIP';
      }
    | {
          /**
           * Fin de tour (Dwarven Embassy / Spies… : défausse this).
           * Appliqué à l’entrée de `startOfFellowship` (tourour suivant).
           */
          type: 'END_OF_TURN';
          /** « at the end of your turn » — seulement le joueur qui vient de jouer. */
          yourTurn?: boolean;
          /**
           * Cité des Arbres : ne s’applique que si la compagnie ne s’est
           * pas déplacée plus d’une fois.
           */
          ifFellowshipMovedAtMostOnce?: boolean;
      }
    | {
          /** Each time you play a [classe]… (la carte jouée matche `played`). */
          type: 'YOU_PLAY';
          played: string[][];
          /**
           * Trollshaw : « on your companion » — la carte jouée doit être
           * attachée à un compagnon au moment du déclenchement.
           */
          onCompanion?: boolean;
          /**
           * Réagit aussi aux cartes de l’autre camp
           * (Rush of Steeds : condition Ombre jouée).
           */
          anyCamp?: boolean;
          /**
           * « during a skirmish involving this companion »
           * (Elfe Voilé).
           */
          duringSkirmishInvolving?: AbilityTargetRef;
      }
    | {
          /**
           * Passif While : vrai tant que la condition tient.
           * Pas un toaster — lu au calcul de stats.
           */
          type: 'WHILE';
          spot?: CostSelector[];
          /**
           * « When/While you cannot spot another X… » — vrai si aucun
           * sélecteur n’atteint son compte (excludeSource pour « another »).
           */
          cannotSpot?: CostSelector[];
          /**
           * Source / porteur sans blessure (Armure de la Citadelle…).
           * Attachment → porteur ; sinon la source.
           */
          unwounded?: boolean;
          spotTwilight?: number;
          /** « While you can spot N [culture] tokens » (cartes actives du joueur). */
          spotCultureTokens?: { culture: CultureTokenSpec; count: number };
          /**
           * « When there are N [culture] tokens here » (Scouring…) —
           * jetons sur la source elle-même.
           */
          tokensOnSelf?: { culture: CardCulture; count: number };
          /**
           * « While you can spot X [c1] tokens on this card and the same number
           * of [c2] tokens on [Card Name] » — vrai si min(self, other) ≥ 1.
           */
          matchingTokensOnNamedCard?: {
              selfCulture: CardCulture;
              otherCulture: CardCulture;
              otherCardTitle: string;
          };
          /** Adversaire(s) de l’escarmouche (While skirmishing a …). */
          skirmishing?: {
              target: string[][];
              /** Résistance effective ≤ N (Squad of Uruk-hai…). */
              resistanceAtMost?: number;
          };
          /** Attachement porté (While … bears a …). */
          bearing?: { target: string[][] };
          /** Compagnie sur un site portant ce mot-clé (terrains / Sanctuary). */
          atSiteKeyword?: CardKeyword;
          /**
           * Au moins un des terrains (Slippery as Fishes : mountain, river or underground).
           */
          atSiteKeywords?: CardKeyword[];
          /**
           * « While bearer is a ranger or at a river site… » (Gondorian Blade) :
           * vrai si le porteur a le mot-clé **ou** le site a le terrain.
           */
          bearerKeywordOrAtSiteKeyword?: {
              bearerKeyword: string;
              siteKeyword: CardKeyword;
          };
          /**
           * Vrai tant que la compagnie n’est PAS sur un site avec ce mot-clé
           * (« Discard The Balrog if not underground »).
           */
          unlessAtSiteKeyword?: CardKeyword;
          /** Spot N sites du chemin avec ce mot-clé. */
          spotSiteKeyword?: { keyword: CardKeyword; count: number };
          /** While no opponent controls a site… */
          noOpponentControlsSite?: boolean;
          /** While this card is stacked on a site you control… */
          stackedOnControlledSite?: boolean;
          /** While the fellowship is at the site hosting this attachment… */
          atAttachedSite?: boolean;
          /**
           * « While you can spot N burdens or N wounds on the Ring-bearer »
           * — vrai si fardeaux ≥ N OU blessures sur le Porteur ≥ N.
           */
          spotBurdensOrRingBearerWounds?: number;
          /**
           * « While the Ring-bearer is exhausted or you can spot N burdens »
           * (Voix du Traître…).
           */
          ringBearerExhaustedOrSpotBurdens?: number;
          /**
           * « While the Ring-bearer has resistance N or more… »
           * (Halbarad…) — résistance effective du Porteur.
           */
          ringBearerMinResistance?: number;
          /** « While you have initiative… » — propriétaire de la source. */
          hasInitiative?: boolean;
          /**
           * « While you have only 4 or 5 cards in hand… » (Cirion) —
           * taille de main du propriétaire entre min et max (inclus).
           */
          handSizeBetween?: { min: number; max: number };
          /**
           * « While you can spot a companion of strength N or more… »
           * (Wandering Hillman…). Force effective ; garde anti-récursion.
           */
          spotMinStrength?: { target: string[][]; min: number };
          /** « While you cannot spot N threats… » — menaces FP < N. */
          cannotSpotThreats?: number;
          /** « While you can spot N threats… » — menaces FP ≥ N. */
          spotThreats?: number;
          /**
           * « While [this / Name] is in region N… »
           * — vrai si la compagnie est en région N (sites 1–3 / 4–6 / 7–9).
           */
          inRegion?: 1 | 2 | 3;
          /**
           * « While a player can spot more companions than minions… »
           * (The Great Gates).
           */
          moreCompanionsThanMinions?: boolean;
          /**
           * « While you control this site… » — source = site contrôlé
           * (Nurn).
           */
          controlThisSite?: boolean;
          /**
           * Au moins un sélecteur spoté (OU).
           * Hill of Sight : 3 minions OU 6 companions.
           */
          spotAny?: CostSelector[];
          /**
           * « While another companion is assigned to a skirmish »
           * (Protecteur de la Lórien).
           */
          anotherCompanionAssignedToSkirmish?: boolean;
      }
    | {
          type: 'CHARACTER_DIES';
          target: AbilityTargetRef;
          /** « … killed in a skirmish » — mort hors combat (archerie…) exclue. */
          inSkirmish?: boolean;
          /** « … killed in a skirmish involving a Nazgûl » */
          involving?: AbilityTargetRef;
      }
    | {
          /** Site : Each time a follower is transferred to a character… */
          type: 'FOLLOWER_TRANSFERRED';
      }
    | {
          /** Site : When the fellowship moves to this site… */
          type: 'MOVES_TO';
          /** Uniquement si le site d’arrivée est dans cette région. */
          siteRegion?: 1 | 2 | 3;
          /** Uniquement si le site n’est PAS dans cette région. */
          unlessSiteRegion?: 1 | 2 | 3;
          /** Uniquement pendant un déplacement de regroupement. */
          duringRegroup?: boolean;
          /** Uniquement si le site courant est un sanctuaire (Imladris…). */
          requiresSanctuary?: boolean;
      }
    | {
          /** Site : When the fellowship moves from this site… */
          type: 'MOVES_FROM';
          /** Uniquement si le site quitté est dans cette région. */
          siteRegion?: 1 | 2 | 3;
          /** Uniquement si le site n’est PAS dans cette région. */
          unlessSiteRegion?: 1 | 2 | 3;
          /** Uniquement pendant un déplacement de regroupement. */
          duringRegroup?: boolean;
          /** Uniquement si le site courant est un sanctuaire. */
          requiresSanctuary?: boolean;
      }
    | {
          /** Each time the fellowship moves… (réponse optionnelle). */
          type: 'FELLOWSHIP_MOVES';
      }
    | {
          /**
           * Each time you lose initiative… (A Light in His Mind…).
           * Toaster via pendingWhenPlayed quand l’initiative FP bascule à faux.
           */
          type: 'LOSE_INITIATIVE';
      }
    | {
          /**
           * Après que le Porteur a mis l’Anneau Unique
           * (Uruk Spy…).
           */
          type: 'PUTS_ON_THE_ONE_RING';
      };

export interface Ability {
    id: string;
    phases: string[];
    cost: AbilityCost;
    effects: AbilityEffect[];
    source: 'SELF' | 'ATTACHMENT';
    /** Clause EN (parseur). */
    text?: string;
    /** Clause FR alignée au convert (bulles) ; fallback = génération depuis le modèle. */
    textFr?: string;
    omitFromArcheryTotal?: boolean;
    trigger?: AbilityTrigger;
    /** « you may » : choix du joueur (toaster), pas une résolution auto. */
    optional?: boolean;
    /**
     * Morannon etc. : chaque joueur peut (toaster FP puis Ombre).
     */
    eachPlayerMay?: boolean;
    /**
     * Réponse de site (« the Free Peoples player may… ») : qui peut l’activer.
     * Défaut si omis sur un site = FREE_PEOPLE.
     */
    responsePlayer?: 'FREE_PEOPLE' | 'SHADOW';
    /** Ex. Merry : seulement s’il n’est pas affecté à un combat. */
    requiresUnassigned?: boolean;
    /** Ex. Léofric : seulement s’il est affecté à un combat. */
    requiresAssigned?: boolean;
    /**
     * Expanding Marshland : activable seulement si
     * (séides en jeu + jetons de crépuscule) ≤ cette valeur.
     */
    requiresMinionsPlusTwilightAtMost?: number;
    /**
     * Capacité utilisable seulement si la carte est empilée
     * sur un site contrôlé par son propriétaire (play from stack).
     */
    requiresStackedOnControlledSite?: boolean;
    /**
     * Capacité utilisable seulement si la Compagnie est au site N
     * (chemin Standard 1–9 ; Final Strike…).
     */
    requiresAtSiteNumber?: number;
    /**
     * Capacité utilisable seulement si le site courant ≤ N
     * (Hobbit Intuition : sites 1 à 4).
     */
    requiresAtSiteNumberAtMost?: number;
    /**
     * Capacité utilisable seulement si le site courant ≥ N
     * (Hobbit Intuition : tout autre site → 5+).
     */
    requiresAtSiteNumberAtLeast?: number;
    /**
     * Capacité utilisable seulement si la Compagnie est sur un site
     * portant ce terrain (Madril forêt ; Gobelin inflexible souterrain…).
     */
    requiresAtSiteKeyword?: CardKeyword;
    /**
     * Capacité utilisable seulement si la Compagnie n’est **pas** sur un site
     * portant ce terrain (Incognito : hors dwelling…).
     */
    requiresNotAtSiteKeyword?: CardKeyword;
    /**
     * Capacité utilisable seulement si le prochain site de la Compagnie
     * porte ce terrain (Coureur des Plaines Orque…).
     */
    requiresNextSiteKeyword?: CardKeyword;
    /**
     * Attachement : activable seulement si le porteur a l’un de ces titres
     * (Sting : Bilbo ou Frodo…).
     */
    requiresBearerTitles?: string[];
    /**
     * « If bearer is an unbound Hobbit… » — le porteur doit matcher
     * au moins une branche (OU de ET).
     */
    requiresBearerFilters?: string[][];
    /**
     * « If there are N or more [filtres] cards in your discard pile »
     * (Chance Observation…).
     */
    requiresDiscardMatching?: {
        count: number;
        target: string[][];
    };
    /**
     * « If you have initiative… » en tête d’une capacité de phase
     * (Marchand gondorien…).
     */
    requiresInitiative?: boolean;
    /**
     * « While no opponent controls a site… » en tête d’une capacité
     * de phase (Gondor Still Stands : blessure début regroup).
     */
    requiresNoOpponentControlsSite?: boolean;
    /**
     * « (limit N) » — usages max de cette capacité par phase
     * (Sixth Level…).
     */
    limitPerPhase?: number;
}

export interface CardState {
    id: string;
    instanceId: string;
    /**
     * Numéro de collection imprimé (ex. `4R158`), conservé quand `id`
     * est mangé en instance unique (`p0-4R158-32-abc12`).
     */
    printedId?: string;

    // Objet de traductions multi-langues
    i18n?: CardI18nMap;

    // Champs de texte racine (facultatifs ou servant de valeurs par défaut si i18n est absent)
    title?: string;
    subtitle?: string;
    gameText?: string;
    loreText?: string;

    // Metadonnées & Média
    imageUrl?: string;
    kind: CardKind;
    culture: CardCulture;
    type: CardType;
    set: number;
    rarity: string;
    
    subtype?: CardSubtype;
    race?: CardRace | string;
    keywords?: Array<CardKeyword | string>;
    aidCost?: AidCost;
    isUnique: boolean;
    isFemale?: boolean;
    /** Peut être choisi comme Porteur (icône résistance anneau, etc.). */
    canBeRingbearer?: boolean;
    /** Alias legacy / tests : porteur de l’Anneau. */
    ringBearer?: boolean;
    // Mots-clés temporaires gagnés via une capacité
    tempKeywords?: TempKeywordModifier[];
    isActionable?: boolean;
    attachedViaAid?: boolean;

    // Mots-clés qu'une carte confère à son porteur lorsqu'elle est attachée (ex: un Arc qui donne 'ARCHER')
    grantsKeywords?: Array<CardKeyword | string>;
    /**
     * « When … is in your starting fellowship, twilight cost is -N »
     * Compte pour le plafond de construction (max 4), pas pour le pool.
     */
    startingFellowshipTwilightReduce?: number;
    /**
     * « This weapon may be borne in addition to 1 other hand weapon »
     * (Morgul Blade…) — autorise 2 armes de mêlée sur le même porteur.
     */
    allowsExtraHandWeapon?: boolean;

    // Statistiques & Coûts
    twilightCost?: number;
    strength?: number;
    vitality?: number;
    resistance?: number;
    minionSiteNumber?: number;
    /**
     * Mods temporaires du numéro de site (Marchand gondorien…).
     * Lu via `getEffectiveMinionSiteNumber`.
     */
    tempSiteNumberMods?: {
        id: string;
        value: number;
        expiresAtPhase: AbilityEffectExpiry;
    }[];
    /**
     * Demeure(s) d’allié (CSV « Ally Home Sites ») — ex. `["1"]`, `["4T"]`,
     * `["2T","8T"]` (CSV « 2T & 8T »). Affichage carte ; règles film à part.
     */
    home?: string[];
    signet?: CardSignet;

    // État dynamique en jeu
    attachments?: CardState[];
    /**
     * Cartes empilées sur cette carte (Web, Fragments de Narsil…).
     * Distinct de `site.stacked` (sites contrôlés).
     */
    stacked?: CardState[];
    /**
     * Rempli à la défausse d’un attachement : id du porteur d’où la carte
     * vient d’être retirée (Morgul Blade → encore trouver le séide).
     */
    detachedFromHostId?: string;
    attachedTo?: string | string[];
    phases?: string[];
    wounds?: number;
    /**
     * Blessures réellement prises dans l’escarmouche active
     * (plafond « pas plus de N blessures dans une escarmouche »).
     * Remis à zéro dès que l’identifiant d’escarmouche change.
     */
    skirmishWounds?: { skirmishId: string; count: number };
    /**
     * Jetons de culture sur cette carte (CR : place / reinforce / remove).
     * Une culture dominante par carte en pratique.
     */
    cultureTokens?: Partial<Record<CardCulture, number>>;
    isStartingMember?: boolean;
    isFaceDown?: boolean;
    omitFromArcheryTotal?: boolean;
    /** Peu hâtif : un effet d’affectation a autorisé ce personnage à combattre. */
    allowedToSkirmish?: boolean;
    /** Saruman etc. : ne peut pas être affecté à une escarmouche. */
    cannotBeAssignedToSkirmish?: boolean;
    /** Ne peut pas recevoir de blessures d’archerie. */
    cannotTakeArcheryWounds?: boolean;
    /**
     * Bâton de Saroumane : la 1ʳᵉ phrase (restrictions) ne s’applique plus
     * jusqu’à cette phase.
     */
    suppressCharacterPlayRestrictionsUntil?: AbilityEffectExpiry;
    /** Interdit d’affectation jusqu’à fin de tour / phase (Shelob…). */
    forbidAssignUntil?: AbilityEffectExpiry;
    /** Immunité aux blessures jusqu’à une phase (Faramir / prevent all wounds…). */
    forbidWoundsUntil?: AbilityEffectExpiry;
    /**
     * Seuil de submersion temporaire (Everyone Knows : factor 3).
     * Défaut règles = 2 (force adverse ≥ 2 × force).
     */
    tempOverwhelmFactor?: {
        factor: number;
        expiresAtPhase: AbilityEffectExpiry;
    };
    /**
     * Suite « si ce personnage gagne ce combat » (Hope is Kindled) :
     * offerte à la victoire du combat `skirmishId`.
     */
    tempWinFollowUp?: {
        skirmishId: string;
        effects: AbilityEffect[];
        optional: boolean;
        expiresAtPhase?: AbilityEffectExpiry;
        /** Carte d’origine (événement) : texte du toaster. */
        sourceCardId?: string;
        abilityId?: string;
        text?: string;
    };
    /**
     * Condition animée en séide (A Shadow Rises…) jusqu’à `expiresAtPhase`.
     * Snapshot pour restaurer le type / les stats au regroupement.
     */
    animatedMinion?: {
        expiresAtPhase: AbilityEffectExpiry;
        savedType: CardState['type'];
        savedStrength?: number;
        savedVitality?: number;
        savedKeywords?: Array<CardKeyword | string>;
        savedRace?: string;
        stillCondition?: boolean;
        cannotBearCards?: boolean;
        cannotTakeWounds?: boolean;
    };
    name?: string; // Si conservé pour compatibilité ou identification
    isDead?: boolean;
    isOverwhelmed?: boolean;
    actionPhases?: string[];
    abilities?: Ability[];
    toPlay?: CostOption[];
    /**
     * Condition / possession : « Plays on a site you control ».
     * Pose uniquement si `site.controlledBy ===` joueur actif.
     */
    requiresControlledSite?: boolean;
    /**
     * « If you have initiative…, you may play this card from your discard pile »
     * (7R61 / 7R63 / Gollum 7R58). `phase` restreint la fenêtre (ex. 'SHADOW') ;
     * `underDeckInsteadOfDiscard` : après résolution, la carte part sous la
     * pioche au lieu de rester dans la défausse.
     */
    playFromDiscard?: {
        requiresInitiative?: boolean;
        phase?: string;
        underDeckInsteadOfDiscard?: boolean;
    };
    /** Marqueur legacy / tests : carte considérée en jeu. */
    inPlay?: boolean;
    /** Alias legacy de jetons (préférer cultureTokens / wounds). */
    tokens?: Partial<Record<CardCulture | 'wound', number>> | number;
}

export interface PlayerProfile {
    name: string;
    avatar: string;
    faction: 'freePeoples' | 'shadow';
}

export interface PlayerState {
    profile: PlayerProfile;
    deck: CardState[];
    hand: CardState[];
    discard: CardState[];
    deadPile: CardState[];
    /** Cartes retirées du jeu (hors partie). */
    removedFromGame: CardState[];
    fellowshipArea: CardState[];
    supportArea: CardState[];
    currentSiteIndex: number;
    sitesDeck: SiteCardState[];
    burdens: number;
    threats: number;
    archeryTotal?: number;
    hasDiscardedInRegroup?: boolean;
}

export type SiteCardState = CardState & {
    /** Emplacement 1–9 une fois posé sur le chemin. */
    siteNumber?: number;
    /** Affichage legacy ; souvent synonyme de title issu du JSON. */
    name: string;
    twilightCost: number;
    gameText: string;
    ownerId: string;
    /**
     * Joueur qui contrôle le site (`0` / `1`). Distinct de `ownerId`
     * (propriétaire du deck d’aventure). Reste sur le chemin (UX Standard).
     */
    controlledBy?: string;
    /** Marqueur UI : site adverse (chemin miroir). */
    isOpponent?: boolean;
};
export interface PlayerMusterInfo {
    allowedCount: number;
    discardedCount: number;
    isDone: boolean;
}

export interface PlayerStartOfPhaseInfo {
    isDone: boolean;
}

export interface StartOfPhaseState {
    players: Record<string, PlayerStartOfPhaseInfo>;
}

export interface PendingPlay {
    playerId: string;
    card: CardState;
    handIndex: number;
    prompt: string;
}

export interface PendingWoundEvent {
    type: 'ABOUT_TO_WOUND';
    targetId: string;
    remaining: number;
}

export interface PendingTakesWoundEvent {
    type: 'TAKES_WOUND';
    targetId: string;
    skirmishId?: string;
}

export interface PendingWinsSkirmish {
    winnerIds: string[];
    skirmishId?: string;
    /** Au moins un perdant a été submergé dans cette résolution. */
    byOverwhelm?: boolean;
}

export interface PendingWinsSkirmishEvent extends PendingWinsSkirmish {
    type: 'WINS_SKIRMISH';
}

export interface PendingLosesSkirmish {
    loserIds: string[];
    skirmishId: string;
}

export interface PendingLosesSkirmishEvent extends PendingLosesSkirmish {
    type: 'LOSES_SKIRMISH';
}

export interface PendingCharacterDiesEvent {
    type: 'CHARACTER_DIES';
    deadCardId: string;
    /** Combat où le personnage est mort (Drawn to its Power…). */
    skirmishId?: string;
}

/** Effet d’annulation d’escarmouche engagé ; l’Ombre peut encore l’empêcher. */
export interface PendingCancelSkirmishEvent {
    type: 'ABOUT_TO_CANCEL_SKIRMISH';
    skirmishId: string;
    removeTwilight: number;
}

/** Menaces sur le point d’être ajoutées ; le FP peut blesser le Porteur. */
export interface PendingAddThreatsEvent {
    type: 'ABOUT_TO_ADD_THREATS';
    count: number;
}

/** Fardeaux sur le point d’être ajoutés (réponses type Tolman). */
export interface PendingAddBurdenEvent {
    type: 'ABOUT_TO_ADD_BURDEN';
    count: number;
    byShadowCard?: boolean;
}

/** Carte sur le point d’être défaussée (réponses type Scouring / Trample). */
export interface PendingDiscardEvent {
    type: 'ABOUT_TO_DISCARD';
    targetId: string;
    byShadowCard?: boolean;
    /** FP empêche en ajoutant N crépuscule (Trample…). */
    addTwilight?: number;
    /** FP empêche en ajoutant N fardeaux. */
    addBurdens?: number;
}

/** Soin réel effectué (réponses type Enquëa). */
export interface PendingHealEvent {
    type: 'HEAL';
    targetId: string;
    byFreePeoples?: boolean;
}

/** Affaiblissement réel ; réponses type Demoralized. */
export interface PendingExertsEvent {
    type: 'EXERTS';
    targetId: string;
}

/** Exhaust engagé ; le joueur FP peut encore l’empêcher (fardeaux). */
export interface PendingExhaustEvent {
    type: 'ABOUT_TO_EXHAUST';
    targetId: string;
    addBurdens: number;
}

/** Affectation forcée ; le FP peut encore empêcher. */
export interface PendingForceAssignEvent {
    type: 'ABOUT_TO_FORCE_ASSIGN';
    minionId: string;
    companionId: string;
    /** Défausser un compagnon dissocié (sinon : affaiblir le compagnon ciblé). */
    preventDiscardUnbound?: boolean;
}

export interface PendingFellowshipMovesEvent {
    type: 'FELLOWSHIP_MOVES';
}

/** Le Porteur vient de mettre l’Anneau Unique (Uruk Spy…). */
export interface PendingPutsOnTheOneRingEvent {
    type: 'PUTS_ON_THE_ONE_RING';
}

/**
 * Capacité spéciale sur le point de résoudre son effet (coût déjà payé).
 * Passer → apply ; Response CANCEL_ABILITY_EFFECT → jeter sans appliquer.
 */
export interface PendingUseAbilityEvent {
    type: 'ABOUT_TO_USE_ABILITY';
    sourceInstanceId: string;
    abilityId: string;
    actingPlayerId: string;
    effectTargetId?: string | string[];
    discardedHandIds?: string[];
    costChosenTargetId?: string | string[];
}

export type PendingEvent =
    | PendingWoundEvent
    | PendingTakesWoundEvent
    | PendingWinsSkirmishEvent
    | PendingLosesSkirmishEvent
    | PendingCharacterDiesEvent
    | PendingCancelSkirmishEvent
    | PendingAddThreatsEvent
    | PendingAddBurdenEvent
    | PendingDiscardEvent
    | PendingHealEvent
    | PendingExertsEvent
    | PendingExhaustEvent
    | PendingForceAssignEvent
    | PendingFellowshipMovesEvent
    | PendingPutsOnTheOneRingEvent
    | PendingUseAbilityEvent;

export interface WoundQueueItem {
    targetId: string;
    count: number;
}

export interface ResponseWindow {
    isOpen: boolean;
    title?: string;
    /** Repli FR ; préférer `notice` côté UI. */
    message?: string;
    /** Consigne traduite localement (même modèle que statusNotice). */
    notice?: StatusNotice | null;
    activePlayerId: string;
    canPass?: boolean;
    passesCount?: number;
    /**
     * Capacités déjà jouées pour cet événement
     * (`instanceId::abilityId`) — une fois par occurrence « each time ».
     */
    usedResponseKeys?: string[];
}

/** Issue de la partie (2 joueurs). Une fois posé, les coups de jeu sont gelés. */
export interface GameResult {
    winnerSide: 'FREE_PEOPLES' | 'SHADOW';
    reason: 'CORRUPTION' | 'RING_BEARER_KILLED' | 'SITE_NINE';
    winnerPlayerId: string;
    winnerName: string;
    ringBearerName: string;
    ringBearerIsFemale?: boolean;
    /** Phrase narrative (Porteur + cause). Titre = selon le joueur qui regarde. */
    detail: string;
    /** Voile fermé : plateau visible mais toujours figé. */
    overlayDismissed?: boolean;
}

/** Carte citée dans le journal (lien + vignette + zoom au survol). */
export type JournalCardRef = {
    /** Id catalogue (`printedId` / `id` source). */
    catalogId: string;
    label: string;
    imageUrl?: string;
    orientation?: 'portrait' | 'landscape';
    /**
     * Vignette dans le fil : oui pour une carte **jouée**,
     * non pour une compétence (lien seul). Défaut = true.
     */
    showThumb?: boolean;
};

/** Entrée de journal — `vous` si le spectateur est `actorId`. */
export type JournalEntry = {
    actorId?: string;
    /** Avatar du joueur au moment du fait (snapshot). */
    actorAvatar?: string;
    vous?: string;
    named: string;
    /**
     * Fait structuré : chaque client traduit avec sa langue UI.
     * `vous` / `named` restent le repli FR.
     */
    notice?: JournalNotice;
    /**
     * Si présent : rendu riche avec lien carte
     * (« a joué » / « a utilisé »). Vignette selon `showThumb`.
     */
    playedCard?: JournalCardRef;
    /** Marqueur de phase (style distinct dans le fil). */
    kind?: 'phase';
    /** Clé TRANSLATIONS.phase : FELLOWSHIP, SHADOW… */
    phaseKey?: string;
};

export interface GameState {
    fpPlayerId: string;
    /** Alias / tests (préférer ctx.phase). */
    currentPhase?: string;
    /** Alias legacy du chemin d’aventure (préférer path). */
    adventurePath?: (SiteCardState | null)[];
    twilightPool: number;
    /** Fin de partie — si défini, plus de coups (hors dismiss overlay / DEV). */
    gameResult?: GameResult;
    currentSiteIndex?: number;
    tempModifiers?: StatModifier[];
    /**
     * Interdiction temporaire d’actions de combat (Concealment…)
     * jusqu’à la fin du combat actif.
     */
    tempSkirmishActionBans?: {
        who: 'OPPONENT' | 'ALL' | 'FREE_PEOPLE' | 'SHADOW';
        ownerId: string;
        events?: boolean;
        specialAbilities?: boolean;
        skirmishId?: string;
        expiresAtPhase: 'SKIRMISH';
    }[];
    /**
     * Bonus / malus de limite de déplacement temporaires
     * (Elendil : +1 jusqu’à fin de tour).
     */
    tempMoveLimitMods?: {
        id: string;
        value: number;
        min?: number;
        expiresAtPhase: AbilityEffectExpiry;
    }[];
    currentSite?: number;
    movesThisTurn?: number;
    /**
     * Snapshot fin de tour (avant reset) — Cité des Arbres.
     * `endedTurnPlayerId` = joueur FP dont le tour vient de s’achever.
     */
    movesAtTurnEnd?: number;
    endedTurnPlayerId?: string;
    /** Dernière carte jouée (événement Elfe Voilé…). */
    lastPlayedCardId?: string;
    /**
     * Effet « choose to move again » (No Retreat…) : en FP_DECISION,
     * le joueur FP ne peut pas terminer le tour tant que moves < 2.
     */
    forceChooseMoveAgain?: boolean;
    /**
     * Breeding pit of Isengard : un hunter minion a déjà été joué
     * cette phase d’Ombre (réinitialisé en début d’Ombre).
     */
    hunterMinionPlayedThisShadowPhase?: boolean;
    /**
     * Usages de capacités à `limitPerPhase` cette phase
     * (clé `instanceId::abilityId`). Remis à zéro en début de phase.
     */
    abilityUsesThisPhase?: Record<string, number>;
    /**
     * Shores of Nen Hithoel : la compagnie ne peut plus avancer
     * ce tour (réinitialisé en fin de tour).
     */
    preventMoveAgain?: boolean;
    path: (SiteCardState | null)[];
    battlefield: CardState[];
    musterState?: {
        players: Record<string, PlayerMusterInfo>;
    };
    maneuverStep?: 'MANEUVER_START' | 'MANEUVER_ACTIONS';
    startOfPhaseState?: StartOfPhaseState;
    /**
     * Sanctuaire (sites 3 et 6) : jusqu’à 5 blessures à soigner au début
     * de la compagnie. Le joueur répartit comme il veut, ou valide à 0.
     */
    sanctuaryHeal?: { remaining: number };
    players: Record<string, PlayerState>;
    awaitingSiteSelection: boolean;
    isFierceAssignment?: boolean;
    pendingFierceAssignment?: boolean;
    statusMessage: string;
    /**
     * Consigne structurée (clé + params) : chaque client traduit localement.
     * `statusMessage` reste le repli FR (journal / outils / DEV).
     */
    statusNotice?: StatusNotice | null;
    /**
     * Journal de partie (faits passés). Pas de consignes ni d’« en attente ».
     * Le fil chat UI lit ceci + les messages joueur.
     * `actorId` + `vous` : le client local affiche « Vous … ».
     */
    journalLog?: JournalEntry[];
    /**
     * Compteur monotone des lignes journal (ne redescend pas au plafonnage).
     * Sert à l’UI : sous le plafond, `journalLog.length` reste fixe et ne
     * suffit plus à détecter les nouvelles lignes.
     */
    journalSeq?: number;
    activeSkirmishId?: string;
    actionWindow?: ActionWindow;
    pendingEvent?: PendingEvent;
    /** Victoire d’escarmouche en attente : s’ouvre après la file de blessures. */
    pendingWinsSkirmish?: PendingWinsSkirmish;
    pendingLosesSkirmish?: PendingLosesSkirmish;
    /** Morts en attente d’une éventuelle fenêtre CHARACTER_DIES. */
    pendingDeathQueue?: string[];
    responseWindow?: ResponseWindow;
    /**
     * Événement de réponse suspendu le temps de résoudre des blessures
     * créées par une réponse (Tu es un menteur pendant WINS_SKIRMISH…).
     */
    suspendedResponse?: {
        event: PendingEvent;
        usedResponseKeys: string[];
        activePlayerId: string;
    };
    wearingTheOneRing?: {
        expiresAtPhase: AbilityEffectExpiry;
        replaceWoundWithBurdens: number;
        onlyInSkirmish?: boolean;
        strengthBonus?: number;
    };
    /**
     * File : le Porteur vient de mettre l’Anneau — ouvrir les réponses
     * `PUTS_ON_THE_ONE_RING` dès que l’événement courant est clos.
     */
    pendingPutsOnTheOneRing?: boolean;
    woundQueue?: WoundQueueItem[];
    /** Blessures réellement prises — réponses « each time … takes a wound ». */
    takesWoundQueue?: { targetId: string; skirmishId?: string }[];
    /** Soins réels — réponses « each time the Free Peoples player heals… ». */
    pendingHealQueue?: { targetId: string; byFreePeoples?: boolean }[];
    /** File « each time a companion exerts » (Demoralized…). */
    pendingExertQueue?: { targetId: string }[];
    skirmishes: SkirmishState[];
    archeryState?: ArcheryState;
    assignmentStep?: 'ACTIONS' | 'FP_ASSIGN' | 'SHADOW_ASSIGN' | 'COMPLETED';
    archeryAssignStep?: 'FP' | 'SHADOW' | undefined;
    lastWoundedCardIds?: string[];
    lastExertedCardIds?: string[];
    lastHealedCardIds?: string[];
    pendingPhaseEnd?: boolean;
    /** Après une réponse (ex. each-time fellowship moves), reprendre cette phase. */
    pendingPhaseAfterResponse?: string;
    /** Archerie : une réponse est ouverte, reprendre l’attribution ou clore après. */
    archeryAfterResponses?: 'END' | 'SHADOW_ASSIGN';
    /** Action de phase (archerie, combat…) qui a ouvert une fenêtre de réponse : céder la priorité une fois les réponses closes. */
    pendingActionYieldPlayerId?: string;
    nextPhase?: string;
    pendingDeadCardIds?: string[];
    archeryWoundsToAssign?: number;
    /** Blessures à assigner aux compagnons après une mort (menaces converties). */
    threatWoundsToAssign?: number;
    regroupStep?:
        | 'MUSTER_STEP'
        | 'START_OF_REGROUP'
        | 'ACTION_WINDOW'
        | 'SHADOW_REFILL'
        | 'FP_DECISION'
        | 'FP_REFILL';
    fellowshipCardsDrawn: number;
    pendingPlay?: PendingPlay;
    /** Choix optionnel « When you play » (you may…). */
    pendingWhenPlayed?: {
        playerId: string;
        sourceInstanceId: string;
        abilityId: string;
        phase?: string;
        /**
         * Trollshaw Forest : la source est un **site** (pas une carte en jeu).
         * `sourceInstanceId` porte alors la clé du site sur le chemin.
         */
        fromSite?: boolean;
        /**
         * Capacité hors `source.abilities` (suite de victoire Hope is
         * Kindled…) : appliquée telle quelle.
         */
        syntheticAbility?: Ability;
        /** Carte dont le gametext fournit la clause du toaster. */
        clauseCardId?: string;
        /**
         * Compagnon venant d’être affecté (Cimeterre du Mordor…) :
         * cible figée de l’effet, pas une désignation libre.
         */
        assignedCompanionId?: string;
    };
    /**
     * YOU_PLAY qui nécessitent une désignation pendant qu’un autre
     * pendingWhenPlayed est déjà ouvert (Throne après when-played Saruman…).
     */
    pendingYouPlayQueue?: {
        playerId: string;
        sourceInstanceId: string;
        abilityId: string;
        phase?: string;
        syntheticAbility?: Ability;
        clauseCardId?: string;
    }[];
    /**
     * Capacité optionnelle du site courant en début de phase
     * (Dammed Gate-stream… — toaster Activer / Passer, pas de bouton site).
     */
    pendingSiteStartAbility?: {
        playerId: string;
        siteInstanceId: string;
        abilityId: string;
        phase?: string;
    };
    /**
     * Capacité optionnelle « When the fellowship moves to this site… »
     * (City of Kings, Caves of Aglarond — toaster Activer / Passer).
     */
    pendingSiteMoveAbility?: {
        playerId: string;
        siteInstanceId: string;
        abilityId: string;
        /** Phase à lancer après le choix (ex. startOfShadow). */
        pendingPhaseAfterSiteMove?: string;
        /**
         * Moria Guardroom / Osgiliath Reclaimed : effet optionnel du site
         * **quitté** (déclenché AVANT le déplacement, pas à l’arrivée).
         * Le site source n’est plus le site courant au moment du choix.
         */
        fromDeparture?: boolean;
    };
    /**
     * Déplacement suspendu pendant le choix du site **quitté** : la suite
     * à reprendre quand le choix (Activer / Passer) est résolu.
     */
    pendingSiteDepartureContinuation?:
        | { kind: 'PLAY_SITE'; siteId: string; targetIndex: number }
        | { kind: 'END_FELLOWSHIP_PHASE' }
        | { kind: 'MOVE_NEXT_SITE' };
    /**
     * Capacité de phase de site en toaster (Shores of Nen Hithoel…).
     * Une offre par phase d’Ombre dès que le Spot est vrai.
     */
    pendingSitePhaseAbility?: {
        playerId: string;
        siteInstanceId: string;
        abilityId: string;
    };
    /**
     * Famille sites « Shadow: play… » (Buckland…) : la carte (Nazgûl) est
     * jouée, il reste un effet désigné à choisir par le joueur qui active.
     */
    pendingSitePhaseDesignation?: {
        playerId: string;
        siteInstanceId: string;
        abilityId: string;
        /** Index du premier effet restant à appliquer. */
        effectIndex: number;
    };
    /** Toaster site phase déjà tranché (Activer ou Passer) ce tour d’Ombre. */
    sitePhaseAbilityOfferedThisPhase?: boolean;
    /**
     * Isengard Ruined : après transfert de suivant, Ombre may exert ×2.
     */
    pendingSiteFollowerTransfer?: {
        playerId: string;
        siteInstanceId: string;
        abilityId: string;
    };
    /**
     * Après coût / effet Ombre : FP doit désigner (Dol Guldur défausse ;
     * Long Battle Bow affaiblissement…).
     */
    pendingFpDiscard?: {
        playerId: string;
        sourceInstanceId: string;
        abilityId: string;
        /** Défaut DISCARD (compat Dol Guldur). */
        kind?: 'DISCARD' | 'EXERT';
    };
    /**
     * Affectation forcée : FP choisit un compagnon dissocié à défausser
     * pour empêcher (plusieurs candidats).
     */
    pendingForceAssignPreventDiscard?: {
        playerId: string;
        minionId: string;
        companionId: string;
    };
    /**
     * Falls of Rauros : le FP place une carte de sa pile de mort hors jeu.
     */
    pendingDeadPileRemoval?: {
        playerId: string;
        siteInstanceId: string;
        abilityId: string;
        /** Phase à lancer après le choix. */
        pendingPhaseAfter?: string;
    };
    /**
     * Doorway to Doom : chaque joueur assigne N blessures à ses personnages.
     */
    pendingSiteCharacterWounds?: {
        playerId: string;
        remaining: number;
        /** Joueurs suivants (après le courant). */
        queue: string[];
        pendingPhaseAfter?: string;
        /** Westemnet : seules les cartes COMPANION sont ciblables. */
        companionsOnly?: boolean;
    };
    /**
     * Choix forcé (contrainte Porteur alternatif en début d’escarmouche…).
     * Bloque la fenêtre d’actions jusqu’à résolution.
     */
    pendingForcedChoice?: {
        playerId: string;
        sourceInstanceId: string;
        abilityId: string;
        skirmishId?: string;
        /** Titre toaster (site / événement…). */
        title?: string;
        message?: string;
        /** Snapshot des options (événement déjà défaussé, etc.). */
        options?: {
            label: string;
            effects: AbilityEffect[];
        }[];
        /** Option choisie en attente de défausse main. */
        pendingOptionIndex?: number;
        needsHandDiscard?: number;
        /** DNF des cartes de main défaussables pour `needsHandDiscard`. */
        needsHandDiscardFilters?: string[][];
        /** Option choisie en attente de N cibles à affaiblir (désignation plateau). */
        needsExertTargets?: number;
        /**
         * Cible d’effet déjà désignée avant le CHOOSE_ONE
         * (Make an Orc… dans les options).
         */
        effectChosenTargetId?: string;
        /**
         * Joueur qui a activé la capacité (pas forcément le chooser).
         * Après résolution : lui cède la priorité.
         */
        actingPlayerId?: string;
        /**
         * Choix d’effet d’une capacité optionnelle : Échap / Annuler
         * abandonne sans payer le coût.
         */
        cancelable?: boolean;
        /** Coût reporté jusqu’au choix d’effet (si `cancelable`). */
        unpaidCost?: AbilityCost;
        costChosenTargetId?: string | string[];
        costDiscardedHandIds?: string[];
        /**
         * Événement joué avec choix annulable : à l’Annuler, retirer de la
         * défausse, rendre en main, et appliquer `twilightDelta` au pool.
         */
        cancelRestoreEvent?: {
            playerId: string;
            /** FP a ajouté le coût → delta négatif ; Ombre a retiré → delta positif. */
            twilightDelta: number;
        };
        /**
         * Choix de coût « To play » avant pose : carte encore en main.
         * À la résolution → rejouer avec `toPlayOptionIndex`.
         */
        resumePlayCard?: {
            cardIndex: number;
            cardInstanceId: string;
            chosenTargetId?: string | string[];
            toilExertIds?: string[];
            discardedHandIds?: string[];
            /** Index dans `card.toPlay` pour chaque bouton du toaster. */
            toPlayIndices: number[];
            /** attachCard : porteur / site déjà désigné. */
            attachTargetId?: string;
            costTargetId?: string;
            kind: 'PLAY' | 'ATTACH' | 'FROM_DISCARD';
        };
    };
    /**
     * Révélation de cartes (Hidden Knowledge, Slippery as Fishes…) :
     * grille à valider avant effets différés.
     */
    pendingReveal?: {
        zone: 'DECK_TOP' | 'HAND';
        /** Spectateur d’origine (qui découvre / peut défausser). Les deux joueurs valident. */
        viewerId: string;
        /** Propriétaire des cartes révélées. */
        subjectPlayerId: string;
        /**
         * Alias historique = viewerId (Hidden Knowledge / UI).
         * @deprecated préférer viewerId
         */
        playerId: string;
        /**
         * Alias historique = subjectPlayerId pour DECK_TOP.
         * @deprecated préférer subjectPlayerId
         */
        opponentId: string;
        sourceInstanceId: string;
        abilityId: string;
        cardIds: string[];
        /** Situation déjà désignée pour les jetons FP (si plusieurs). */
        conditionId?: string;
        perShadowCard?: { type: 'ADD_THREATS'; count: number };
        perFreePeoplesCard?: {
            type: 'PLACE_CULTURE_TOKEN';
            culture: CardCulture;
            onConditionWithToken: true;
        };
        /** Laisser les cartes révélées sur la pioche (Rúmil…). */
        keepOnTop?: boolean;
        /** Si une carte révélée a cette culture, mot-clé temporaire sur la source. */
        thenIfCulture?: {
            culture: CardCulture;
            keyword: CardKeyword;
            expiresAtPhase: AbilityEffectExpiry;
        };
        /** Effets après validation (révélation de main). */
        aftermath?: {
            putHandUnderDeck?: 'SHADOW' | 'FREE_PEOPLE';
            discardSource?: boolean;
            mayDiscardOne?: boolean;
        };
        /** Joueurs qui ont déjà validé la consultation. */
        confirmedBy?: string[];
        /** Défausse choisie, appliquée après les deux validations. */
        chosenDiscardId?: string;
        /** Concertation : bonus après désignation, pose sous la pioche. */
        thenAddTempStat?: {
            targetId?: string;
            target: AbilityTargetRef;
            valuePerCard: number;
            expiresAtPhase: AbilityEffectExpiry;
            sourceTitle?: string;
            sourceCardId?: string;
            abilityId?: string;
        };
        placeBottomAnyOrder?: boolean;
        /** Après validation : désigner l’Elfe du bonus (pas le spot). */
        choosingBonusTarget?: boolean;
        /** Après validation : le spectateur ordonne les cartes sous la pioche. */
        ordering?: boolean;
        orderIds?: string[];
    };
    setupState?: {
        bids: Record<string, number | null>;
        auctionWinnerId?: string;
        mulligans: Record<string, boolean | null>;
        /** Antichambre : chaque siège pose son deck. */
        loadouts?: Record<
            string,
            { ready: boolean; deckName?: string }
        >;
        /**
         * Format de table de la partie (choix de l’hôte).
         * Chaque deck doit être légal dans ce format. Id = GameFormatId.
         */
        matchFormat?: string;
        step:
            | 'LOBBY'
            | 'BIDDING'
            | 'CHOOSING_FIRST'
            | 'AWAITING_SITE'
            | 'MULLIGAN'
            | 'COMPLETE';
    };
    mulliganChoices?: Record<string, 'kept' | 'mulliganed' | null>;
}

export interface ActionWindow {
    isOpen: boolean;
    title?: string;
    message?: string;
    activePlayerId: string; // Ex: '0' ou '1'
    passedPlayers2?: string[]; // Tableau pour suivre qui a fait "Passer" (ex: ['0'])
    canPass?: boolean; // Permet de choisir si le bouton "Passer" est affiché
    passesCount?: number;
}

export interface SkirmishState {
    id: string; // Ex: 'skirmish_comp_01'
    companionId: string; // ID de la carte du compagnon ciblée
    minionIds: string[]; // Liste des IDs des cartes de séides affectés
    /** Legacy mono-séide — préférer `minionIds`. */
    minionId?: string;
    resolved?: boolean; // Utile pour la phase de combat suivante
}

/** Context fourni aux hooks de Phase (onBegin, onEnd, etc.) */
export type LotrPhaseContext = FnContext<GameState>;

/** Context fourni aux Moves du jeu (contient playerID) */
export interface LotrMoveContext extends FnContext<GameState> {
    playerID: string;
}

/** Identifiant de preset DEV (vide tant qu’aucune vague n’en a besoin). */
export type DevPresetType = string;

export interface ArcheryState {
    step?: 'ACTIONS' | 'FP_ASSIGN' | 'SHADOW_ASSIGN' | 'COMPLETE';
    fpTotal: number;
    shadowTotal: number;
    fpRemainingWounds: number;
    shadowRemainingWounds: number;
}

export interface TempKeywordModifier {
    keyword: CardKeyword;
    expiresAtPhase?: AbilityEffectExpiry;
    /** True = retire le mot-clé (ne l’ajoute pas). */
    suppress?: boolean;
}

// Structure du coût d'Aide pour les Followers
export interface AidCost {
    type: 'TWILIGHT' | 'THREAT' | 'BURDEN';
    amount: number;
}