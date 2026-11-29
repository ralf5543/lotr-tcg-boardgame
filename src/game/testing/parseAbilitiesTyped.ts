import {
    parseAbilities as parseAbilitiesRaw,
    parseSiteAbilities as parseSiteAbilitiesRaw,
} from '../../../scripts/convert/parsers';
import type { Ability } from '../types';

/**
 * Le convertisseur renvoie des enregistrements souples (`Record<string, unknown>`) ;
 * les tests lisent / injectent le modèle `Ability` du moteur.
 */
export const parseAbilities = (
    ...args: Parameters<typeof parseAbilitiesRaw>
): Ability[] | undefined =>
    parseAbilitiesRaw(...args) as unknown as Ability[] | undefined;

export const parseSiteAbilities = (
    ...args: Parameters<typeof parseSiteAbilitiesRaw>
): Ability[] | undefined =>
    parseSiteAbilitiesRaw(...args) as unknown as Ability[] | undefined;
