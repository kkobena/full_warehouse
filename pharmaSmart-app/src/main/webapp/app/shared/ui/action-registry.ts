/**
 * Registre des actions récurrentes : une action = un libellé, une icône, une sévérité, un rang.
 *
 * Source de vérité de `docs/PLAN-ORGANISATION-BOUTONS-ACTION.md` (§3 et §5). Le vérificateur
 * `verification-boutons.ts` s'en sert pour refuser, dans les barres d'outils et les barres de lot,
 * un même geste rendu de deux façons (Nielsen n° 4, WCAG 3.2.4).
 *
 * Le principe : **la sévérité dit la nature de l'action, le style dit son rang.**
 *
 * | Rang         | Rendu                                   | Par barre             |
 * |--------------|-----------------------------------------|-----------------------|
 * | `principal`  | plein (contour s'il y a déjà un principal) | 1 plein au plus     |
 * | `filtres`    | `info` plein — « Rechercher » seulement | 1 au plus             |
 * | `secondaire` | contour                                 | 0 à 2                 |
 * | `utilitaire` | texte (ou icône seule en texte)         | 0 à 3                 |
 * | `destructif` | `danger` contour, jamais en barre d'outils | barre de lot seulement |
 *
 * Fichier sans dépendance Angular : il est aussi chargé par le script `scripts/verifier-boutons.ts`.
 */

/** Même vocabulaire que `AppButtonSeverity` — dupliqué pour rester importable hors Angular. */
export type SeveriteAction = 'primary' | 'secondary' | 'success' | 'info' | 'warn' | 'danger' | 'help' | 'contrast';

export type RangAction = 'principal' | 'filtres' | 'secondaire' | 'utilitaire' | 'destructif';

/** Rendu du bouton : `plein` par défaut, `contour` (`[outlined]`), `texte` (`[text]`). */
export type StyleBouton = 'plein' | 'contour' | 'texte';

export interface ActionStandard {
  /** Libellé unique, tel qu'il doit s'afficher. */
  readonly libelle: string;
  readonly severite: SeveriteAction;
  readonly rang: RangAction;
  /** Icônes admises (`fa-solid fa-…`). Vide : pas de contrainte. */
  readonly icones: readonly string[];
  /** Libellés refusés au profit de {@link libelle}. Comparés en minuscules. */
  readonly synonymes?: readonly string[];
  /** L'action appartient à la famille « Exporter » : une seule par barre d'outils. */
  readonly export?: boolean;
}

/** Styles admis pour chaque rang dans une barre d'outils ou une barre de lot. */
export const STYLES_PAR_RANG: Readonly<Record<RangAction, readonly StyleBouton[]>> = {
  // Contour quand l'écran a déjà son principal : « Nouvelle vente dépôt » à côté de « Nouvelle vente ».
  principal: ['plein', 'contour'],
  filtres: ['plein'],
  secondaire: ['contour'],
  utilitaire: ['texte'],
  destructif: ['contour'],
};

export const ACTIONS_STANDARD: readonly ActionStandard[] = [
  {
    libelle: 'Rechercher',
    severite: 'info',
    rang: 'filtres',
    icones: ['fa-solid fa-magnifying-glass'],
    synonymes: ['afficher', 'chercher'],
  },
  {
    libelle: 'Enregistrer',
    severite: 'primary',
    rang: 'principal',
    icones: ['fa-solid fa-floppy-disk', 'fa-solid fa-check'],
    synonymes: ['enrégistrer'],
  },
  { libelle: 'Valider', severite: 'primary', rang: 'principal', icones: [] },
  { libelle: 'Clôturer', severite: 'primary', rang: 'principal', icones: [] },
  { libelle: 'Modifier', severite: 'primary', rang: 'principal', icones: ['fa-solid fa-pencil'] },
  { libelle: 'Cloner', severite: 'primary', rang: 'principal', icones: ['fa-solid fa-copy', 'fa-solid fa-clone'] },
  { libelle: 'Exporter', severite: 'secondary', rang: 'secondaire', icones: ['fa-solid fa-download'], synonymes: ['export'], export: true },
  {
    libelle: 'PDF',
    severite: 'secondary',
    rang: 'secondaire',
    icones: ['fa-solid fa-file-pdf'],
    synonymes: ['exporter pdf', 'export pdf', 'exporter en pdf'],
    export: true,
  },
  {
    libelle: 'Excel',
    severite: 'secondary',
    rang: 'secondaire',
    icones: ['fa-solid fa-file-excel'],
    synonymes: ['exporter excel'],
    export: true,
  },
  { libelle: 'CSV', severite: 'secondary', rang: 'secondaire', icones: ['fa-solid fa-file'], export: true },
  { libelle: 'Imprimer', severite: 'secondary', rang: 'secondaire', icones: ['fa-solid fa-print'], export: true },
  { libelle: 'Importer', severite: 'secondary', rang: 'secondaire', icones: ['fa-solid fa-upload'], synonymes: ['importation'] },
  {
    libelle: 'Actualiser',
    severite: 'info',
    rang: 'utilitaire',
    icones: ['fa-solid fa-arrows-rotate'],
    synonymes: ['rafraîchir', 'rafraichir'],
  },
  {
    libelle: 'Effacer les filtres',
    severite: 'secondary',
    rang: 'utilitaire',
    icones: ['fa-solid fa-filter-circle-xmark'],
    synonymes: ['effacer filtres', 'réinitialiser les filtres'],
  },
  { libelle: 'Aide', severite: 'secondary', rang: 'utilitaire', icones: ['fa-solid fa-circle-question'] },
  { libelle: 'Retour', severite: 'secondary', rang: 'utilitaire', icones: ['fa-solid fa-arrow-left'] },
  { libelle: 'Supprimer', severite: 'danger', rang: 'destructif', icones: ['fa-solid fa-trash'] },
];

/**
 * Familles reconnues au préfixe du libellé : « Nouveau client », « Importer rayons »…
 * L'icône n'est pas imposée (une vente a son panier), seulement celles qui contredisent le geste.
 */
export interface FamilleAction {
  readonly prefixe: RegExp;
  readonly severite: SeveriteAction;
  readonly rang: RangAction;
  /** Icônes refusées : `fa-check` annonce une validation, pas une création. */
  readonly iconesRefusees: readonly string[];
}

export const FAMILLES_ACTION: readonly FamilleAction[] = [
  { prefixe: /^(nouveau|nouvelle|nouvel|ajouter|créer)\b/i, severite: 'primary', rang: 'principal', iconesRefusees: ['fa-solid fa-check'] },
  { prefixe: /^importer\b/i, severite: 'secondary', rang: 'secondaire', iconesRefusees: [] },
];

/** Libellés traduits courants : la clé ngx-translate tient lieu de libellé. */
export const CLES_TRADUCTION: Readonly<Record<string, string>> = {
  'warehouseapp.buttons.search': 'Rechercher',
  'warehouseapp.buttons.export': 'Exporter',
  'warehouseapp.buttons.back': 'Retour',
};

/** Sévérités admises sur un bouton de barre d'outils hors registre : `info` et les autres ne classent pas une action. */
export const SEVERITES_BARRE_OUTILS: readonly SeveriteAction[] = ['primary', 'secondary'];

/** Sévérités admises dans une barre de lot : le destructif y a sa place, séparé. */
export const SEVERITES_BARRE_LOT: readonly SeveriteAction[] = ['primary', 'secondary', 'danger'];

/** Plafond de contrôles visibles ensemble dans la zone d'actions d'une barre d'outils. */
export const PLAFOND_ACTIONS_VISIBLES = 4;

const PAR_LIBELLE = new Map<string, ActionStandard>();
for (const action of ACTIONS_STANDARD) {
  PAR_LIBELLE.set(action.libelle.toLowerCase(), action);
}
const PAR_SYNONYME = new Map<string, ActionStandard>();
for (const action of ACTIONS_STANDARD) {
  for (const synonyme of action.synonymes ?? []) {
    PAR_SYNONYME.set(synonyme, action);
  }
}

export function normaliserLibelle(libelle: string): string {
  return libelle.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** L'action dont c'est le libellé exact. */
export function trouverAction(libelle: string): ActionStandard | undefined {
  return PAR_LIBELLE.get(normaliserLibelle(libelle));
}

/** L'action dont c'est un synonyme refusé. */
export function trouverSynonyme(libelle: string): ActionStandard | undefined {
  return PAR_SYNONYME.get(normaliserLibelle(libelle));
}

export function trouverFamille(libelle: string): FamilleAction | undefined {
  return FAMILLES_ACTION.find(famille => famille.prefixe.test(libelle.trim()));
}
