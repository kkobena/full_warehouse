/**
 * Les nombres des tableaux : en graisse 600, et en rouge quand ils sont négatifs.
 *
 * Le signe d'une valeur ne se lit pas en CSS, et les tableaux de l'application marquent leurs cellules
 * numériques de cinq façons (`text-end`, `text-right`, `amount-column`, `numericColumn` d'AG Grid… ou rien du
 * tout). Plutôt que de reprendre plus de deux mille gabarits, un seul observateur lit le texte des cellules : une
 * cellule dont TOUT le contenu est un nombre reçoit `cellule-nombre`, et `cellule-negative` s'il est négatif. Les
 * règles vivent dans `content/scss/global.scss`.
 *
 * Une cellule mêlant texte et nombre (« 3 boîtes », « Lot 12 ») n'est pas touchée, ni un code ou un identifiant
 * (un CIP de treize chiffres n'a pas les séparateurs de milliers d'un montant formaté).
 */

/** Cellules observées : tableaux HTML (Bootstrap, `app-data-table`) et cellules d'AG Grid. */
const CELLULES = 'td, .ag-cell';

/**
 * Un nombre tel que l'application l'affiche : signe éventuel (« - » ou « − »), chiffres groupés par trois avec
 * l'espace (fine) insécable du format français, décimales à la virgule ou au point, unité éventuelle.
 */
const NOMBRE = /^([+\-−])?\s?\d{1,3}(?:[\s  ]\d{3})*(?:[.,]\d+)?(?:\s?(?:%|F|FCFA|€))?$/;

export type NatureCellule = 'negatif' | 'nombre' | null;

/** Ce que le texte d'une cellule dit d'elle : un nombre négatif, un nombre, ou autre chose. */
export function natureDuTexte(texte: string | null | undefined): NatureCellule {
  const valeur = (texte ?? '').replace(/\s+/g, ' ').trim();
  const nombre = NOMBRE.exec(valeur);
  if (!nombre) {
    return null;
  }
  const signe = nombre[1];
  // « -0 » n'est pas un manque : pas de rouge pour un zéro
  const nul = /^[^1-9]*$/.test(valeur);
  return (signe === '-' || signe === '−') && !nul ? 'negatif' : 'nombre';
}

/** Pose (ou retire) les classes d'une cellule d'après son texte du moment. */
export function marquerCellule(cellule: Element): void {
  const nature = natureDuTexte(cellule.textContent);
  cellule.classList.toggle('cellule-nombre', nature !== null);
  cellule.classList.toggle('cellule-negative', nature === 'negatif');
}

/**
 * Marque les cellules présentes sous `racine`, puis suit leurs changements (lignes ajoutées, valeurs
 * recalculées). Les mutations sont regroupées par image affichée : un tableau qui se remplit d'un coup n'est
 * relu qu'une fois. Rend la fonction qui arrête l'observation.
 */
export function suivreLesNombresDesTableaux(racine: ParentNode & Node = document.body): () => void {
  const aRelire = new Set<Element>();
  let planifie = false;

  const relire = (): void => {
    planifie = false;
    aRelire.forEach(cellule => marquerCellule(cellule));
    aRelire.clear();
  };

  /** La cellule qui contient le nœud modifié ; avec `descendants`, aussi celles d'un bloc ajouté (une ligne). */
  const noter = (noeud: Node | null, descendants: boolean): void => {
    const element = noeud instanceof Element ? noeud : noeud?.parentElement;
    if (!element) {
      return;
    }
    const cellule = element.closest(CELLULES);
    if (cellule) {
      aRelire.add(cellule);
    }
    if (descendants && noeud instanceof Element) {
      noeud.querySelectorAll(CELLULES).forEach(c => aRelire.add(c));
    }
  };

  const observateur = new MutationObserver(mutations => {
    for (const mutation of mutations) {
      noter(mutation.target, false);
      mutation.addedNodes.forEach(noeud => noter(noeud, true));
    }
    if (aRelire.size && !planifie) {
      planifie = true;
      requestAnimationFrame(relire);
    }
  });

  racine.querySelectorAll(CELLULES).forEach(cellule => marquerCellule(cellule));
  observateur.observe(racine, { childList: true, subtree: true, characterData: true });
  return () => observateur.disconnect();
}
