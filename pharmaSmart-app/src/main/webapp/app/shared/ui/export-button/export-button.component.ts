import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  NgbDropdown,
  NgbDropdownButtonItem,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
  NgbTooltip,
} from '@ng-bootstrap/ng-bootstrap';

import { AppButtonSize } from '../button/button.component';

/**
 * Un format proposé par le bouton « Exporter » : « PDF », « Excel », « CSV », « Imprimer »…
 * Compatible avec `AppSplitButtonItem` : un menu d'export existant se passe tel quel.
 */
export interface AppExportFormat {
  label: string;
  /** Icône de l'entrée de menu, pour un format hors de la liste connue (PDF, Excel, CSV, Imprimer). */
  icon?: string;
  disabled?: boolean;
  /** Facultatif : sans commande, seule la sortie `exporter` est émise. */
  command?: () => void;
}

const ICONES_PAR_FORMAT: Readonly<Record<string, string>> = {
  pdf: 'fa-solid fa-file-pdf',
  excel: 'fa-solid fa-file-excel',
  csv: 'fa-solid fa-file',
  imprimer: 'fa-solid fa-print',
};

/**
 * Le bouton « Exporter », identique sur tous les écrans : gris en contour, icône de
 * téléchargement, libellé « Exporter ». Son apparence n'est pas paramétrable — c'est le
 * but (docs/PLAN-ORGANISATION-BOUTONS-ACTION.md, décision 4).
 *
 * - **Un seul format** : le bouton exporte directement ; le format est dans l'infobulle et
 *   dans le nom accessible (« Exporter (PDF) »).
 * - **Plusieurs formats** : le bouton ouvre le menu des formats (« Exporter ▾ »).
 * - **Aucun format** : le bouton ouvre la fenêtre de choix de l'écran (`(exporter)="ouvrir()"`).
 *
 * Un format se donne par son seul libellé (la sortie `exporter` dit lequel est choisi) ou
 * avec sa commande.
 *
 * @example
 * <app-export-button (exporter)="exportPdf()" [formats]="['PDF']" />
 * <app-export-button (exporter)="exporter($event)" [formats]="['PDF', 'Excel']" [loading]="enCours()" />
 * <app-export-button [formats]="menuExport()" />
 */
@Component({
  selector: 'app-export-button',
  imports: [NgTemplateOutlet, NgbDropdown, NgbDropdownToggle, NgbDropdownMenu, NgbDropdownItem, NgbDropdownButtonItem, NgbTooltip],
  host: {
    '[class.d-inline-block]': 'true',
  },
  template: `
    @if (liste().length === 0) {
      <button
        type="button"
        [class]="classes()"
        [disabled]="disabled() || loading()"
        [attr.aria-label]="ariaLabel() || null"
        [attr.aria-busy]="loading() ? 'true' : null"
        (click)="exporter.emit('')"
      >
        <ng-container *ngTemplateOutlet="contenu" />
      </button>
    } @else if (formatUnique(); as format) {
      <button
        type="button"
        [class]="classes()"
        [disabled]="disabled() || loading() || (format.disabled ?? false)"
        [attr.aria-label]="ariaLabel() || 'Exporter (' + format.label + ')'"
        [attr.aria-busy]="loading() ? 'true' : null"
        [ngbTooltip]="format.label"
        container="body"
        (click)="choisir(format)"
      >
        <ng-container *ngTemplateOutlet="contenu" />
      </button>
    } @else {
      <!-- Menu rendu dans <body> : dans une carte ou une barre à overflow masqué, il serait rogné. -->
      <div ngbDropdown [container]="menuContainer()" [placement]="placement()">
        <button
          type="button"
          [class]="classes() + ' dropdown-toggle'"
          [disabled]="disabled() || loading()"
          [attr.aria-label]="ariaLabel() || null"
          [attr.aria-busy]="loading() ? 'true' : null"
          ngbDropdownToggle
        >
          <ng-container *ngTemplateOutlet="contenu" />
        </button>
        <div ngbDropdownMenu>
          @for (format of liste(); track format.label) {
            <button type="button" ngbDropdownItem [disabled]="format.disabled ?? false" (click)="choisir(format)">
              <i [class]="iconeDe(format)" aria-hidden="true"></i>
              {{ format.label }}
            </button>
          }
        </div>
      </div>
    }

    <ng-template #contenu>
      @if (loading()) {
        <span class="spinner-border spinner-border-sm" aria-hidden="true"></span>
      } @else {
        <i class="app-btn-icon fa-solid fa-download" aria-hidden="true"></i>
      }
      <span class="app-btn-label">Exporter</span>
    </ng-template>
  `,
  styles: `
    :host([hidden]) {
      display: none !important;
    }

    // Mêmes réglages que ButtonComponent : le bouton doit être indiscernable d'un app-button contour.
    .btn {
      --bs-btn-line-height: inherit;
    }

    .app-btn-normal {
      font-size: inherit;

      --bs-btn-padding-x: 0.625rem;
    }

    [ngbDropdownItem] {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExportButtonComponent {
  /** Sans format : le bouton ouvre une fenêtre où l'on choisit quoi exporter (sortie `exporter`, libellé vide). */
  readonly formats = input<readonly (string | AppExportFormat)[]>([]);
  /** Suit la taille des boutons voisins. */
  readonly size = input<AppButtonSize>('normal');
  readonly loading = input<boolean>(false);
  readonly disabled = input<boolean>(false);
  /** Nom accessible, quand « Exporter (PDF) » ne dit pas assez ce qui est exporté. */
  readonly ariaLabel = input<string>('');
  readonly placement = input<string>('bottom-end');
  readonly menuContainer = input<'body' | null>('body');
  /** Le format choisi, par son libellé — après sa commande s'il en a une. */
  readonly exporter = output<string>();

  protected readonly liste = computed<AppExportFormat[]>(() => this.formats().map(f => (typeof f === 'string' ? { label: f } : f)));
  protected readonly formatUnique = computed(() => (this.liste().length === 1 ? this.liste()[0] : null));

  protected readonly classes = computed(() => {
    const taille = this.size() === 'small' ? 'btn-sm' : this.size() === 'large' ? 'btn-lg' : 'app-btn-normal';
    return `btn btn-outline-secondary ${taille} d-inline-flex align-items-center justify-content-center gap-2`;
  });

  protected choisir(format: AppExportFormat): void {
    format.command?.();
    this.exporter.emit(format.label);
  }

  protected iconeDe(format: AppExportFormat): string {
    // Le format connu impose son icône : un même format ne s'affiche pas de deux façons d'un écran à l'autre.
    return ICONES_PAR_FORMAT[format.label.trim().toLowerCase()] ?? format.icon ?? 'fa-solid fa-download';
  }
}
