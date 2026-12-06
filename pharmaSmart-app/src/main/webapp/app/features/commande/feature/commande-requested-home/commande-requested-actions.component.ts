import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NgbDropdown, NgbDropdownItem, NgbDropdownMenu, NgbDropdownToggle, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ICommande } from 'app/shared/model/commande.model';

export type CommandeRequestedAction =
  | 'editer'
  | 'receptionner'
  | 'envoyerPharmaml'
  | 'comparerGrossistes'
  | 'exportCsv'
  | 'exportPdf'
  | 'marquerEnvoyee'
  | 'annulerEnvoi'
  | 'supprimer';

interface MenuEntry {
  label: string;
  icon: string;
  action: CommandeRequestedAction;
  separatorBefore?: boolean;
  /** Entrée retirée du menu pour cette commande — ex. un envoi déjà transmis. */
  hidden?: (commande: ICommande) => boolean;
}

@Component({
  selector: 'app-commande-requested-actions',
  imports: [NgbDropdown, NgbDropdownToggle, NgbDropdownMenu, NgbDropdownItem, NgbTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div ngbDropdown container="body" placement="bottom-end">
      <button
        type="button"
        class="btn btn-sm btn-link text-secondary app-actions-toggle"
        ngbDropdownToggle
        (click)="$event.stopPropagation()"
        ngbTooltip="Actions"
        placement="left"
        aria-label="Actions"
      >
        <i class="fa-solid fa-ellipsis-vertical" aria-hidden="true"></i>
      </button>
      <div ngbDropdownMenu>
        @for (item of visibleItems(); track item.action) {
          @if (item.separatorBefore) {
            <div class="dropdown-divider"></div>
          }
          <button type="button" ngbDropdownItem (click)="menuAction.emit(item.action)">
            <i [class]="item.icon" aria-hidden="true"></i> {{ item.label }}
          </button>
        }
      </div>
    </div>
  `,
  styles: `
    // L'icône ellipsis suffit à signaler un menu — pas besoin du chevron que
    // \`ngbDropdownToggle\` ajoute via \`.dropdown-toggle::after\`.
    .app-actions-toggle::after {
      display: none;
    }
  `,
})
export class CommandeRequestedActionsComponent {
  readonly commande = input.required<ICommande>();

  readonly menuAction = output<CommandeRequestedAction>();

  private readonly menuItems: MenuEntry[] = [
    // « Éditer » ouvre la commande, en lecture seule si elle est partie : on consulte un bon
    // transmis aussi souvent qu'on le modifie.
    { label: 'Éditer', icon: 'fa-solid fa-pencil', action: 'editer' },
    { label: 'Réceptionner', icon: 'fa-solid fa-inbox', action: 'receptionner' },

    {
      label: 'Envoyer via PharmaML',
      icon: 'fa-solid fa-paper-plane',
      action: 'envoyerPharmaml',
      separatorBefore: true,
      hidden: c => !!c.hasBeenSubmittedToPharmaML,
    },

    {
      label: 'Comparer multi-grossistes',
      icon: 'fa-solid fa-chart-bar',
      action: 'comparerGrossistes',
      hidden: c => !!c.hasBeenSubmittedToPharmaML,
    },
    { label: 'Export CSV', icon: 'fa-solid fa-file-excel', action: 'exportCsv', separatorBefore: true },
    { label: 'Imprimer PDF', icon: 'fa-solid fa-print', action: 'exportPdf' },

    // Hors EDI, c'est le seul geste qui date l'envoi. Sans lui, la commande reste un brouillon
    // aux yeux du réassort, du délai fournisseur et de l'alerte de retard.
    {
      label: 'Marquer comme envoyée',
      icon: 'fa-solid fa-circle-check',
      action: 'marquerEnvoyee',
      separatorBefore: true,
      hidden: c => !!c.envoyee,
    },
    {
      label: "Annuler l'envoi",
      icon: 'fa-solid fa-arrow-rotate-left',
      action: 'annulerEnvoi',
      separatorBefore: true,
      hidden: c => !c.envoyee,
    },
    // Supprimer une commande que le grossiste a reçue laisserait arriver une livraison sans
    // bon en face. Il faut d'abord annuler l'envoi.
    {
      label: 'Supprimer',
      icon: 'fa-solid fa-trash',
      action: 'supprimer',
      separatorBefore: true,
      hidden: c => !!c.envoyee || !!c.hasBeenSubmittedToPharmaML,
    },
  ];

  protected readonly visibleItems = computed(() => this.menuItems.filter(item => !item.hidden?.(this.commande())));
}
