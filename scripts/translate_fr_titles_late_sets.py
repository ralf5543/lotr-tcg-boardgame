#!/usr/bin/env python3
"""
Traduit titres / sous-titres FR manquants (sets 15–19, SPD, reste 13R136)
en réemployant le corpus Zorbec/CSV (sets ≤14) et un glossaire cohérent.
"""

from __future__ import annotations

import csv
import json
import re
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CSV_PATH = ROOT / "src" / "lotro_card_data.csv"
DAT_PATH = ROOT / "sources" / "CardList.dat"
OUT_TSV = ROOT / "tmp" / "VO-VF-titres-sous-titres.tsv"
OUT_MD = ROOT / "tmp" / "VO-VF-titres-sous-titres.md"

# Noms propres / termes inchangés (titre)
KEEP_TITLE = {
    "Andúril",
    "Aragorn",
    "Arwen",
    "Boromir",
    "Celebring",
    "Damrod",
    "Denethor",
    "Dol Guldur",
    "Dínendal",
    "Faramir",
    "Focus",
    "Fredegar Bolger",
    "Gandalf",
    "Gil-galad",
    "Gimli",
    "Glamdring",
    "Glóin",
    "Gollum",
    "Gorbag",
    "Gothmog",
    "Gwaihir",
    "Haldir",
    "Haleth",
    "Imladris",
    "Isildur",
    "Leaflock",  # souvent laissé ; VF Tolkien = Feuillarbre — on traduit ci-dessous
    "Legolas",
    "Librarian",  # titre EN générique — traduit
    "Lurtz",
    "Lórien's Blessing",
    "Mablung",
    "Madril",
    "Mellon!",
    "Meneldor",
    "Merry",
    "Miruvóre",
    "Mithlond",
    "Namárië",
    "Narsil",
    "Nurn",
    "Orophin",
    "Pandemonium",
    "Perspective",
    "Pippin",
    "Portico",
    "Relaxation",
    "Ruffian",
    "Rúmil",
    "Sam",
    "Shagrat",
    "Sméagol",
    "Thorin III",
    "Théoden",
    "Urgency",
    "Uruviel",
    "Éomer",
    "Éowyn",
    "Úlairë Attëa",
    "Úlairë Cantëa",
    "Úlairë Enquëa",
    "Úlairë Lemenya",
    "Úlairë Nelya",
    "Úlairë Nertëa",
    "Úlairë Otsëa",
    "Úlairë Toldëa",
}

# Sous-titres qui restent (noms propres / formes inchangées)
KEEP_SUB = {
    "Curunír",
    "Ednew",
    "Exile",
    "Fatty",
    "Finglas",
    "Menace",
    "Northman",
    "Northwoman",
    "Sprinter",
    "Stonehelm",
    "Thorongil",
    "She-Elf",  # calque courant ; VF possible « Elle-Elfe » — on traduit
}


def norm_apos(s: str) -> str:
    return (
        (s or "")
        .replace("\u2019", "'")
        .replace("\x92", "'")
        .replace("’", "'")
        .replace("\u0092", "'")
        .strip()
    )


def load_exact() -> dict[str, str]:
    exact: dict[str, list[str]] = {}
    if DAT_PATH.exists():
        raw = DAT_PATH.read_bytes()
        data = zlib.decompress(raw[raw.find(b"\x78\x9c") :]).decode("latin-1", errors="ignore")
        for ln in data.splitlines()[1:]:
            cols = ln.split("\t")
            if len(cols) < 10:
                continue
            m = re.match(r"^(\d+)", cols[0])
            if not m or int(m.group(1)) > 14:
                continue
            for en, fr in ((cols[6], cols[8]), (cols[7], cols[9])):
                en, fr = norm_apos(en), norm_apos(fr)
                if en and fr and fr != en and fr != "-":
                    exact.setdefault(en.lower(), []).append(fr)
    with CSV_PATH.open(encoding="latin-1", newline="") as f:
        for r in csv.DictReader(f):
            try:
                sn = int(r.get("Set") or 0)
            except ValueError:
                sn = 0
            if sn > 14:
                continue
            for en, fr in (
                (r.get("Title"), r.get("French Title")),
                (r.get("Subtitle"), r.get("French Subtitle")),
            ):
                en, fr = norm_apos(en or ""), norm_apos(fr or "")
                if en and fr and fr != en:
                    exact.setdefault(en.lower(), []).append(fr)
    # majority vote
    best = {}
    for k, vals in exact.items():
        best[k] = max(set(vals), key=vals.count)
    return best


# --- Glossaire de composition (style Decipher VF) ---
ROLE = {
    "aggressor": "Agresseur",
    "archer": "Archer",
    "assassin": "Assassin",
    "attacker": "Attaquant",
    "berserker": "Fou Furieux",
    "breeder": "Éleveur",
    "butcher": "Boucher",
    "camp": "Campement",
    "captain": "Capitaine",
    "cavalry": "Cavalerie",
    "chieftain": "Grand Chef",
    "commander": "Commandant",
    "defender": "Défenseur",
    "destroyer": "Destructeur",
    "dispatcher": "Estafette",
    "doorwarden": "Gardien de la Porte",
    "dreg": "Rebut",
    "enforcer": "Sbires",
    "exorciser": "Exorciste",
    "fiend": "Démon",
    "flanker": "Flanqueur",
    "footman": "Biffin",
    "guard": "Garde",
    "headsman": "Bourreau",
    "infantry": "Infanterie",
    "intruder": "Intrus",
    "invader": "Envahisseur",
    "lackey": "Laquais",
    "legion": "Légion",
    "lieutenant": "Lieutenant",
    "marauder": "Maraudeur",
    "marchers": "Marcheurs",
    "marshal": "Maréchal",
    "mystic": "Mystique",
    "observer": "Observateur",
    "overlord": "Suzerain",
    "recruit": "Recrue",
    "rider": "Cavalier",
    "runner": "Coureur",
    "scout": "Éclaireur",
    "shrieker": "Hurleur",
    "sieger": "Assiégeant",
    "skirmisher": "Batailleur",
    "slayer": "Pourfendeur",
    "sneak": "Furet",
    "soldier": "Soldat",
    "spy": "Espion",
    "taskmaster": "Surveillant",
    "traveler": "Voyageur",
    "traveller": "Voyageur",
    "trooper": "Fantassin",
    "vanquisher": "Vainqueur",
    "veteran": "Vétéran",
    "warrior": "Guerrier",
    "weaponmaster": "Maître d'Armes",
    "worker": "Travailleur",
}

ADJ_BEFORE_FACTION = {
    "advancing": "Approchant",
    "bold": "Audacieux",
    "charging": "Chargeant",
    "chasing": "Poursuivant",
    "courageous": "Courageux",
    "covetous": "Cupide",
    "destructive": "Destructeur",
    "engrossed": "Absorbé",
    "enraged": "Enragé",
    "following": "Suiveur",
    "grousing": "Râleur",
    "hunting": "Chasseur",
    "merciless": "Sans Merci",
    "primitive": "Primitif",
    "pursuing": "Poursuivant",
    "rapt": "Captivé",
    "ravaging": "Ravageur",
    "relentless": "Implacable",
    "savage": "Sauvage",
    "scouting": "Éclaireur",
    "searching": "Chercheur",
    "seeking": "Quêteur",
    "sentry": "Sentinelle",
    "stampeding": "Déchaîné",
    "swarthy": "Basané",
    "threatening": "Menacé",  # Threatening Warg → Ouargue Menaceur
    "tracking": "Pisteur",
    "vengeful": "Vengeur",
    "veteran": "Vétéran",
    "vicious": "Féroce",
    "wandering": "Errant",
    "wary": "Méfiant",
}

THING = {
    "armor": "Armure",
    "axe": "Hache",
    "blade": "Lame",
    "bow": "Arc",
    "cloak": "Cape",
    "dagger": "Dague",
    "gear": "Équipement",
    "halberd": "Hallebarde",
    "harp": "Harpe",
    "horn": "Cor",
    "leaf": "Feuille",
    "pipe": "Pipe",
    "scimitar": "Cimeterre",
    "shield": "Bouclier",
    "spear": "Lance",
    "sword": "Épée",
    "tentacle": "Tentacule",
    "warg": "Ouargue",
}

NAME_FR = {
    "aragorn": "Aragorn",
    "arwen": "Arwen",
    "balin": "Balin",
    "barliman butterbur": "Prosper Poiredebeurré",
    "bill ferny": "Bill Fougeron",
    "boromir": "Boromir",
    "denethor": "Denethor",
    "elendil": "Elendil",
    "erkenbrand": "Erkenbrand",
    "faramir": "Faramir",
    "frodo": "Frodon",
    "galadriel": "Galadriel",
    "gamling": "Gamelin",
    "gandalf": "Gandalf",
    "gothmog": "Gothmog",
    "gríma": "Grima",
    "grima": "Grima",
    "harry goatleaf": "Harry Chèvrefeuille",
    "helm": "Helm",
    "lurtz": "Lurtz",
    "mauhúr": "Mauhour",
    "mauhur": "Mauhour",
    "radagast": "Radagast",
    "robin smallburrow": "Robin Petitterrier",
    "saruman": "Saroumane",
    "shadowfax": "Gripoil",
    "shelob": "Araigne",
    "ted sandyman": "Ted Rouquin",
    "thorin": "Thorin",
    "uglúk": "Ouglouk",
    "ugluk": "Ouglouk",
    "éomer": "Éomer",
    "eomer": "Éomer",
    "éowyn": "Éowyn",
    "eowyn": "Éowyn",
}


# Phrases idiomatiques (titres) — priorité sur les motifs
TITLE_OVERRIDE: dict[str, str] = {
    "a defiled charge": "Une Charge Souillée",
    "a dragon's tale": "Un Récit de Dragon",
    "a new light": "Une Nouvelle Lumière",
    "a shadow fell over them": "Une Ombre Tomba sur Eux",
    "advancing horde": "Horde en Marche",
    "all life flees": "Toute Vie Disparait",
    "armor of khazâd": "Armure de Khazâd",
    "armor of the white city": "Armure de la Cité Blanche",
    "army long trained": "Armée Longuement Entraînée",
    "arwen's bow": "Arc d'Arwen",
    "arwen's dagger": "Dague d'Arwen",
    "back to the light": "Retour à la Lumière",
    "balin avenged": "Balin Vengé",
    "barrow-wight stalker": "Être des Galgals Traqueur",
    "battlefield recruit": "Recrue du Champ de Bataille",
    "battlefield veteran": "Vétéran du Champ de Bataille",
    "be gone!": "Disparaissez !",
    "beast of war": "Bête de Guerre",
    "beasts of burden": "Bêtes de Somme",
    "beorning axe": "Hache Beornide",
    "black gate sentry": "Sentinelle de la Porte Noire",
    "black land chieftain": "Grand Chef des Terres Noires",
    "black land commander": "Commandant des Terres Noires",
    "black land observer": "Observateur des Terres Noires",
    "black land overlord": "Suzerain des Terres Noires",
    "black land runner": "Coureur des Terres Noires",
    "black land shrieker": "Hurleur des Terres Noires",
    "black land spy": "Espion des Terres Noires",
    "blade of the white hand": "Lame de la Main Blanche",
    "bold easterling": "Oriental Audacieux",
    "brilliant light": "Lumière Éclatante",
    "brought down from inside": "Abattu de l'Intérieur",
    "burial mounds": "Tumulus Funéraires",
    "called to mordor": "Appelé au Mordor",
    "candle corpses": "Chandelles des Morts",
    "cast from the hall": "Chassé du Hall",
    "ceremonial armor": "Armure Cérémonielle",
    "chamber of records": "Chambre des Archives",
    "chaotic clash": "Affrontement Chaotique",
    "charging uruk": "Ourouk Chargeant",
    "chasing uruk": "Ourouk Poursuivant",
    "chieftain of dunland": "Grand Chef du Pays de Dun",
    "cleaved": "Fendu",
    "community living": "Vie en Communauté",
    "connected by fate": "Liés par le Destin",
    "controlled by the ring": "Contrôlé par l'Anneau",
    "coordinated effort": "Effort Coordonné",
    "corsair boarding axe": "Hache d'Abordage Pirate",
    "corsair bow": "Arc Pirate",
    "corsair grappling hook": "Grappin Pirate",
    "corsair halberd": "Hallebarde Pirate",
    "corsair scimitar": "Cimeterre Pirate",
    "countless cords": "Cordes Innombrables",
    "courageous easterling": "Oriental Courageux",
    "covetous uruk": "Ourouk Cupide",
    "covetous wisp": "Feu Follet Cupide",
    "crown of gondor": "Couronne du Gondor",
    "cry and panic": "Cris et Panique",
    "dead faces": "Visages Morts",
    "deathly roar": "Rugissement Mortel",
    "deceit": "Tromperie",
    "declined business": "Affaires Déclinées",
    "decorated barricade": "Barricade Ornée",
    "defenses long held": "Défenses Longtemps Tenues",
    "defensive rush": "Ruée Défensive",
    "denethor's sword": "Épée de Denethor",
    "desolation orc": "Orque de la Désolation",
    "desperate move": "Manœuvre Désespérée",
    "destroyed homestead": "Ferme Détruite",
    "destroyers and usurpers": "Destructeurs et Usurpateurs",
    "destructive orc": "Orque Destructeur",
    "disarmed": "Désarmé",
    "dispatched with haste": "Envoyé en Hâte",
    "drawn to full height": "Dressé de Toute sa Hauteur",
    "dwarven stratagem": "Stratagème Nain",
    "dúnadan's bow": "Arc de Dúnadan",
    "dúnedain of the south": "Dúnedain du Sud",
    "easterling dispatcher": "Estafette Orientale",
    "easterling scout": "Éclaireur Oriental",
    "easterling sneak": "Traqueur Oriental",
    "elendil's army": "Armée d'Elendil",
    "elven armaments": "Armement Elfique",
    "elven defender": "Défenseur Elfe",
    "elven guardian": "Gardien Elfe",
    "elven supplies": "Provisions Elfiques",
    "enemy in your midst": "Ennemi parmi Vous",
    "engrossed hillman": "Homme des Collines Passionné",
    "enraged herdsman": "Pâtre Enragé",
    "ents marching": "Ents en Marche",
    "erkenbrand's horn": "Cor d'Erkenbrand",
    "erkenbrand's shield": "Bouclier d'Erkenbrand",
    "fall back to helm's deep": "Repli au Gouffre de Helm",
    "faramir's company": "Compagnie de Faramir",
    "feral ride": "Chevauchée Farouche",
    "final triumph": "Triomphe Final",
    "fleet of corsair ships": "Flotte de Navires Pirates",
    "focus": "Concentration",
    "following uruk": "Ourouk Suiveur",
    "for death and glory": "Pour la Mort et la Gloire",
    "for gondor!": "Pour le Gondor !",
    "forth the three hunters!": "En Avant les Trois Chasseurs !",
    "frenzy of arrows": "Frénésie de Flèches",
    "fury of the evil army": "Fureur de l'Armée du Mal",
    "galadriel's silver ewer": "Aiguière d'Argent de Galadriel",
    "gamling's horn": "Cor de Gamelin",
    "ghastly wound": "Blessure Atroce",
    "goblet of the white city": "Gobelet de la Cité Blanche",
    "golden perch ale": "Bière de la Perche Dorée",
    "gondorian prowler": "Rôdeur Gondorien",
    "gondorian servant": "Serviteur Gondorien",
    "great axe": "Grande Hache",
    "green dragon mug": "Chope du Dragon Vert",
    "grieving the fallen": "Pleurant les Déchus",
    "grim trophy": "Sombre Trophée",
    "grousing hillman": "Pesteur des Collines",
    "gruesome meal": "Repas Horrible",
    "gríma's dagger": "Dague de Grima",
    "guidance of the istari": "Conseil des Istari",
    "halfling leaf": "Feuille de Semi-Homme",
    "harry goatleaf": "Harry Chèvrefeuille",
    "hearth and hall": "Âtre et Hall",
    "heavy axe": "Hache Lourde",
    "henchman's dagger": "Dague de Sbire",
    "herbs and stewed rabbit": "Herbes et Lapin en Ragoût",
    "hobbiton brewer": "Brasseur de Hobbitebourg",
    "hobbiton farmer": "Fermier de Hobbitebourg",
    "hornblower leaf": "Feuille Cornedeviole",
    "horse of great stature": "Cheval de Grande Stature",
    "horseman of the north": "Cavalier du Nord",
    "hunting herdsman": "Pâtre Chasseur",
    "hunting uruk": "Ourouk Chasseur",
    "hurry hobbitses": "Vite, Hobbits",
    "in twilight": "Dans le Crépuscule",
    "in the wild men's wake": "Dans le Sillage des Hommes Sauvages",
    "into the caves": "Dans les Cavernes",
    "isengard marauder": "Maraudeur d'Isengard",
    "it draws him": "Cela l'Attire",
    "ithilien blade": "Lame d'Ithilien",
    "land had changed": "La Terre Avait Changé",
    "last days of my house": "Derniers Jours de ma Maison",
    "last gasp": "Dernier Souffle",
    "last stand": "Dernier Rempart",
    "later than you think": "Plus Tard que Vous ne le Pensez",
    "leaflock": "Feuillarbre",
    "librarian": "Bibliothécaire",
    "little golden flower": "Petite Fleur Dorée",
    "long-stemmed pipe": "Pipe à Long Tuyau",
    "lothlórien guides": "Guides de Lothlórien",
    "lurtz's bow": "Arc de Lurtz",
    "lying counsel": "Conseil Menteur",
    "lórien's blessing": "Bénédiction de Lórien",
    "mellon!": "Mellon !",
    "merciless berserker": "Fou Furieux Sans Merci",
    "mighty shot": "Tir Puissant",
    "momentous gathering": "Rassemblement Décisif",
    "moria menace": "Menace de la Moria",
    "mountain-troll": "Troll des Montagnes",
    "mûmakil commander": "Commandant des Mûmakil",
    "new forges built": "Nouvelles Forges Érigées",
    "nice fish": "Joli Poisson",
    "nimble attack": "Attaque Agile",
    "no quicker path": "Pas de Chemin Plus Court",
    "no travellers in this land": "Nul Voyageur en cette Terre",
    "no visitors": "Pas de Visiteurs",
    "not bound to his fate": "Non Lié à son Destin",
    "not easily avoided": "Pas Facile à Éviter",
    "not this time!": "Pas cette Fois !",
    "one last surprise": "Une Dernière Surprise",
    "one-upsmanship": "Surenchère",
    "orkish aggressor": "Agresseur Orque",
    "orkish archer troop": "Troupe d'Archers Orques",
    "orkish assassin": "Assassin Orque",
    "orkish berserker": "Fou Furieux Orque",
    "orkish breeder": "Éleveur Orque",
    "orkish camp": "Campement Orque",
    "orkish cavalry": "Cavalerie Orque",
    "orkish defender": "Défenseur Orque",
    "orkish dreg": "Rebut Orque",
    "orkish fiend": "Démon Orque",
    "orkish flanker": "Flanqueur Orque",
    "orkish footman": "Fantassin Orque",
    "orkish headsman": "Bourreau Orque",
    "orkish hunting spear": "Lance de Chasse Orque",
    "orkish invader": "Envahisseur Orque",
    "orkish lackey": "Laquais Orque",
    "orkish marauder": "Maraudeur Orque",
    "orkish rider": "Cavalier Orque",
    "orkish runner": "Coureur Orque",
    "orkish scout": "Éclaireur Orque",
    "orkish skirmisher": "Batailleur Orque",
    "orkish sneak": "Furet Orque",
    "orkish traveler": "Voyageur Orque",
    "orkish veteran": "Vétéran Orque",
    "orkish warg-master": "Maître des Ouargues Orque",
    "orkish warrior": "Guerrier Orque",
    "our inspiration": "Notre Inspiration",
    "our time": "Notre Heure",
    "pandemonium": "Pandémonium",
    "perspective": "Perspective",
    "pikes upon pikes": "Piques sur Piques",
    "pit troll": "Troll de la Fosse",
    "point blank range": "Tir à Bout Portant",
    "poised for assault": "Prêt à l'Assaut",
    "portico": "Portique",
    "precise attack": "Attaque Précise",
    "primitive brand": "Marque Primitive",
    "primitive savage": "Sauvage Primitif",
    "prized lagan": "Lagan Précieux",
    "pull of the ring": "Attraction de l'Anneau",
    "pummeling blow": "Coup Matraquant",
    "pursuing horde": "Horde Poursuivante",
    "pursuing uruk": "Ourouk Poursuivant",
    "rabbit stew": "Ragoût de Lapin",
    "radagast's herb bag": "Sac d'Herbes de Radagast",
    "ranger of the south": "Rôdeur du Sud",
    "ranger of the white tree": "Rôdeur de l'Arbre Blanc",
    "ranger's cloak": "Cape de Rôdeur",
    "rapid reload": "Rechargement Rapide",
    "rapt hillman": "Homme des Collines Envoûté",
    "ravaging wild man": "Homme Sauvage Ravageur",
    "reaching tentacle": "Tentacule Tendue",
    "relaxation": "Détente",
    "release them": "Libérez-les",
    "relentless warg": "Ouargue Implacable",
    "rider's gear": "Équipement de Cavalier",
    "ring of artifice": "Anneau d'Artifice",
    "ring of savagery": "Anneau de Sauvagerie",
    "ring of terror": "Anneau de Terreur",
    "robin smallburrow": "Robin Petitterrier",
    "rohan stable master": "Maître d'Écurie du Rohan",
    "rohan worker": "Travailleur du Rohan",
    "rohirrim axe": "Hache Rohirrim",
    "rohirrim diadem": "Diadème Rohirrim",
    "rohirrim doorwarden": "Gardien de la Porte Rohirrim",
    "rohirrim recruit": "Recrue Rohirrim",
    "rohirrim soldier": "Soldat Rohirrim",
    "rohirrim stein": "Chope Rohirrim",
    "rohirrim warrior": "Guerrier Rohirrim",
    "ruffian": "Voyou",
    "run until found": "Courir jusqu'à les Trouver",
    "sauron's might": "Puissance de Sauron",
    "savage southron": "Suderon Sauvage",
    "scintillating bird": "Oiseau Scintillant",
    "scouring of the shire": "Nettoyage de la Comté",
    "scouting orc": "Orque Éclaireur",
    "searching uruk": "Ourouk Chercheur",
    "second breakfast": "Second Déjeuner",
    "seeking uruk": "Ourouk Fouilleur",
    "sentry uruk": "Sentinelle Ourouk",
    "set up": "Piégé",
    "shadow of the wood": "Ombre du Bois",
    "shepherd of the trees": "Berger des Arbres",
    "shield of the white tree": "Bouclier de l'Arbre Blanc",
    "ship of smoke": "Navire de Fumée",
    "silent traveler": "Voyageur Silencieux",
    "soldier of rohan": "Soldat du Rohan",
    "soldier's cache": "Cachette de Soldat",
    "something slimy": "Quelque Chose de Gluant",
    "southfarthing leaf": "Feuille du Quartier Sud",
    "southlinch leaf": "Feuille du Coteau du Sud",
    "spear of the mark": "Lance de la Marche",
    "spear of the white hand": "Lance de la Main Blanche",
    "spied from afar": "Espionné de Loin",
    "spirit of dread": "Esprit d'Effroi",
    "spirit of the white tree": "Esprit de l'Arbre Blanc",
    "squint-eyed southerner": "Méridional aux Yeux Plissés",
    "stampeding chief": "Chef Déchaîné",
    "stampeding hillsman": "Homme des Collines Déchaîné",
    "stampeding madman": "Fou Déchaîné",
    "stampeding ransacker": "Saccageur Déchaîné",
    "stampeding savage": "Sauvage Déchaîné",
    "stampeding shepherd": "Berger Déchaîné",
    "stern words": "Paroles Sévères",
    "still twitching": "Encore en Train de Trembler",
    "sting of shelob": "Dard d'Araigne",
    "strength in my blood": "Force dans mon Sang",
    "strong tentacle": "Tentacule Puissante",
    "sturdy shield": "Bouclier Solide",
    "sturdy stock": "Race Vigoureuse",
    "sudden strike": "Frappe Soudaine",
    "sunland guard": "Garde des Terres du Soleil",
    "sunland scout": "Éclaireur des Terres du Soleil",
    "sunland skirmisher": "Batailleur des Terres du Soleil",
    "sunland sneak": "Furet des Terres du Soleil",
    "sunland trooper": "Fantassin des Terres du Soleil",
    "sunland warrior": "Guerrier des Terres du Soleil",
    "sunland weaponmaster": "Maître d'Armes des Terres du Soleil",
    "surrendered weapons": "Armes Remises",
    "swarthy hillman": "Métis des Collines",
    "swear by the precious": "Jurer sur le Précieux",
    "swift stroke": "Coup Rapide",
    "sword of the fallen": "Épée des Déchus",
    "that's two!": "Ça Fait Deux !",
    "the faithful stone": "La Pierre Fidèle",
    "the fortunes of balin's folk": "Le Sort du Peuple de Balin",
    "the sap is in the bough": "La Sève est dans la Branche",
    "the world ahead": "Le Monde qui nous Attend",
    "they feel the precious": "Ils Sentent le Précieux",
    "thorin's harp": "Harpe de Thorin",
    "threatening warg": "Ouargue Menaceur",
    "throne of isengard": "Trône d'Isengard",
    "throne of minas tirith": "Trône de Minas Tirith",
    "throne of the dark lord": "Trône du Seigneur Ténébreux",
    "throne of the golden hall": "Trône du Hall Doré",
    "time for food": "L'Heure de Manger",
    "tower troll": "Troll de la Tour",
    "tracking uruk": "Ourouk Pisteur",
    "tracking the prize": "Pister le Butin",
    "tremendous wall": "Mur Immense",
    "troll of the deep": "Troll des Profondeurs",
    "trusted promise": "Promesse Fiable",
    "undead of angmar": "Morts-vivants d'Angmar",
    "unmistakable omen": "Présage Indubitable",
    "unreasonable choice": "Choix Déraisonnable",
    "unseen foe": "Ennemi Invisible",
    "unyielding ranger": "Rôdeur Inflexible",
    "urgency": "Urgence",
    "uruk cavern striker": "Frappeur des Cavernes Ourouk",
    "uruk infantry": "Infanterie Ourouk",
    "uruk village assassin": "Ourouk Assassin du Village",
    "uruk village rager": "Ourouk Enragé du Village",
    "uruk village stormer": "Ourouk Assaillant du Village",
    "vengeful pillager": "Pilleur Vengeur",
    "vengeful primitive": "Primitif Vengeur",
    "vengeful savage": "Sauvage Vengeur",
    "vengeful wild man": "Homme Sauvage Vengeur",
    "veteran war chief": "Chef de Guerre Vétéran",
    "vicious warg": "Ouargue Féroce",
    "vile pit": "Fosse Infâme",
    "violent hurl": "Lancer Violent",
    "wandering hillman": "Errant des Collines",
    "war preparations": "Préparatifs de Guerre",
    "wary orc": "Orque Méfiant",
    "watcher at sarn ford": "Guetteur du Gué de Sarn",
    "weapons of lothlórien": "Armes de Lothlórien",
    "well-crafted armor": "Armure Bien Façonnée",
    "whatever end": "Quelle qu'en Soit la Fin",
    "where now the horse": "Où est à Présent le Cheval",
    "whisper in the dark": "Murmure dans le Noir",
    "white hand aggressor": "Agresseur de la Main Blanche",
    "white hand attacker": "Attaquant de la Main Blanche",
    "white hand berserker": "Fou Furieux de la Main Blanche",
    "white hand butcher": "Boucher de la Main Blanche",
    "white hand captain": "Capitaine de la Main Blanche",
    "white hand destroyer": "Destructeur de la Main Blanche",
    "white hand enforcer": "Sbire de la Main Blanche",
    "white hand exorciser": "Exorciste de la Main Blanche",
    "white hand guard": "Garde de la Main Blanche",
    "white hand intruder": "Intrus de la Main Blanche",
    "white hand invader": "Envahisseur de la Main Blanche",
    "white hand legion": "Légion de la Main Blanche",
    "white hand marchers": "Marcheurs de la Main Blanche",
    "white hand marshal": "Maréchal de la Main Blanche",
    "white hand mystic": "Mystique de la Main Blanche",
    "white hand scout": "Éclaireur de la Main Blanche",
    "white hand sieger": "Assiégeant de la Main Blanche",
    "white hand slayer": "Pourfendeur de la Main Blanche",
    "white hand taskmaster": "Surveillant de la Main Blanche",
    "white hand traveler": "Voyageur de la Main Blanche",
    "white hand trooper": "Fantassin de la Main Blanche",
    "white hand uruk": "Ourouk de la Main Blanche",
    "white hand vanquisher": "Vainqueur de la Main Blanche",
    "white hand veteran": "Vétéran de la Main Blanche",
    "white hand warrior": "Guerrier de la Main Blanche",
    "wildman's oath": "Serment de l'Homme Sauvage",
    "with all possible speed": "Aussi Vite que Possible",
    "woodland onod": "Onod des Bois",
    "you do not know fear": "Vous ne Connaissez pas la Peur",
    "you do not know pain": "Vous ne Connaissez pas la Douleur",
    "éomer's bow": "Arc d'Éomer",
    # Noms déjà VF ailleurs / réemploi
    "bill ferny": "Bill Fougeron",
    "barliman butterbur": "Prosper Poiredebeurré",
    "the balrog": "Le Balrog",
    "the witch-king": "Le Roi-Sorcier",
    "watcher in the water": "Le Guetteur de l'Eau",
    "gift of the evenstar": "Don de l'Étoile du Soir",
    "the mirror of galadriel": "Le Miroir de Galadriel",
    "ent avenger": "Vengeur Ent",
    "elven bow": "Arc Elfique",
    "hobbit sword": "Épée Hobbite",
    "horn of boromir": "Cor de Boromir",
    "gothmog's warg": "Le Ouargue de Gothmog",
    "faramir's bow": "L'Arc de Faramir",
    "sting": "Dard",
    "grond": "Broyeur",
    "shadowfax": "Gripoil",
    "quickbeam": "Vifsorbier",
    "treebeard": "Sylvebarbe",
    "skinbark": "Peaurude",
    "mûmak commander": "Commandant des Mûmak",
    "uglúk's sword": "L'Épée d'Ouglouk",
    "lurtz's sword": "L'Épée de Lurtz",
    "éomer's spear": "La Lance d'Éomer",
    "the one ring": "L'Anneau Unique",
}

SUB_OVERRIDE: dict[str, str] = {
    "agent of saruman": "Agent de Saroumane",
    "bearer of quality": "Porteur de Valeur",
    "halfling hunter": "Chasseur de Semi-Hommes",
    "black-fletch bow": "Arc à Empenne Noire",
    "blessed light": "Lumière Bénie",
    "bold and grim": "Audacieux et Sévère",
    "captain of ithilien": "Capitaine d'Ithilien",
    "cave troll": "Troll des Cavernes",
    "chief's men's ally": "Allié des Hommes du Chef",
    "coldly still": "Froidement Immobile",
    "conqueror of arthedain": "Conquérant de l'Arthedain",
    "dangerous guide": "Guide Dangereux",
    "dark enemy": "Ennemi Sombre",
    "dark horseman": "Cavalier Sombre",
    "dark lord": "Seigneur Ténébreux",
    "dark predator": "Prédateur Sombre",
    "dark shadow": "Ombre Sombre",
    "dark threat": "Menace Sombre",
    "defender of rohan": "Défenseur du Rohan",
    "demon of might": "Démon de Puissance",
    "denethor's handman": "Aide de Denethor",
    "desirous of power": "Avide de Pouvoir",
    "destined guide": "Guide Destiné",
    "duplicitous assassin": "Assassin Fourbe",
    "duplicitous lieutenant": "Lieutenant Fourbe",
    "duplicitous specter": "Spectre Fourbe",
    "dutiful marshal": "Maréchal Dévoué",
    "eager hunter": "Chasseur Impatient",
    "elder ent": "Ent Ancien",
    "elven long knife": "Longue Dague Elfique",
    "elven-smith": "Forgeron Elfe",
    "enraged shepherd": "Berger Enragé",
    "eternally threatening": "Éternellement Menaçant",
    "fell rider": "Cavalier Funeste",
    "filthy rebel": "Rebelle Immonde",
    "fleet-footed hunter": "Chasseur au Pied Léger",
    "forged with black steel": "Forgé d'Acier Noir",
    "forged by telchar": "Forgé par Telchar",
    "giant among the swertings": "Géant parmi les Swertings",
    "greatest of the mearas": "Le Plus Grand des Mearas",
    "hastiest of all ents": "Le Plus Prompt de Tous les Ents",
    "heir to the throne of gondor": "Héritier du Trône de Gondor",
    "high king of the noldor": "Haut Roi des Noldor",
    "hopeless": "Sans Espoir",
    "northman": "Homme du Nord",
    "horsemaster": "Maître des Chevaux",
    "in the bloom of health": "En Pleine Santé",
    "innocent traveler": "Voyageur Innocent",
    "instigator of insurrection": "Instigateur d'Insurrection",
    "ithilien longbow": "Arc Long d'Ithilien",
    "keeper of ancient texts": "Gardien des Textes Anciens",
    "lady of the mark": "Dame de la Marche",
    "leader's mount": "Monture du Meneur",
    "little master": "Petit Maître",
    "lover of pipeweed": "Amateur d'Herbe à Pipe",
    "loyal friend": "Ami Loyal",
    "loyal lieutenant": "Lieutenant Loyal",
    "maker of fine ales": "Brasseur de Fines Bières",
    "many-tentacled creature": "Créature aux Multiples Tentacules",
    "master of the white hand": "Maître de la Main Blanche",
    "mighty longsword": "Puissante Épée Longue",
    "mirkwood archer": "Archer de la Forêt Noire",
    "misty mountain eagle": "Aigle des Monts Brumeux",
    "morgul leader": "Meneur de Morgul",
    "noble mearas": "Noble Mearas",
    "northman, king of rohan": "Homme du Nord, Roi du Rohan",
    "now perfected": "Désormais Parfait",
    "of the woodland realm": "Du Royaume Sylvestre",
    "on the edge of madness": "Au Bord de la Folie",
    "opinionated guide": "Guide Opinâtre",
    "orc beater": "Brise-Orque",
    "pitiable guide": "Guide Pitoyable",
    "powerful guide": "Guide Puissant",
    "proud and noble man": "Homme Fier et Noble",
    "ranger's longbow": "Arc Long de Rôdeur",
    "red-faced landlord": "Aubergiste Rougeaud",
    "relentless hunter": "Chasseur Implacable",
    "resilient captain": "Capitaine Résilient",
    "resolute friend": "Ami Résolu",
    "returned": "De Retour",
    "royal maiden": "Demoiselle Royale",
    "sentry of the golden wood": "Sentinelle de la Forêt Dorée",
    "servant of another master": "Serviteur d'un Autre Maître",
    "servant of sauron": "Serviteur de Sauron",
    "she-elf": "Dame Elfe",
    "shirriff cock-robin": "Shiriff",
    "silvan elf": "Elfe Sylvain",
    "skeptical guide": "Guide Sceptique",
    "son of gróin": "Fils de Gróin",
    "son of háma": "Fils de Háma",
    "swift hunter": "Chasseur Rapide",
    "sword that was broken": "Épée qui fut Brisée",
    "sword-bearer": "Porteur d'Épée",
    "the great horn": "Le Grand Cor",
    "the old": "L'Ancien",
    "the short one": "Le Petit",
    "the tall one": "Le Grand",
    "the windlord": "Le Seigneur des Vents",
    "threatening guide": "Guide Menaceur",
    "tower captain": "Capitaine de la Tour",
    "treacherous captain": "Capitaine Perfide",
    "trusty weapon": "Arme Fidèle",
    "ugly fellow": "Sale Personnage",
    "weapon of command": "Arme de Commandement",
    "weary from the journey": "Fatigué du Voyage",
    "well-traveled guide": "Guide Expérimenté",
    "willing fighter": "Combattante Volontaire",
    "wise guide": "Guide Sage",
    "witless worm": "Ver Sans Cervelle",
    "woodland maid": "Demoiselle des Bois",
    "wretched and hungry": "Misérable et Affamé",
    "éored captain": "Capitaine d'Éored",
    "the ring of doom": "L'Anneau de Perdition",
    "the great ring": "Le Grand Anneau",
    "the ruling ring": "L'Anneau Souverain",
}


def title_case_fr(s: str) -> str:
    """Capitalise à la Decipher VF (mots importants)."""
    return s  # déjà casse titre dans nos overrides


def translate_phrase(en: str, exact: dict[str, str], overrides: dict[str, str]) -> str | None:
    en_n = norm_apos(en)
    if not en_n:
        return None
    low = en_n.lower()
    if low in overrides:
        return overrides[low]
    if low in exact:
        return exact[low]
    return None


def should_keep_title(en: str) -> bool:
    en_n = norm_apos(en)
    if en_n in KEEP_TITLE and en_n.lower() not in TITLE_OVERRIDE:
        # exceptions already in override (leaflock, librarian, etc.)
        if en_n.lower() in TITLE_OVERRIDE:
            return False
        # keep pure proper / quenya unless overridden
        if en_n in {
            "Andúril",
            "Aragorn",
            "Arwen",
            "Boromir",
            "Celebring",
            "Damrod",
            "Denethor",
            "Dol Guldur",
            "Dínendal",
            "Faramir",
            "Fredegar Bolger",
            "Gandalf",
            "Gil-galad",
            "Gimli",
            "Glamdring",
            "Glóin",
            "Gollum",
            "Gorbag",
            "Gothmog",
            "Gwaihir",
            "Haldir",
            "Haleth",
            "Imladris",
            "Isildur",
            "Legolas",
            "Lurtz",
            "Mablung",
            "Madril",
            "Meneldor",
            "Merry",
            "Miruvóre",
            "Mithlond",
            "Namárië",
            "Narsil",
            "Nurn",
            "Orophin",
            "Pippin",
            "Rúmil",
            "Sam",
            "Shagrat",
            "Sméagol",
            "Thorin III",
            "Théoden",
            "Uruviel",
            "Éomer",
            "Éowyn",
        } or en_n.startswith("Úlairë"):
            return True
        if en_n in {"Mellon!"}:
            return True
    if en_n.startswith("Úlairë"):
        return True
    return False


def translate_title(en: str, exact: dict[str, str]) -> tuple[str, str]:
    """Returns (fr, source) source in exact|override|keep|missing."""
    en_n = norm_apos(en)
    low = en_n.lower()
    if low in TITLE_OVERRIDE:
        return TITLE_OVERRIDE[low], "override"
    if low in exact:
        return exact[low], "exact"
    if should_keep_title(en_n):
        return en_n, "keep"
    # possessive fallback
    m = re.match(r"^(.+)'s (.+)$", en_n, re.I)
    if m:
        owner, thing = m.group(1), m.group(2)
        owner_fr = NAME_FR.get(owner.lower(), owner)
        thing_fr = THING.get(thing.lower()) or translate_phrase(thing, exact, TITLE_OVERRIDE) or thing
        # L'/Le/La devant voyelle parfois
        art = "L'" if thing_fr[:1].lower() in "aeiouéèêàâùûôîïü" else ""
        if art:
            return f"{art}{thing_fr} de {owner_fr}", "pattern"
        return f"{thing_fr} de {owner_fr}", "pattern"
    return en_n, "missing"


def translate_sub(en: str, exact: dict[str, str]) -> tuple[str, str]:
    en_n = norm_apos(en)
    low = en_n.lower()
    if low in SUB_OVERRIDE:
        return SUB_OVERRIDE[low], "override"
    if low in exact:
        return exact[low], "exact"
    if en_n in KEEP_SUB or low in {k.lower() for k in KEEP_SUB}:
        # she-elf overridden
        if low == "she-elf":
            return SUB_OVERRIDE[low], "override"
        return en_n, "keep"
    return en_n, "missing"


def card_in_scope(cid: str, set_val: str) -> bool:
    if not cid or cid.startswith("0"):
        return False
    if cid.startswith("SPD") or cid == "13R136":
        return True
    try:
        return int(set_val) >= 15
    except ValueError:
        return False


def main() -> None:
    exact = load_exact()
    with CSV_PATH.open(encoding="cp1252", newline="") as f:
        reader = csv.DictReader(f)
        fieldnames = reader.fieldnames
        rows = list(reader)

    changes: list[dict] = []
    missing_titles: list[str] = []
    missing_subs: list[str] = []
    n_title = n_sub = 0

    for r in rows:
        cid = (r.get("Collectors Info") or "").strip()
        if not card_in_scope(cid, r.get("Set") or ""):
            continue
        en_t = norm_apos(r.get("Title") or "")
        en_s = norm_apos(r.get("Subtitle") or "")
        fr_t = norm_apos(r.get("French Title") or "")
        fr_s = norm_apos(r.get("French Subtitle") or "")

        new_t, src_t = translate_title(en_t, exact) if en_t else ("", "keep")
        new_s, src_s = translate_sub(en_s, exact) if en_s else ("", "keep")

        title_changed = False
        sub_changed = False

        if en_t and (not fr_t or fr_t == en_t) and new_t != en_t:
            r["French Title"] = new_t
            title_changed = True
            n_title += 1
            if src_t == "missing":
                missing_titles.append(f"{cid}: {en_t}")
        elif en_t and (not fr_t or fr_t == en_t) and new_t == en_t and src_t == "missing":
            missing_titles.append(f"{cid}: {en_t}")

        if en_s and (not fr_s or fr_s == en_s) and new_s != en_s:
            r["French Subtitle"] = new_s
            sub_changed = True
            n_sub += 1
            if src_s == "missing":
                missing_subs.append(f"{cid}: {en_s}")
        elif en_s and (not fr_s or fr_s == en_s) and new_s == en_s and src_s == "missing":
            missing_subs.append(f"{cid}: {en_s}")

        if title_changed or sub_changed or (
            en_t and fr_t == en_t and new_t != en_t
        ) or (en_s and (not fr_s or fr_s == en_s) and new_s != en_s):
            # record for review whenever we have a VO that needed work
            pass

        # Always list cards where EN title/sub needed FR (including keep proper for transparency? only changed + still EN phrases)
        if title_changed or sub_changed:
            changes.append(
                {
                    "cid": cid,
                    "en_t": en_t,
                    "en_s": en_s,
                    "fr_t": r.get("French Title") or "",
                    "fr_s": r.get("French Subtitle") or "",
                    "src_t": src_t if title_changed else "",
                    "src_s": src_s if sub_changed else "",
                }
            )

    def to_csv_charset(s: str) -> str:
        """CSV historique ≈ cp1252 : normaliser glyphes hors plage si besoin."""
        if not s:
            return s
        return (
            s.replace("œ", "oe")
            .replace("Œ", "OE")
            .replace("—", "-")
            .replace("–", "-")
            .replace("’", "'")
            .replace("‘", "'")
            .replace("\u2019", "'")
            .replace("“", '"')
            .replace("”", '"')
            .replace("…", "...")
        )

    with CSV_PATH.open("w", encoding="cp1252", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames, lineterminator="\n")
        writer.writeheader()
        for r in rows:
            # Ne normaliser que ce qu'on a pu injecter (titre/sous-titre FR)
            for key in ("French Title", "French Subtitle"):
                if r.get(key):
                    r[key] = to_csv_charset(r[key])
            writer.writerow(r)

    OUT_TSV.parent.mkdir(exist_ok=True)
    with OUT_TSV.open("w", encoding="utf-8") as f:
        f.write("id\tVO\tVF\tsource\n")
        for c in changes:
            vo = c["en_t"] + (f" — {c['en_s']}" if c["en_s"] else "")
            vf = c["fr_t"] + (f" — {c['fr_s']}" if c["fr_s"] else "")
            src = ",".join(x for x in (c["src_t"], c["src_s"]) if x)
            f.write(f"{c['cid']}\t{vo}\t{vf}\t{src}\n")

    with OUT_MD.open("w", encoding="utf-8") as f:
        f.write("# Titres / sous-titres VO → VF (sets 15–19 + SPD)\n\n")
        f.write("| Id | VO | VF |\n| --- | --- | --- |\n")
        for c in changes:
            vo = c["en_t"] + (f" — *{c['en_s']}*" if c["en_s"] else "")
            vf = c["fr_t"] + (f" — *{c['fr_s']}*" if c["fr_s"] else "")
            f.write(f"| `{c['cid']}` | {vo} | {vf} |\n")

    print(f"Titres mis à jour : {n_title}")
    print(f"Sous-titres mis à jour : {n_sub}")
    print(f"Lignes dans le tableau : {len(changes)}")
    print(f"Écrit : {OUT_TSV}")
    print(f"Écrit : {OUT_MD}")
    if missing_titles:
        print(f"ATTENTION titres non résolus ({len(missing_titles)}):")
        for x in missing_titles[:40]:
            print(" ", x)
    if missing_subs:
        print(f"ATTENTION sous-titres non résolus ({len(missing_subs)}):")
        for x in missing_subs[:40]:
            print(" ", x)


if __name__ == "__main__":
    main()
