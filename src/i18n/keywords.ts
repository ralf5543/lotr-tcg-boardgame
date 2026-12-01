import type { SupportedLanguage } from './languages';
export type KeywordInfo = { label: string; description: string };

type KeywordEntry = {
    label: Record<SupportedLanguage, string>;
    description: Record<SupportedLanguage, string>;
};

/** Description partagée des mots-clés « spot only » (pas d’effet propre). */
export const GENERIC_KEYWORD_DESCRIPTION: Record<SupportedLanguage, string> = {
    fr: 'Mot-clé générique, sans effet particulier.',
    en: 'Generic keyword with no special rules.',
    de: 'Allgemeines Schlüsselwort ohne besondere Wirkung.',
    it: 'Parola chiave generica, senza effetti particolari.',
    es: 'Palabra clave genérica, sin efecto especial.',
};

function entriesForLevels(
    levels: number[],
    keyOf: (n: number) => string,
    entryOf: (n: number) => KeywordEntry
): Record<string, KeywordEntry> {
    return Object.fromEntries(levels.map((n) => [keyOf(n), entryOf(n)]));
}

const ambushEntries = entriesForLevels([1, 2, 3, 5], (n) => `AMBUSH ${n}`, (n) => ({
    label: {
        fr: `Embuscade ${n}`,
        en: `Ambush ${n}`,
        de: `Hinterhalt ${n}`,
        it: `Imboscata ${n}`,
        es: `Emboscada ${n}`,
    },
    description: {
        fr: `${n} est ajouté à la réserve crépusculaire si le joueur des Peuples Libres affecte le séide avec ce mot-clé lors de la phase d'affectation.`,
        en: `Add ${n} to the twilight pool when the Free Peoples player assigns this minion during the assignment phase.`,
        de: `${n} wird dem Zwielichtvorrat hinzugefügt, wenn der Freie-Völker-Spieler diesen Diener in der Zuweisungsphase zuweist.`,
        it: `Aggiungi ${n} alla riserva crepuscolare se i Popoli Liberi assegnano questo servitore durante la fase di assegnazione.`,
        es: `Añade ${n} a la reserva crepuscular si los Pueblos Libres asignan a este esbirro durante la fase de asignación.`,
    },
}));

const damagePlusEntries = entriesForLevels([1, 2, 3, 4], (n) => `DAMAGE +${n}`, (n) => ({
    label: {
        fr: `Dégâts + ${n}`,
        en: `Damage +${n}`,
        de: `Schaden +${n}`,
        it: `Danni +${n}`,
        es: `Daño +${n}`,
    },
    description: {
        fr:
            n === 1
                ? 'Le personnage inflige 1 blessure supplémentaire en combat.'
                : `Le personnage inflige ${n} blessures supplémentaires en combat.`,
        en:
            n === 1
                ? 'This character deals 1 additional wound in a skirmish.'
                : `This character deals ${n} additional wounds in a skirmish.`,
        de:
            n === 1
                ? 'Dieser Charakter fügt im Kampf 1 zusätzliche Wunde zu.'
                : `Dieser Charakter fügt im Kampf ${n} zusätzliche Wunden zu.`,
        it:
            n === 1
                ? 'Questo personaggio infligge 1 ferita aggiuntiva in schermaglia.'
                : `Questo personaggio infligge ${n} ferite aggiuntive in schermaglia.`,
        es:
            n === 1
                ? 'Este personaje inflige 1 herida adicional en una escaramuza.'
                : `Este personaje inflige ${n} heridas adicionales en una escaramuza.`,
    },
}));

const defenderPlusEntries = entriesForLevels([1, 2, 3, 4], (n) => `DEFENDER +${n}`, (n) => ({
    label: {
        fr: `Défenseur + ${n}`,
        en: `Defender +${n}`,
        de: `Verteidiger +${n}`,
        it: `Difensore +${n}`,
        es: `Defensor +${n}`,
    },
    description: {
        fr:
            n === 1
                ? "Le personnage peut être affecté à 1 séide supplémentaire pendant la phase d'affectation."
                : `Le personnage peut être affecté à ${n} séides supplémentaires pendant la phase d'affectation.`,
        en:
            n === 1
                ? 'This character may be assigned to 1 additional minion during the assignment phase.'
                : `This character may be assigned to ${n} additional minions during the assignment phase.`,
        de:
            n === 1
                ? 'Dieser Charakter darf in der Zuweisungsphase 1 zusätzlichen Diener zugewiesen werden.'
                : `Dieser Charakter darf in der Zuweisungsphase ${n} zusätzlichen Dienern zugewiesen werden.`,
        it:
            n === 1
                ? 'Questo personaggio può essere assegnato a 1 servitore aggiuntivo durante la fase di assegnazione.'
                : `Questo personaggio può essere assegnato a ${n} servitori aggiuntivi durante la fase di assegnazione.`,
        es:
            n === 1
                ? 'Este personaje puede asignarse a 1 esbirro adicional durante la fase de asignación.'
                : `Este personaje puede asignarse a ${n} esbirros adicionales durante la fase de asignación.`,
    },
}));

const hunterEntries = entriesForLevels([1, 2, 3, 4], (n) => `HUNTER ${n}`, (n) => ({
    label: {
        fr: `Chasseur ${n}`,
        en: `Hunter ${n}`,
        de: `Jäger ${n}`,
        it: `Cacciatore ${n}`,
        es: `Cazador ${n}`,
    },
    description: {
        fr: `Ce personnage a + ${n} en Force s'il combat un adversaire sans le mot-clé Chasseur.`,
        en: `This character is strength +${n} while skirmishing a character without the Hunter keyword.`,
        de: `Dieser Charakter hat +${n} Stärke, wenn er gegen einen Charakter ohne das Schlüsselwort Jäger kämpft.`,
        it: `Questo personaggio ha +${n} di forza se combatte un avversario senza la parola chiave Cacciatore.`,
        es: `Este personaje tiene +${n} de fuerza si combate a un adversario sin la palabra clave Cazador.`,
    },
}));

const toilEntries = entriesForLevels([1, 2, 3], (n) => `TOIL ${n}`, (n) => ({
    label: {
        fr: `Éreintement ${n}`,
        en: `Toil ${n}`,
        de: `Mühsal ${n}`,
        it: `Fatica ${n}`,
        es: `Afán ${n}`,
    },
    description: {
        fr: `Pour chaque personnage différent (de la même culture que la carte avec Éreintement) affaibli, le coût de la carte est réduit de ${n}.`,
        en: `For each different character (of the same culture as this card) you exert, the twilight cost of this card is −${n}.`,
        de: `Für jeden unterschiedlichen Charakter (derselben Kultur wie diese Karte), den du schwächst, sinkt die Zwielichtkosten dieser Karte um ${n}.`,
        it: `Per ogni personaggio diverso (della stessa cultura di questa carta) che affatichi, il costo crepuscolare di questa carta è −${n}.`,
        es: `Por cada personaje distinto (de la misma cultura que esta carta) que agotes, el coste crepuscular de esta carta se reduce en ${n}.`,
    },
}));



const KEYWORDS: Record<string, KeywordEntry> = {
    'AID': {
        label: {
            fr: 'Aide',
            en: 'Aid',
            de: 'Hilfe',
            it: 'Aiuto',
            es: 'Ayuda',
        },
        description: {
            fr: 'Au début de la phase de manœuvre, vous pouvez payer le coût indiqué sur la carte pour attacher le suivant à un compagnon ou un séide jusqu\'à la phase de ralliement, et bénéficier de ses effets.',
            en: 'At the start of the maneuver phase, you may pay the cost on this card to attach the follower to a companion or minion until the regroup phase and gain its benefits.',
            de: 'Zu Beginn der Manöverphase darfst du die Kosten auf dieser Karte zahlen, um den Anhänger bis zur Sammelphase an einen Gefährten oder Diener anzulegen und seine Effekte zu nutzen.',
            it: 'All\'inizio della fase di manovra, puoi pagare il costo indicato per attaccare il seguace a un compagno o servitore fino alla fase di raduno e ottenere i suoi effetti.',
            es: 'Al inicio de la fase de maniobra, puedes pagar el coste indicado para adjuntar el seguidor a un compañero o esbirro hasta la fase de reagrupación y beneficiarte de sus efectos.',
        },
    },
    ...ambushEntries,
    'ARCHER': {
        label: {
            fr: 'Archer',
            en: 'Archer',
            de: 'Bogenschütze',
            it: 'Arciere',
            es: 'Arquero',
        },
        description: {
            fr: 'Ce personnage augmente de 1 le total d\'archerie.',
            en: 'This character adds 1 to the archery total.',
            de: 'Dieser Charakter erhöht die Fernkampfsumme um 1.',
            it: 'Questo personaggio aumenta di 1 il totale di tiro.',
            es: 'Este personaje suma 1 al total de arquería.',
        },
    },
    'BATTLEGROUND': {
        label: {
            fr: 'Champ de Bataille',
            en: 'Battleground',
            de: 'Schlachtfeld',
            it: 'Campo di battaglia',
            es: 'Campo de batalla',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'BESIEGER': {
        label: {
            fr: 'Assiégeant',
            en: 'Besieger',
            de: 'Belagerer',
            it: 'Assediante',
            es: 'Asediador',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'CORSAIR': {
        label: {
            fr: 'Pirate',
            en: 'Corsair',
            de: 'Korsar',
            it: 'Corsaro',
            es: 'Corsario',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'DAMAGE': {
        label: {
            fr: 'Dégâts',
            en: 'Damage',
            de: 'Schaden',
            it: 'Danni',
            es: 'Daño',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    ...damagePlusEntries,
    ...defenderPlusEntries,
    'DWELLING': {
        label: {
            fr: 'Résidence',
            en: 'Dwelling',
            de: 'Wohnsitz',
            it: 'Dimora',
            es: 'Morada',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'EASTERLING': {
        label: {
            fr: 'Oriental',
            en: 'Easterling',
            de: 'Ostling',
            it: 'Orientale',
            es: 'Oriental',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'ENDURING': {
        label: {
            fr: 'Pugnace',
            en: 'Enduring',
            de: 'Zäh',
            it: 'Tenace',
            es: 'Resistente',
        },
        description: {
            fr: 'Pour chaque blessure sur ce personnage, il a + 2 en Force.',
            en: 'For each wound on this character, it is strength +2.',
            de: 'Für jede Wunde auf diesem Charakter hat er +2 Stärke.',
            it: 'Per ogni ferita su questo personaggio, ha +2 di forza.',
            es: 'Por cada herida en este personaje, tiene +2 de fuerza.',
        },
    },
    'ENGINE': {
        label: {
            fr: 'Engin',
            en: 'Engine',
            de: 'Maschine',
            it: 'Macchina',
            es: 'Máquina',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'FIERCE': {
        label: {
            fr: 'Acharné',
            en: 'Fierce',
            de: 'Grimmig',
            it: 'Feroce',
            es: 'Fiero',
        },
        description: {
            fr: 'Après la résolution de tous les combats, ce séide doit être affecté de nouveau à un personnage pour participer à un nouveau combat.',
            en: 'After all skirmishes resolve, this minion must be assigned again to a character to fight another skirmish.',
            de: 'Nachdem alle Kämpfe gelöst wurden, muss dieser Diener erneut einem Charakter zugewiesen werden, um einen weiteren Kampf zu bestreiten.',
            it: 'Dopo la risoluzione di tutte le schermaglie, questo servitore deve essere riassegnato a un personaggio per combatterne un\'altra.',
            es: 'Tras resolver todas las escaramuzas, este esbirro debe asignarse de nuevo a un personaje para librar otra escaramuza.',
        },
    },
    'FOREST': {
        label: {
            fr: 'Forêt',
            en: 'Forest',
            de: 'Wald',
            it: 'Foresta',
            es: 'Bosque',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'FORTIFICATION': {
        label: {
            fr: 'Fortification',
            en: 'Fortification',
            de: 'Befestigung',
            it: 'Fortificazione',
            es: 'Fortificación',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    ...hunterEntries,
    'KNIGHT': {
        label: {
            fr: 'Chevalier',
            en: 'Knight',
            de: 'Ritter',
            it: 'Cavaliere',
            es: 'Caballero',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'LURKER': {
        label: {
            fr: 'Embusqué',
            en: 'Lurker',
            de: 'Lauerer',
            it: 'Agguato',
            es: 'Acechador',
        },
        description: {
            fr: 'Les combats impliquant des séides avec ce mot-clé doivent être résolus en dernier.',
            en: 'Skirmishes involving minions with this keyword must be resolved last.',
            de: 'Kämpfe mit Dienern dieses Schlüsselworts müssen zuletzt gelöst werden.',
            it: 'Le schermaglie con servitori con questa parola chiave devono essere risolte per ultime.',
            es: 'Las escaramuzas con esbirros con esta palabra clave deben resolverse al final.',
        },
    },
    'MACHINE': {
        label: {
            fr: 'Machine',
            en: 'Machine',
            de: 'Gerät',
            it: 'Apparato',
            es: 'Aparato',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'MARSH': {
        label: {
            fr: 'Marais',
            en: 'Marsh',
            de: 'Sumpf',
            it: 'Palude',
            es: 'Pantano',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'MOUNTAIN': {
        label: {
            fr: 'Montagne',
            en: 'Mountain',
            de: 'Gebirge',
            it: 'Montagna',
            es: 'Montaña',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'MUSTER': {
        label: {
            fr: 'Rassembleur',
            en: 'Muster',
            de: 'Muster',
            it: 'Raduno',
            es: 'Recluta',
        },
        description: {
            fr: 'Au début de la phase de Ralliement, chaque joueur peut défausser un nombre de cartes égal au nombre de personnages Rassembleurs qu\'ils possèdent, puis piocher le même nombre de cartes.',
            en: 'At the start of the regroup phase, each player may discard a number of cards equal to the number of Muster characters they control, then draw that many cards.',
            de: 'Zu Beginn der Sammelphase darf jeder Spieler Karten in Höhe der Anzahl seiner Muster-Charaktere ablegen und ebenso viele ziehen.',
            it: 'All\'inizio della fase di raduno, ogni giocatore può scartare un numero di carte pari ai personaggi Raduno che controlla, poi pescarne altrettante.',
            es: 'Al inicio de la fase de reagrupación, cada jugador puede descartar tantas cartas como personajes Recluta controle, y luego robar esa misma cantidad.',
        },
    },
    'PIPEWEED': {
        label: {
            fr: 'Herbe à pipe',
            en: 'Pipeweed',
            de: 'Pfeifenkraut',
            it: 'Erba da pipa',
            es: 'Hierba de pipa',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'PLAINS': {
        label: {
            fr: 'Plaines',
            en: 'Plains',
            de: 'Ebene',
            it: 'Pianure',
            es: 'Llanuras',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'RANGER': {
        label: {
            fr: 'Rôdeur',
            en: 'Ranger',
            de: 'Waldläufer',
            it: 'Ramingo',
            es: 'Montaraz',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'RING-BEARER': {
        label: {
            fr: 'Porteur de l\'Anneau',
            en: 'Ring-bearer',
            de: 'Ringträger',
            it: 'Portatore dell\'Anello',
            es: 'Portador del Anillo',
        },
        description: {
            fr: 'Ce personnage peut porter l\'Anneau Unique.',
            en: 'This character may bear The One Ring.',
            de: 'Dieser Charakter darf den Einen Ring tragen.',
            it: 'Questo personaggio può portare l\'Unico Anello.',
            es: 'Este personaje puede portar el Anillo Único.',
        },
    },
    'RING-BOUND': {
        label: {
            fr: 'Associé à l\'Anneau',
            en: 'Ring-bound',
            de: 'Ringgebunden',
            it: 'Legato all\'Anello',
            es: 'Vinculado al Anillo',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'RIVER': {
        label: {
            fr: 'Rivière',
            en: 'River',
            de: 'Fluss',
            it: 'Fiume',
            es: 'Río',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'SANCTUARY': {
        label: {
            fr: 'Sanctuaire',
            en: 'Sanctuary',
            de: 'Zuflucht',
            it: 'Santuario',
            es: 'Santuario',
        },
        description: {
            fr: 'Au début de la phase de Compagnie, si la compagnie est à un site Sanctuaire, soignez jusqu\'à 5 blessures sur vos compagnons.',
            en: 'At the start of the fellowship phase, if the fellowship is at a Sanctuary site, heal up to 5 wounds from your companions.',
            de: 'Zu Beginn der Gemeinschaftsphase, wenn die Gemeinschaft an einem Zufluchtsort ist, heile bis zu 5 Wunden von deinen Gefährten.',
            it: 'All\'inizio della fase di Compagnia, se la compagnia è a un sito Santuario, cura fino a 5 ferite dai tuoi compagni.',
            es: 'Al inicio de la fase de Comunidad, si la comunidad está en un sitio Santuario, cura hasta 5 heridas de tus compañeros.',
        },
    },
    'SEARCH': {
        label: {
            fr: 'Recherche',
            en: 'Search',
            de: 'Suche',
            it: 'Ricerca',
            es: 'Búsqueda',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'SOUTHRON': {
        label: {
            fr: 'Suderon',
            en: 'Southron',
            de: 'Südländer',
            it: 'Sudrone',
            es: 'Sureño',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'SPELL': {
        label: {
            fr: 'Sort',
            en: 'Spell',
            de: 'Zauber',
            it: 'Incantesimo',
            es: 'Hechizo',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'STEALTH': {
        label: {
            fr: 'Dissimulation',
            en: 'Stealth',
            de: 'Heimlichkeit',
            it: 'Furtività',
            es: 'Sigilo',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'TALE': {
        label: {
            fr: 'Récit',
            en: 'Tale',
            de: 'Erzählung',
            it: 'Racconto',
            es: 'Relato',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'TENTACLE': {
        label: {
            fr: 'Tentacule',
            en: 'Tentacle',
            de: 'Tentakel',
            it: 'Tentacolo',
            es: 'Tentáculo',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    ...toilEntries,
    'TRACKER': {
        label: {
            fr: 'Traqueur',
            en: 'Tracker',
            de: 'Fährtenleser',
            it: 'Inseguitore',
            es: 'Rastreador',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'TWILIGHT': {
        label: {
            fr: 'Crépusculaire',
            en: 'Twilight',
            de: 'Zwielicht',
            it: 'Crepuscolare',
            es: 'Crepuscular',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'UNBOUND': {
        label: {
            fr: 'Dissocié',
            en: 'Unbound',
            de: 'Ungebunden',
            it: 'Slegato',
            es: 'Desvinculado',
        },
        description: {
            fr: 'Un compagnon ou un allié est dissocié s\'il n\'est pas ring-bound et n\'est pas le Porteur. Ce n\'est pas un mot-clé imprimé.',
            en: 'A companion or ally is unbound if it is not ring-bound and is not the Ring-bearer. This is not a printed keyword.',
            de: 'Ein Gefährte oder Verbündeter ist ungebunden, wenn er nicht ringgebunden und nicht der Ringträger ist. Dies ist kein gedrucktes Schlüsselwort.',
            it: 'Un compagno o alleato è slegato se non è legato all\'Anello e non è il Portatore. Non è una parola chiave stampata.',
            es: 'Un compañero o aliado está desvinculado si no está vinculado al Anillo y no es el Portador. No es una palabra clave impresa.',
        },
    },
    'UNDERGROUND': {
        label: {
            fr: 'Souterrain',
            en: 'Underground',
            de: 'Unterirdisch',
            it: 'Sotterraneo',
            es: 'Subterráneo',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'UNHASTY': {
        label: {
            fr: 'Peu hâtif',
            en: 'Unhasty',
            de: 'Bedächtig',
            it: 'Poco frettoloso',
            es: 'Pausado',
        },
        description: {
            fr: 'Ce personnage ne peut pas être affecté à un combat, sauf si un effet l\'y autorise (souvent une capacité d\'affectation).',
            en: 'This character cannot be assigned to a skirmish unless an effect allows it (often an assignment ability).',
            de: 'Dieser Charakter darf keinem Kampf zugewiesen werden, es sei denn, ein Effekt erlaubt es (oft eine Zuweisungsfähigkeit).',
            it: 'Questo personaggio non può essere assegnato a una schermaglia, salvo se un effetto lo consente (spesso un\'abilità di assegnazione).',
            es: 'Este personaje no puede asignarse a una escaramuza salvo que un efecto lo permita (a menudo una habilidad de asignación).',
        },
    },
    'VALIANT': {
        label: {
            fr: 'Vaillant',
            en: 'Valiant',
            de: 'Tapfer',
            it: 'Valoroso',
            es: 'Valiente',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'VILLAGER': {
        label: {
            fr: 'Villageois',
            en: 'Villager',
            de: 'Dorfbewohner',
            it: 'Villico',
            es: 'Aldeano',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'WARG-RIDER': {
        label: {
            fr: 'Chevaucheur de ouague',
            en: 'Warg-rider',
            de: 'Wargreiter',
            it: 'Cavaliere di uargo',
            es: 'Jinete de huargo',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
    'WEATHER': {
        label: {
            fr: 'Climat',
            en: 'Weather',
            de: 'Wetter',
            it: 'Clima',
            es: 'Clima',
        },
        description: GENERIC_KEYWORD_DESCRIPTION,
    },
};

function resolveKey(keyword: string): string {
    if (KEYWORDS[keyword]) return keyword;
    const base = keyword.replace(/[0-9.,+]/g, '').trim();
    if (KEYWORDS[base]) return base;
    return keyword;
}

export function getKeywordInfo(
    keyword: string,
    lang: SupportedLanguage = 'fr'
): KeywordInfo | null {
    const key = resolveKey(keyword);
    const entry = KEYWORDS[key];
    if (!entry) return null;
    const L = lang in entry.label ? lang : 'fr';
    return {
        label: entry.label[L] ?? entry.label.fr,
        description: entry.description[L] ?? entry.description.fr,
    };
}

export function getKeywordLabel(
    keyword: string,
    lang: SupportedLanguage = 'fr'
): string {
    return getKeywordInfo(keyword, lang)?.label ?? keyword;
}

