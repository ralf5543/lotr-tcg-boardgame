import type { CardState, CostOption, GameState } from '../types';
import { validateToPlayOption } from '../engine/validations/checkToPlayConditions';
import { addThreats } from './threats';
import { areBurdenRemovalsForbidden } from './sites';

/** Signature des coûts auto (hors spot / exert à désigner). */
export function toPlayAutomaticCostSig(opt: CostOption): string {
    return [
        `ab:${opt.addBurdens || 0}`,
        `rb:${opt.removeBurdens || 0}`,
        `at:${opt.addThreats || 0}`,
        `rt:${opt.removeThreats || 0}`,
        `atw:${opt.addTwilight || 0}`,
        `rtw:${opt.removeTwilight || 0}`,
    ].join('|');
}

export type ValidToPlayOption = {
    index: number;
    option: CostOption;
};

/** Options `toPlay` actuellement payables. */
export function listValidToPlayOptions(
    G: GameState,
    card: CardState,
    ownerId: string,
    phase?: string
): ValidToPlayOption[] {
    const playContext = { G, ctx: { phase }, playerID: ownerId };
    const out: ValidToPlayOption[] = [];
    (card.toPlay || []).forEach((opt, index) => {
        if (validateToPlayOption(opt, card, playContext).valid) {
            out.push({ index, option: opt });
        }
    });
    return out;
}

/**
 * Choix joueur si ≥2 options valides avec des coûts auto différents
 * (ex. Seeing Stone : spot vit.≥3 vs spot + 2 menaces).
 */
export function needsToPlayOptionChoice(
    valid: ValidToPlayOption[]
): boolean {
    if (valid.length < 2) return false;
    const sigs = new Set(valid.map((v) => toPlayAutomaticCostSig(v.option)));
    return sigs.size > 1;
}

/** Libellé FR d’une option toPlay (toaster de choix). */
export function formatToPlayOptionLabel(opt: CostOption): string {
    const parts: string[] = [];
    const spot = opt.spot?.[0];
    if (spot) {
        const tokens = Array.isArray(spot.target)
            ? spot.target.flat().filter((t) => typeof t === 'string')
            : [];
        const culture = tokens.find((t) =>
            [
                'GONDOR',
                'ROHAN',
                'ELVEN',
                'DWARVEN',
                'SHIRE',
                'GANDALF',
                'ISENGARD',
                'SAURON',
                'WRAITH',
                'ORC',
                'MEN',
                'URUK_HAI',
                'GOLLUM',
            ].includes(t)
        );
        const role = tokens.find((t) =>
            ['MAN', 'COMPANION', 'MINION', 'ALLY', 'WIZARD', 'ELF', 'DWARF', 'HOBBIT'].includes(
                t
            )
        );
        // Même ordre que formatFilterList : race/classe puis symbole culture
        // (« homme <symbol>gondor</symbol> », pas l’inverse).
        const cultureSym = culture
            ? `<symbol>${culture.toLowerCase().replace(/_/g, '')}</symbol>`
            : '';
        const roleFr =
            role === 'MAN'
                ? 'homme'
                : role === 'COMPANION'
                  ? 'compagnon'
                  : role === 'MINION'
                    ? 'séide'
                    : role === 'ALLY'
                      ? 'allié'
                      : role === 'WIZARD'
                        ? 'magicien'
                        : role === 'ELF'
                          ? 'elfe'
                          : role === 'DWARF'
                            ? 'nain'
                            : role === 'HOBBIT'
                              ? 'hobbit'
                              : 'personnage';
        let who = cultureSym ? `${roleFr} ${cultureSym}` : roleFr;
        // Pas de « ≥ » : la police LOTRSymbols mappe des glyphes proches
        // sur Rohan (« [ »), ce qui affichait un symbole culture parasite.
        if (typeof spot.minVitality === 'number') {
            who += ` (vitalité ${spot.minVitality} ou plus)`;
        }
        parts.push(`Désigner un ${who}`);
    }
    if (opt.addThreats && opt.addThreats > 0) {
        const n = opt.addThreats;
        parts.push(`ajouter ${n} menace${n > 1 ? 's' : ''}`);
    }
    if (opt.removeThreats && opt.removeThreats > 0) {
        const n = opt.removeThreats;
        parts.push(`retirer ${n} menace${n > 1 ? 's' : ''}`);
    }
    if (opt.addBurdens && opt.addBurdens > 0) {
        const n = opt.addBurdens;
        parts.push(`ajouter ${n} fardeau${n > 1 ? 'x' : ''}`);
    }
    if (opt.removeBurdens && opt.removeBurdens > 0) {
        const n = opt.removeBurdens;
        parts.push(`retirer ${n} fardeau${n > 1 ? 'x' : ''}`);
    }
    if (opt.addTwilight && opt.addTwilight > 0) {
        parts.push(`ajouter <symbol>twilight${opt.addTwilight}</symbol>`);
    }
    if (opt.removeTwilight && opt.removeTwilight > 0) {
        parts.push(`retirer <symbol>twilight${opt.removeTwilight}</symbol>`);
    }
    if (parts.length === 0) return 'Jouer sans coût supplémentaire';
    const text = parts.join(' et ');
    return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Applique les coûts auto d’une option déjà choisie. */
export function applyToPlayOption(
    G: GameState,
    chosen: CostOption
): void {
    const fpId = G.fpPlayerId || '0';
    const fpPlayer = G.players[fpId];

    if (chosen.addBurdens && chosen.addBurdens > 0 && fpPlayer) {
        fpPlayer.burdens = (fpPlayer.burdens || 0) + chosen.addBurdens;
    }
    if (
        chosen.removeBurdens &&
        chosen.removeBurdens > 0 &&
        fpPlayer &&
        !areBurdenRemovalsForbidden(G)
    ) {
        fpPlayer.burdens = Math.max(
            0,
            (fpPlayer.burdens || 0) - chosen.removeBurdens
        );
    }
    if (chosen.addThreats && chosen.addThreats > 0) {
        addThreats(G, chosen.addThreats);
    }
    if (chosen.removeThreats && chosen.removeThreats > 0 && fpPlayer) {
        fpPlayer.threats = Math.max(
            0,
            (fpPlayer.threats || 0) - chosen.removeThreats
        );
    }
}

/**
 * Applique les coûts « To play » automatiques.
 * Sans `optionIndex` : première option valide (comportement historique).
 * Avec index : cette option uniquement (après choix joueur).
 */
export function applyAutomaticToPlayCosts(
    G: GameState,
    card: CardState,
    ownerId: string,
    phase?: string,
    optionIndex?: number
): CostOption | null {
    const playContext = { G, ctx: { phase }, playerID: ownerId };
    let chosen: CostOption | undefined;

    if (typeof optionIndex === 'number') {
        chosen = card.toPlay?.[optionIndex];
        if (
            !chosen ||
            !validateToPlayOption(chosen, card, playContext).valid
        ) {
            return null;
        }
    } else {
        chosen = (card.toPlay || []).find(
            (opt) => validateToPlayOption(opt, card, playContext).valid
        );
    }
    if (!chosen) return null;

    applyToPlayOption(G, chosen);
    return chosen;
}
