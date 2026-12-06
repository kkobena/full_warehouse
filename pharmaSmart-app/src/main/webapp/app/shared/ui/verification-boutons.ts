/**
 * Vérificateur des boutons d'action dans les gabarits — garde-fou du plan
 * `docs/PLAN-ORGANISATION-BOUTONS-ACTION.md` (§6).
 *
 * Fonction pure : elle reçoit le texte d'un gabarit et rend la liste des écarts. Le test
 * `verification-boutons.spec.ts` la joue sur tous les gabarits ; `npm run lint:boutons` en
 * imprime le rapport.
 *
 * Portée : les barres d'outils (`app-toolbar`) et les barres de lot (`app-bulk-action-bar`).
 * Les formulaires et les modales ne sont pas contrôlés.
 *
 * Le gabarit est parcouru avec ses blocs de contrôle (`@if`, `@else`, `@switch`, `@for`) : deux
 * boutons de branches opposées ne sont jamais visibles ensemble, ils ne comptent donc pas l'un
 * contre l'autre. Les boutons de la variante mobile (`.pharma-show-mobile`) doublent ceux du poste
 * et ne sont contrôlés que pour leur nom.
 *
 * Fichier sans dépendance Angular : il est aussi chargé par `scripts/verifier-boutons.ts`.
 */
import {
  ActionStandard,
  CLES_TRADUCTION,
  FamilleAction,
  normaliserLibelle,
  PLAFOND_ACTIONS_VISIBLES,
  RangAction,
  SEVERITES_BARRE_LOT,
  SEVERITES_BARRE_OUTILS,
  STYLES_PAR_RANG,
  StyleBouton,
  trouverAction,
  trouverFamille,
  trouverSynonyme,
} from './action-registry';

export interface Ecart {
  readonly fichier: string;
  readonly ligne: number;
  readonly regle: string;
  readonly message: string;
}

type ZoneBarreOutils = 'actions' | 'filtres' | 'entete' | 'autre';

export interface Bouton {
  readonly ligne: number;
  /** Position de la balise dans le gabarit : `<` et `>` inclus. */
  readonly debut: number;
  readonly fin: number;
  readonly ordre: number;
  /** Libellé lisible (littéral ou clé de traduction résolue), `null` s'il est calculé. */
  readonly libelle: string | null;
  readonly nomme: boolean;
  /** Sévérités possibles : une seule si elle est écrite en dur, les littéraux de l'expression sinon. */
  readonly severites: readonly string[];
  readonly severiteLiee: boolean;
  readonly style: StyleBouton;
  readonly styleLie: boolean;
  readonly icone: string | null;
  readonly mobile: boolean;
  /** Chemin dans les blocs de contrôle : `[bloc, branche]` du plus externe au plus interne. */
  readonly chemin: readonly (readonly [number, number])[];
  readonly zone: ZoneBarreOutils;
}

export interface Barre {
  readonly type: 'outils' | 'lot';
  readonly ligne: number;
  readonly boutons: Bouton[];
}

const VIDES = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** Analyse les attributs d'une balise ouvrante (texte entre le nom et `>`). */
function lireAttributs(texte: string): Map<string, string> {
  const attributs = new Map<string, string>();
  const motif = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
  let m: RegExpExecArray | null;
  while ((m = motif.exec(texte)) !== null) {
    attributs.set(m[1], m[2] ?? m[3] ?? '');
  }
  return attributs;
}

/** Fin d'une balise ouvrante à partir de `debut` (le `<`), en sautant les guillemets. */
function finDeBalise(html: string, debut: number): number {
  let guillemet: string | null = null;
  for (let i = debut + 1; i < html.length; i++) {
    const c = html[i];
    if (guillemet) {
      if (c === guillemet) {
        guillemet = null;
      }
    } else if (c === '"' || c === "'") {
      guillemet = c;
    } else if (c === '>') {
      return i;
    }
  }
  return html.length - 1;
}

/** Fin d'un groupe parenthésé ouvert en `debut`, en sautant les guillemets. */
function finDeParentheses(html: string, debut: number): number {
  let profondeur = 0;
  let guillemet: string | null = null;
  for (let i = debut; i < html.length; i++) {
    const c = html[i];
    if (guillemet) {
      if (c === guillemet) {
        guillemet = null;
      }
    } else if (c === '"' || c === "'" || c === '`') {
      guillemet = c;
    } else if (c === '(') {
      profondeur++;
    } else if (c === ')') {
      profondeur--;
      if (profondeur === 0) {
        return i;
      }
    }
  }
  return html.length - 1;
}

function libelleDe(attributs: Map<string, string>): { libelle: string | null; present: boolean } {
  const brut = attributs.get('label');
  if (brut !== undefined) {
    const cle = /'([\w.]+)'\s*\|\s*translate/.exec(brut);
    if (cle) {
      return { libelle: CLES_TRADUCTION[cle[1].toLowerCase()] ?? null, present: true };
    }
    if (brut.includes('{{')) {
      return { libelle: null, present: true };
    }
    return { libelle: brut.trim() || null, present: brut.trim() !== '' };
  }
  const lie = attributs.get('[label]');
  if (lie !== undefined) {
    const cle = /^'([\w.]+)'\s*\|\s*translate$/.exec(lie.trim());
    if (cle) {
      return { libelle: CLES_TRADUCTION[cle[1].toLowerCase()] ?? null, present: true };
    }
    const litteral = /^'([^']*)'$/.exec(lie.trim());
    return { libelle: litteral ? litteral[1] : null, present: true };
  }
  return { libelle: null, present: false };
}

function booleen(attributs: Map<string, string>, nom: string): { valeur: boolean; lie: boolean } {
  const lie = attributs.get(`[${nom}]`);
  if (lie !== undefined) {
    const v = lie.trim();
    if (v === 'true' || v === 'false') {
      return { valeur: v === 'true', lie: false };
    }
    return { valeur: false, lie: true };
  }
  const brut = attributs.get(nom);
  return { valeur: brut !== undefined && brut !== 'false', lie: false };
}

function lireBouton(
  attributs: Map<string, string>,
  [debut, fin]: readonly [number, number],
  ligne: number,
  ordre: number,
  mobile: boolean,
  chemin: readonly (readonly [number, number])[],
  zone: ZoneBarreOutils,
): Bouton {
  const lu = libelleDe(attributs);
  const { present } = lu;
  // Bouton icône seul : son nom accessible tient lieu de libellé pour le registre.
  const libelle = lu.libelle ?? (attributs.get('ariaLabel')?.trim() || null);
  const nomme =
    present || ['ariaLabel', '[ariaLabel]', 'aria-label', '[attr.aria-label]'].some(nom => (attributs.get(nom) ?? '').trim() !== '');

  let severites: string[] = ['primary'];
  let severiteLiee = false;
  const severiteLitterale = /^\s*'([a-z]+)'\s*$/.exec(attributs.get('[severity]') ?? '');
  if (severiteLitterale) {
    // `[severity]="'warn'"` : une constante, contrôlée comme si elle était écrite en dur.
    severites = [severiteLitterale[1]];
  } else if (attributs.has('[severity]')) {
    severiteLiee = true;
    severites = [...(attributs.get('[severity]') ?? '').matchAll(/'([a-z]+)'/g)].map(m => m[1]);
  } else if (attributs.has('severity')) {
    severites = [attributs.get('severity') ?? 'primary'];
  }

  const texte = booleen(attributs, 'text');
  const contour = booleen(attributs, 'outlined');
  const style: StyleBouton = texte.valeur ? 'texte' : contour.valeur ? 'contour' : 'plein';

  const icone = attributs.get('icon')?.trim() || null;

  return {
    ligne,
    debut,
    fin,
    ordre,
    libelle,
    nomme,
    severites,
    severiteLiee,
    style,
    styleLie: texte.lie || contour.lie,
    icone,
    mobile,
    chemin,
    zone,
  };
}

/**
 * Libellé d'un export : « Exporter », « PDF », « Excel », « CSV » et leurs variantes (« Exporter en PDF »,
 * « Exporter (CSV) »). « Imprimer » n'en est un que dans une barre d'outils — ailleurs il imprime
 * un document (ticket, reçu, étiquette).
 */
function estExport(libelle: string, enBarre: boolean): boolean {
  const norme = normaliserLibelle(libelle);
  if (norme === 'imprimer') {
    return enBarre;
  }
  if (trouverAction(norme)?.export || trouverSynonyme(norme)?.export) {
    return true;
  }
  // « Exporter », « Exporter (CSV) », « Exporter en Excel (.xlsx) » — pas « Exporter ses données ».
  return /^export(er)?$/.test(norme) || /^export(er)?\b.*\b(pdf|excel|xlsx|csv)\b/.test(norme);
}

interface Cadre {
  readonly genre: 'element' | 'bloc';
  readonly nom: string;
  /** Pour un élément : ce qu'il ouvre. */
  readonly barre?: Barre;
  readonly zone?: ZoneBarreOutils;
  readonly mobile?: boolean;
  /** Pied de modale : sa validation suit la règle des modales, pas celle des exports. */
  readonly piedDeModale?: boolean;
  /** Pour un bloc de contrôle. */
  bloc?: number;
  branche?: number;
}

/** Parcourt le gabarit et rend ses barres, avec leurs boutons ; signale les barres faites à la main. */
function lireBarres(fichier: string, html: string, ecarts: Ecart[]): Barre[] {
  const barres: Barre[] = [];
  const pile: Cadre[] = [];
  let ligne = 1;
  let curseurLigne = 0;
  let prochainBloc = 0;
  let ordre = 0;

  const ligneA = (index: number): number => {
    for (; curseurLigne < index; curseurLigne++) {
      if (html[curseurLigne] === '\n') {
        ligne++;
      }
    }
    return ligne;
  };
  const contexte = (): { barre?: Barre; zone: ZoneBarreOutils; mobile: boolean } => {
    let zone: ZoneBarreOutils | undefined;
    let mobile = false;
    for (let k = pile.length - 1; k >= 0; k--) {
      const cadre = pile[k];
      if (cadre.mobile) {
        mobile = true;
      }
      if (cadre.zone && !zone) {
        zone = cadre.zone;
      }
      if (cadre.barre) {
        return { barre: cadre.barre, zone: zone ?? 'autre', mobile };
      }
    }
    return { zone: 'autre', mobile };
  };
  const chemin = (): (readonly [number, number])[] =>
    // Le @switch ne porte pas de chemin propre : ce sont ses @case qui sont des branches.
    pile.filter(c => c.genre === 'bloc' && c.nom !== 'switch').map(c => [c.bloc!, c.branche!] as const);

  /** Après une accolade fermante : `@else`, `@else if (…)` ou `@empty` ouvrent une branche sœur. */
  const brancheSuivante = (depuis: number): number | null => {
    const m = /^\s*@(else(\s+if\s*)?|empty)\b/.exec(html.slice(depuis, depuis + 40));
    if (!m) {
      return null;
    }
    let i = depuis + m[0].length;
    while (/\s/.test(html[i])) {
      i++;
    }
    if (html[i] === '(') {
      i = finDeParentheses(html, i) + 1;
    }
    const accolade = html.indexOf('{', i);
    return accolade < 0 ? null : accolade + 1;
  };

  let i = 0;
  while (i < html.length) {
    if (html.startsWith('<!--', i)) {
      const fin = html.indexOf('-->', i);
      i = fin < 0 ? html.length : fin + 3;
      continue;
    }
    if (html.startsWith('{{', i)) {
      const fin = html.indexOf('}}', i);
      i = fin < 0 ? html.length : fin + 2;
      continue;
    }
    if (html.startsWith('</', i)) {
      const fin = html.indexOf('>', i);
      const nom = html
        .slice(i + 2, fin)
        .trim()
        .toLowerCase();
      // Ferme l'élément du même nom le plus proche (tolère un gabarit mal équilibré).
      for (let k = pile.length - 1; k >= 0; k--) {
        if (pile[k].genre === 'element' && pile[k].nom === nom) {
          pile.length = k;
          break;
        }
        if (pile[k].genre === 'bloc') {
          break;
        }
      }
      i = fin + 1;
      continue;
    }
    if (html[i] === '<' && /[a-zA-Z]/.test(html[i + 1] ?? '')) {
      const fin = finDeBalise(html, i);
      const brut = html.slice(i + 1, fin);
      const nom = /^[\w-]+/.exec(brut)![0].toLowerCase();
      const attributs = lireAttributs(brut.slice(nom.length));
      const autoFermant = brut.trimEnd().endsWith('/') || VIDES.has(nom);
      const n = ligneA(i);
      const classes = (attributs.get('class') ?? '').split(/\s+/);
      const ctx = contexte();

      if (nom === 'app-button' || nom === 'app-split-button') {
        const masque = attributs.get('[hidden]')?.trim() === 'true' || attributs.has('hidden');
        if (ctx.barre && !masque) {
          ctx.barre.boutons.push(lireBouton(attributs, [i, fin], n, ordre++, ctx.mobile, chemin(), ctx.zone));
        }
        // Bouton icône seule : l'infobulle ou le nom accessible dit ce qu'il fait.
        const libelle = libelleDe(attributs).libelle ?? (attributs.get('ariaLabel')?.trim() || attributs.get('ngbTooltip')?.trim() || null);
        // Pied de modale : « Exporter » y valide la fenêtre. Ligne de tableau : l'export d'un seul document.
        const horsPerimetre = pile.some(c => c.piedDeModale || c.nom === 'td');
        if (libelle && !horsPerimetre && estExport(libelle, ctx.barre !== undefined)) {
          ecarts.push({
            fichier,
            ligne: n,
            regle: 'export-composant',
            message: `« ${libelle} » : un export s’écrit <app-export-button [formats]="…" /> (même apparence partout)`,
          });
        }
      } else if (nom === 'app-export-button' && ctx.barre) {
        // Apparence fixée par le composant : contrôlé comme l'action « Exporter » du registre.
        const norme = new Map([
          ['label', 'Exporter'],
          ['icon', 'fa-solid fa-download'],
          ['severity', 'secondary'],
          ['[outlined]', 'true'],
        ]);
        ctx.barre.boutons.push(lireBouton(norme, [i, fin], n, ordre++, ctx.mobile, chemin(), ctx.zone));
      }

      let cadre: Cadre | null = null;
      if (nom === 'app-toolbar') {
        const barre: Barre = { type: 'outils', ligne: n, boutons: [] };
        barres.push(barre);
        cadre = { genre: 'element', nom, barre };
      } else if (nom === 'app-bulk-action-bar') {
        const barre: Barre = { type: 'lot', ligne: n, boutons: [] };
        barres.push(barre);
        cadre = { genre: 'element', nom, barre };
      } else if (classes.includes('bulk-action-bar')) {
        ecarts.push({
          fichier,
          ligne: n,
          regle: 'barre-lot-composant',
          message: 'barre de lot faite à la main : employer <app-bulk-action-bar>',
        });
        const barre: Barre = { type: 'lot', ligne: n, boutons: [] };
        barres.push(barre);
        cadre = { genre: 'element', nom, barre };
      } else if (classes.includes('pharma-toolbar') && !ctx.barre) {
        ecarts.push({
          fichier,
          ligne: n,
          regle: 'barre-outils-composant',
          message: 'barre d’outils faite à la main : employer <app-toolbar>',
        });
        const barre: Barre = { type: 'outils', ligne: n, boutons: [] };
        barres.push(barre);
        cadre = { genre: 'element', nom, barre, zone: 'actions' };
      } else {
        const projection = attributs.get('ngProjectAs') ?? '';
        const zone: ZoneBarreOutils | undefined =
          projection === '[toolbarActions]' || attributs.has('toolbarActions') || classes.includes('pharma-toolbar-actions')
            ? 'actions'
            : projection === '[toolbarFilters]' || attributs.has('toolbarFilters')
              ? 'filtres'
              : projection === '[toolbarHeaderExtra]' || attributs.has('toolbarHeaderExtra')
                ? 'entete'
                : undefined;
        const mobile = classes.includes('pharma-show-mobile');
        const piedDeModale = classes.includes('modal-footer') || projection === '[footer]' || attributs.has('modalFooter');
        cadre = { genre: 'element', nom, zone, mobile, piedDeModale };
      }
      if (!autoFermant) {
        pile.push(cadre);
      }
      i = fin + 1;
      continue;
    }
    if (html[i] === '@') {
      const m = /^@(if|for|switch|case|default|defer|placeholder|loading|error)\b/.exec(html.slice(i, i + 15));
      if (m) {
        let j = i + m[0].length;
        while (/\s/.test(html[j])) {
          j++;
        }
        if (html[j] === '(') {
          j = finDeParentheses(html, j) + 1;
        }
        const accolade = html.indexOf('{', j);
        const parent = pile[pile.length - 1];
        if ((m[1] === 'case' || m[1] === 'default') && parent?.genre === 'bloc' && parent.nom === 'switch') {
          // Chaque @case est une branche du @switch : un seul est rendu.
          const cadre: Cadre = { genre: 'bloc', nom: m[1], bloc: parent.bloc, branche: parent.branche! + 1 };
          parent.branche = parent.branche! + 1;
          pile.push(cadre);
        } else if (m[1] === 'switch') {
          // Le @switch lui-même ne porte pas de chemin : ses @case, si.
          pile.push({ genre: 'bloc', nom: 'switch', bloc: prochainBloc++, branche: 0 });
        } else {
          pile.push({ genre: 'bloc', nom: m[1], bloc: prochainBloc++, branche: 0 });
        }
        i = accolade + 1;
        continue;
      }
      if (html.startsWith('@let', i)) {
        const fin = html.indexOf(';', i);
        i = fin < 0 ? html.length : fin + 1;
        continue;
      }
    }
    if (html[i] === '}') {
      // Ferme le bloc de contrôle le plus proche, en abandonnant les éléments laissés ouverts.
      let k = pile.length - 1;
      while (k >= 0 && pile[k].genre !== 'bloc') {
        k--;
      }
      if (k >= 0) {
        const cadre = pile[k];
        pile.length = k;
        const suite = brancheSuivante(i + 1);
        if (suite !== null && cadre.nom !== 'case' && cadre.nom !== 'default') {
          pile.push({ genre: 'bloc', nom: cadre.nom, bloc: cadre.bloc, branche: cadre.branche! + 1 });
          i = suite;
          continue;
        }
      }
      i++;
      continue;
    }
    i++;
  }
  return barres;
}

/** Deux boutons de branches différentes d'un même bloc ne sont jamais visibles ensemble. */
function exclusifs(a: Bouton, b: Bouton): boolean {
  const ca = a.chemin;
  const cb = b.chemin;
  for (const [bloc, branche] of ca) {
    const autre = cb.find(([blocB]) => blocB === bloc);
    if (autre && autre[1] !== branche) {
      return true;
    }
  }
  return false;
}

/** Nombre maximal de boutons visibles en même temps. */
function maxVisibles(boutons: readonly Bouton[], profondeur = 0): number {
  let total = 0;
  const parBloc = new Map<number, Map<number, Bouton[]>>();
  for (const bouton of boutons) {
    const etape = bouton.chemin[profondeur];
    if (!etape) {
      total++;
      continue;
    }
    const branches = parBloc.get(etape[0]) ?? new Map<number, Bouton[]>();
    branches.set(etape[1], [...(branches.get(etape[1]) ?? []), bouton]);
    parBloc.set(etape[0], branches);
  }
  for (const branches of parBloc.values()) {
    total += Math.max(...[...branches.values()].map(groupe => maxVisibles(groupe, profondeur + 1)));
  }
  return total;
}

interface Norme {
  readonly severite: string;
  readonly rang: RangAction;
  readonly icones: readonly string[];
  readonly iconesRefusees: readonly string[];
  readonly export: boolean;
}

function normeDe(libelle: string | null): Norme | null {
  if (!libelle) {
    return null;
  }
  const action: ActionStandard | undefined = trouverAction(libelle);
  if (action) {
    return { severite: action.severite, rang: action.rang, icones: action.icones, iconesRefusees: [], export: action.export ?? false };
  }
  const famille: FamilleAction | undefined = trouverFamille(libelle);
  if (famille) {
    return { severite: famille.severite, rang: famille.rang, icones: [], iconesRefusees: famille.iconesRefusees, export: false };
  }
  return null;
}

const plein = (b: Bouton): boolean => b.style === 'plein' && !b.styleLie;
const estRechercher = (b: Bouton): boolean => b.libelle !== null && trouverAction(b.libelle)?.rang === 'filtres';
const estPrincipalPlein = (b: Bouton): boolean => plein(b) && !b.severiteLiee && b.severites[0] === 'primary';

function verifierBouton(fichier: string, barre: Barre, b: Bouton, ecarts: Ecart[]): void {
  const ecart = (regle: string, message: string): void => {
    ecarts.push({ fichier, ligne: b.ligne, regle, message });
  };
  const nom = b.libelle ?? b.icone ?? '?';

  if (!b.nomme) {
    ecart('nom', `bouton « ${b.icone ?? '?'} » sans libellé ni ariaLabel`);
  }
  if (b.mobile) {
    return;
  }
  if (b.libelle) {
    const synonyme = trouverSynonyme(b.libelle);
    if (synonyme) {
      ecart('synonyme', `« ${b.libelle} » : écrire « ${synonyme.libelle} »`);
    }
  }

  const norme = normeDe(b.libelle);
  const admises = barre.type === 'outils' ? SEVERITES_BARRE_OUTILS : SEVERITES_BARRE_LOT;

  if (norme) {
    if (barre.type === 'outils' && norme.rang === 'destructif') {
      ecart('destructif', `« ${nom} » : une action destructive n’a pas sa place dans la barre d’outils`);
    }
    if (!b.severiteLiee && b.severites[0] !== norme.severite) {
      ecart('severite', `« ${nom} » : sévérité ${b.severites[0]}, attendu ${norme.severite}`);
    }
    if (b.icone && !b.icone.startsWith('{') && norme.icones.length > 0 && !norme.icones.includes(b.icone)) {
      ecart('icone', `« ${nom} » : icône ${b.icone}, attendu ${norme.icones.join(' ou ')}`);
    }
    if (b.icone && norme.iconesRefusees.includes(b.icone)) {
      ecart('icone', `« ${nom} » : l’icône ${b.icone} annonce une validation, pas ce geste`);
    }
    if (!b.styleLie && !STYLES_PAR_RANG[norme.rang].includes(b.style)) {
      ecart('rang', `« ${nom} » (${norme.rang}) : style ${b.style}, attendu ${STYLES_PAR_RANG[norme.rang].join(' ou ')}`);
    }
  } else {
    const refusees = b.severites.filter(s => !admises.includes(s as never));
    if (refusees.length > 0) {
      ecart('severite', `« ${nom} » : sévérité ${refusees.join('/')} hors ${admises.join(', ')} (couleur d’état, pas d’action)`);
    }
    if (plein(b) && !b.severiteLiee && b.severites[0] !== 'primary') {
      ecart('rang', `« ${nom} » : plein réservé au principal — passer en contour ou en texte`);
    }
  }
}

function verifierBarreOutils(fichier: string, barre: Barre, ecarts: Ecart[]): void {
  const visibles = barre.boutons.filter(b => !b.mobile);
  const ecart = (ligne: number, regle: string, message: string): void => {
    ecarts.push({ fichier, ligne, regle, message });
  };

  const principaux = visibles.filter(b => estPrincipalPlein(b) && !estRechercher(b));
  if (maxVisibles(principaux) > 1) {
    ecart(principaux[1].ligne, 'principal-unique', `${maxVisibles(principaux)} boutons principaux pleins visibles ensemble (1 au plus)`);
  }
  const recherches = visibles.filter(b => estRechercher(b) && plein(b));
  if (maxVisibles(recherches) > 1) {
    ecart(recherches[1].ligne, 'principal-unique', 'plusieurs « Rechercher » visibles ensemble');
  }

  const exports = visibles.filter(b => normeDe(b.libelle)?.export);
  if (maxVisibles(exports) > 1) {
    ecart(exports[1].ligne, 'export-unique', `${maxVisibles(exports)} boutons d’export : les regrouper dans un seul « Exporter ▾ »`);
  }

  const actions = visibles.filter(b => b.zone === 'actions');
  if (maxVisibles(actions) > PLAFOND_ACTIONS_VISIBLES) {
    ecart(
      barre.ligne,
      'plafond',
      `${maxVisibles(actions)} boutons visibles dans les actions (${PLAFOND_ACTIONS_VISIBLES} au plus, le reste dans « Plus ▾ »)`,
    );
  }

  for (const principal of actions.filter(b => estPrincipalPlein(b) && !estRechercher(b))) {
    const apres = actions.find(b => b.ordre > principal.ordre && !exclusifs(b, principal));
    if (apres) {
      ecart(principal.ligne, 'position', `« ${principal.libelle ?? principal.icone} » doit être le dernier bouton, au bord droit`);
    }
  }
}

function verifierBarreLot(fichier: string, barre: Barre, ecarts: Ecart[]): void {
  const pleins = barre.boutons.filter(b => plein(b) && !b.severiteLiee);
  if (maxVisibles(pleins) > 1) {
    ecarts.push({ fichier, ligne: pleins[1].ligne, regle: 'principal-unique', message: 'plusieurs boutons pleins dans la barre de lot' });
  }
  for (const b of barre.boutons.filter(x => x.severites.includes('danger'))) {
    if (plein(b)) {
      ecarts.push({
        fichier,
        ligne: b.ligne,
        regle: 'destructif',
        message: `« ${b.libelle} » : destructif en contour, plein seulement dans la confirmation`,
      });
    }
    const apres = barre.boutons.find(x => x.ordre > b.ordre && x.style !== 'texte' && !exclusifs(x, b));
    if (apres) {
      ecarts.push({
        fichier,
        ligne: b.ligne,
        regle: 'position',
        message: `« ${b.libelle} » : le destructif vient en dernier, avant « Désélectionner »`,
      });
    }
  }
}

/**
 * Le gabarit d'un fichier : un `.html` tel quel ; pour un composant `.ts`, son `template: `…`` en ligne,
 * précédé d'autant de lignes vides que de lignes avant lui, pour que les numéros de ligne restent justes.
 * `null` si le fichier n'a pas de gabarit.
 */
export function gabaritDe(chemin: string, source: string): string | null {
  if (chemin.endsWith('.html')) {
    return source;
  }
  if (!chemin.endsWith('.ts') || chemin.endsWith('.spec.ts')) {
    return null;
  }
  const debut = /\btemplate:\s*`/.exec(source);
  if (!debut) {
    return null;
  }
  const ouverture = debut.index + debut[0].length;
  let fin = ouverture;
  while (fin < source.length && !(source[fin] === '`' && source[fin - 1] !== '\\')) {
    fin++;
  }
  const lignesAvant = source.slice(0, ouverture).split('\n').length - 1;
  return '\n'.repeat(lignesAvant) + source.slice(ouverture, fin);
}

/** Barres et boutons d'un gabarit, avec la position de chaque balise — pour un outil de réécriture. */
export function analyserGabarit(html: string): Barre[] {
  return lireBarres('', html, []);
}

/** Écarts d'un gabarit au plan des boutons d'action. */
export function verifierGabarit(fichier: string, html: string): Ecart[] {
  const ecarts: Ecart[] = [];
  for (const barre of lireBarres(fichier, html, ecarts)) {
    for (const bouton of barre.boutons) {
      verifierBouton(fichier, barre, bouton, ecarts);
    }
    if (barre.type === 'outils') {
      verifierBarreOutils(fichier, barre, ecarts);
    } else {
      verifierBarreLot(fichier, barre, ecarts);
    }
  }
  return ecarts.sort((a, b) => a.ligne - b.ligne);
}
