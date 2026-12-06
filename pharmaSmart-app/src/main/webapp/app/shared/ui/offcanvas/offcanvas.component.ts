import { ChangeDetectionStrategy, Component, effect, input, model, signal, untracked } from '@angular/core';

/**
 * Panneau latéral — remplace `p-drawer` pour un contenu statique (guide, aide),
 * sans passer par le service `NgbOffcanvas`.
 *
 * `NgbOffcanvas` impose d'ouvrir un **composant** (`offcanvasService.open(SomeComponent)`),
 * ce qui aurait forcé à extraire chaque contenu de guide dans un fichier séparé pour un
 * simple panneau d'aide statique — sans bénéfice réel ici. Ce composant reprend
 * directement le balisage `.offcanvas` de Bootstrap, piloté par classes comme `p-drawer`
 * l'était par son `[(visible)]`.
 *
 * @example
 * <app-offcanvas [(visible)]="helpDrawerVisible" width="600px">
 *   <div appOffcanvasHeader class="d-flex align-items-center gap-2">
 *     <i class="fa-solid fa-circle-question text-primary"></i>
 *     <span class="fw-bold fs-5">Guide d'utilisation</span>
 *   </div>
 *   <div class="p-3">…</div>
 * </app-offcanvas>
 */
@Component({
  selector: 'app-offcanvas',
  template: `
    @if (visible()) {
      <div class="offcanvas-backdrop fade show" (click)="visible.set(false)"></div>
    }

    <div
      class="offcanvas"
      [class.show]="visible()"
      [class.offcanvas-end]="position() === 'right'"
      [class.offcanvas-start]="position() === 'left'"
      [style.width]="width()"
      [style.left]="position() === 'left' ? decalageGauche() : null"
      tabindex="-1"
    >
      <div class="offcanvas-header">
        <ng-content select="[appOffcanvasHeader]" />
        <button type="button" class="btn-close" aria-label="Fermer" (click)="visible.set(false)"></button>
      </div>

      <div class="offcanvas-body">
        <ng-content />
      </div>
    </div>
  `,
  styleUrl: './offcanvas.component.scss',
  // Échap referme le panneau (WCAG 2.1.2 : un panneau ouvert doit se quitter au clavier), sauf si une modale est ouverte par-dessus.
  host: { '(document:keydown.escape)': 'fermerAuClavier()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OffcanvasComponent {
  readonly visible = model.required<boolean>();

  readonly position = input<'left' | 'right'>('right');

  /** Largeur du panneau, ex. `600px`. Bootstrap impose `400px` par défaut sur `.offcanvas-end`. */
  readonly width = input<string>('');

  /**
   * En mode barre latérale, la barre (fixe, au-dessus des panneaux) couvrirait le bord gauche d'un
   * panneau ouvert à gauche : il s'ouvre à droite d'elle. Relever le panneau au-dessus de la barre
   * le ferait aussi passer au-dessus du fond des modales qu'il ouvre.
   */
  protected readonly decalageGauche = signal<string | null>(null);

  constructor() {
    effect(() => {
      if (this.visible() && this.position() === 'left') {
        untracked(() => this.decalageGauche.set(this.mesurerBarreLaterale()));
      }
    });
  }

  /** Le bord droit de la barre latérale, quand elle est affichée ; nul en mode barre de navigation. */
  private mesurerBarreLaterale(): string | null {
    const barre = document.querySelector('aside.sidebar');
    const droite = barre?.getBoundingClientRect().right ?? 0;
    return droite > 0 ? `${Math.round(droite)}px` : null;
  }

  protected fermerAuClavier(): void {
    if (this.visible() && !document.querySelector('ngb-modal-window')) {
      this.visible.set(false);
    }
  }
}
