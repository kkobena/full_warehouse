import { DestroyRef, Directive, ElementRef, inject, Injectable, input, output, signal } from '@angular/core';

/**
 * La navigation au clavier d'un `app-data-table` : du champ de recherche du `#caption` vers les
 * lignes, puis de ligne en ligne.
 *
 * Une instance par tableau — fournie par `app-data-table` —, que se partagent les deux directives
 * ci-dessous : le champ s'y inscrit, les lignes s'y retrouvent par le DOM du tableau.
 *
 * | Touche            | Depuis le champ          | Depuis une ligne                                   |
 * |-------------------|--------------------------|----------------------------------------------------|
 * | Tab, ↓            | première ligne           | Tab : ligne suivante ; ↓ : idem                    |
 * | ↑                 | —                        | ligne précédente ; sur la première, retour au champ |
 * | Début / Fin       | —                        | première / dernière ligne                          |
 * | Entrée, Espace    | —                        | active la ligne (`(activer)`)                      |
 *
 * Dès qu'un champ `appChampRechercheTableau` est posé, le tableau rappelle ces touches sous son
 * `#caption` (bandeau écartable, une fois pour tous les tableaux) ; `[aideClavier]="false"` le tait.
 */
@Injectable()
export class NavigationClavierTableau {
  private readonly tableau = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** Vrai dès qu'un champ de recherche est inscrit : le tableau affiche alors l'aide au clavier. */
  readonly avecChampDeRecherche = signal(false);

  private champ: HTMLElement | null = null;

  inscrireChamp(champ: HTMLElement | null): void {
    this.champ = champ;
    this.avecChampDeRecherche.set(!!champ);
  }

  /** Les lignes navigables du tableau, dans l'ordre affiché — pas celles d'un tableau imbriqué. */
  lignes(): HTMLElement[] {
    return Array.from(this.tableau.querySelectorAll<HTMLElement>('.app-table__row--navigable')).filter(
      ligne => ligne.closest('app-data-table') === this.tableau,
    );
  }

  /** Quitte le champ vers la première ligne. Rend `true` si le focus a bougé. */
  entrerDansLesLignes(): boolean {
    const premiere = this.lignes()[0];
    premiere?.focus();
    return !!premiere;
  }

  revenirAuChamp(): void {
    this.champ?.focus();
  }

  /** Déplace le focus depuis `ligne` selon la touche. Rend `true` si la touche a été traitée. */
  deplacerDepuis(ligne: HTMLElement, touche: string): boolean {
    const lignes = this.lignes();
    const index = lignes.indexOf(ligne);
    switch (touche) {
      case 'ArrowDown':
        lignes[Math.min(index + 1, lignes.length - 1)]?.focus();
        return true;
      case 'ArrowUp':
        if (index <= 0) {
          this.revenirAuChamp();
        } else {
          lignes[index - 1].focus();
        }
        return true;
      case 'Home':
        lignes[0]?.focus();
        return true;
      case 'End':
        lignes[lignes.length - 1]?.focus();
        return true;
      default:
        return false;
    }
  }
}

/**
 * Le champ de recherche d'un tableau, posé dans son `#caption` : Tab ou ↓ descendent sur la
 * première ligne quand il y en a une ; sinon Tab garde son comportement.
 *
 * @example
 * <ng-template #caption><input appChampRechercheTableau … /></ng-template>
 */
@Directive({
  selector: '[appChampRechercheTableau]',
  host: { '(keydown)': 'gererTouche($event)' },
})
export class ChampRechercheTableauDirective {
  private readonly navigation = inject(NavigationClavierTableau);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    this.navigation.inscrireChamp(this.element);
    inject(DestroyRef).onDestroy(() => this.navigation.inscrireChamp(null));
  }

  protected gererTouche(event: KeyboardEvent): void {
    const versLesLignes = (event.key === 'Tab' && !event.shiftKey) || event.key === 'ArrowDown';
    if (versLesLignes && this.navigation.entrerDansLesLignes()) {
      event.preventDefault();
    }
  }
}

/**
 * Rend une ligne focusable et navigable au clavier ; Entrée ou Espace émettent `(activer)` avec
 * la donnée de la ligne. Les boutons qui doublent l'action de la ligne gagnent à sortir de la
 * tabulation (`[tabIndex]="-1"` sur `app-button`), sans quoi Tab s'y arrête à chaque ligne.
 *
 * @example
 * <ng-template #body let-client>
 *   <tr [appLigneNavigable]="client" (activer)="choisir($event)" (click)="choisir(client)">…</tr>
 * </ng-template>
 */
@Directive({
  selector: '[appLigneNavigable]',
  host: {
    tabindex: '0',
    class: 'app-table__row--navigable',
    '(keydown)': 'gererTouche($event)',
  },
})
export class LigneNavigableDirective<T = unknown> {
  readonly ligne = input.required<T>({ alias: 'appLigneNavigable' });
  readonly activer = output<T>();

  private readonly navigation = inject(NavigationClavierTableau);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected gererTouche(event: KeyboardEvent): void {
    // Une touche frappée dans un champ de la ligne (cellule éditable) lui appartient.
    if (event.target !== this.element) {
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      // Un conteneur qui écoute aussi Entrée (corps de modale…) ne doit pas agir une seconde fois.
      event.stopPropagation();
      this.activer.emit(this.ligne());
      return;
    }
    if (this.navigation.deplacerDepuis(this.element, event.key)) {
      event.preventDefault();
    }
  }
}
