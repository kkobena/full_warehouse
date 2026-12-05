import { Injectable, signal } from '@angular/core';

/** Une pastille à l'écran : la touche, et le milieu du bord gauche de l'élément qu'elle déclenche. */
export interface PastilleAlt {
  touche: string;
  x: number;
  y: number;
}

/**
 * Pastilles des raccourcis Alt + lettre (et Alt + chiffre) : tant que le caissier maintient Alt, chaque
 * élément qu'un raccourci déclenche montre sa lettre.
 *
 * Deux sources, croisées au moment d'afficher :
 * - les CIBLES : les éléments marqués `appPastilleAlt="P"` (directive), présents dans la page ;
 * - les DÉCLARATIONS : les touches réellement écoutées par l'écran (mixin de raccourcis, `sales-home`).
 *
 * Une pastille n'apparaît que si les deux existent : un élément marqué sans raccourci derrière (ou un
 * raccourci sans élément visible) ne montre rien — l'écran ne promet pas ce qu'il ne fait pas.
 */
@Injectable({ providedIn: 'root' })
export class PastillesAltService {
  /** Pastilles affichées ; vide quand Alt n'est pas maintenu. */
  readonly pastilles = signal<readonly PastilleAlt[]>([]);

  private readonly cibles = new Map<HTMLElement, string>();
  private readonly declarations = new Map<object, ReadonlySet<string>>();

  enregistrerCible(element: HTMLElement, touche: string): void {
    this.cibles.set(element, touche.toUpperCase());
  }

  retirerCible(element: HTMLElement): void {
    this.cibles.delete(element);
  }

  /** Les touches (« P », « 1 »…) qu'un écran écoute vraiment avec Alt. `proprietaire` sert à les retirer. */
  declarer(proprietaire: object, touches: readonly string[]): void {
    this.declarations.set(proprietaire, new Set(touches.map(t => t.toUpperCase())));
  }

  retirerDeclaration(proprietaire: object): void {
    this.declarations.delete(proprietaire);
  }

  /** Calcule les pastilles des éléments visibles dont la touche est écoutée. */
  afficher(): void {
    const ecoutees = new Set([...this.declarations.values()].flatMap(touches => [...touches]));
    const pastilles: PastilleAlt[] = [];
    for (const [element, touche] of this.cibles) {
      if (!ecoutees.has(touche) || !element.isConnected) {
        continue;
      }
      const rect = element.getBoundingClientRect();
      const horsEcran = rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth;
      if (rect.width === 0 || rect.height === 0 || horsEcran || getComputedStyle(element).visibility === 'hidden') {
        continue;
      }
      pastilles.push({ touche, x: rect.left, y: rect.top + rect.height / 2 });
    }
    this.pastilles.set(pastilles);
  }

  masquer(): void {
    if (this.pastilles().length) {
      this.pastilles.set([]);
    }
  }
}
