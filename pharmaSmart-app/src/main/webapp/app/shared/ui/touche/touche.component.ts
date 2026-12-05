import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Touche de raccourci clavier affichée près de ce qu'elle déclenche (« F2 » dans le titre de la recherche
 * produit). Même rendu que la touche d'`app-button` (entrée `raccourci`), pour les endroits qui ne sont
 * pas des boutons : titres de section, champs.
 *
 * N'écoute pas la touche : l'écran qui l'affiche doit déjà la gérer.
 *
 * @example
 * <h3>Modes de règlement <app-touche touche="F7" /></h3>
 * <app-touche touche="F3" [surBordure]="true" />   <!-- posée sur la bordure haute d'un champ -->
 */
@Component({
  selector: 'app-touche',
  host: {
    '[class.touche-sur-bordure]': 'surBordure()',
  },
  template: `<kbd class="touche">{{ touche() }}</kbd>`,
  styles: `
    :host {
      display: inline-flex;
      vertical-align: 0.1em;
    }

    .touche {
      padding: 0 0.3em;
      font-family: inherit;
      font-size: 0.7rem;
      font-weight: 600;
      line-height: 1.4;
      color: inherit;
      background-color: rgba(var(--bs-emphasis-color-rgb), 0.08);
      border: 1px solid currentColor;
      border-radius: var(--bs-border-radius-sm);
      box-shadow: none;
      opacity: 0.75;
    }

    /* Sur la bordure haute du champ (le parent doit être positionné), comme une étiquette flottante. */
    :host(.touche-sur-bordure) {
      position: absolute;
      top: 0;
      left: 0.5rem;
      z-index: 2;
      transform: translateY(-50%);
      pointer-events: none;

      .touche {
        font-size: 0.6rem;
        line-height: 1.25;
        background-color: var(--bs-body-bg);
        opacity: 1;
        color: var(--bs-secondary-color);
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToucheComponent {
  readonly touche = input.required<string>();
  readonly surBordure = input(false);
}
