import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { NgbDropdown, NgbDropdownItem, NgbDropdownMenu, NgbDropdownToggle, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { FournisseurSuggestionSummary } from '../../data-access/suggestion-enrichie.model';

export type SuggestionFournisseurAction = 'editer' | 'valider' | 'commander' | 'dispo' | 'exportPdf' | 'exportCsv' | 'supprimer';

interface MenuEntry {
  label: string;
  icon: string;
  action: SuggestionFournisseurAction;
  separatorBefore?: boolean | ((fournisseur: FournisseurSuggestionSummary) => boolean);
  hidden?: (fournisseur: FournisseurSuggestionSummary) => boolean;
}

@Component({
  selector: 'app-suggestion-fournisseur-actions',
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
        @for (item of menuItems; track item.action) {
          @if (!item.hidden || !item.hidden(fournisseur())) {
            @if (item.separatorBefore === true || (item.separatorBefore && item.separatorBefore(fournisseur()))) {
              <div class="dropdown-divider"></div>
            }
            <button type="button" ngbDropdownItem (click)="menuAction.emit(item.action)">
              <i [class]="item.icon" aria-hidden="true"></i> {{ item.label }}
            </button>
          }
        }
      </div>
    </div>
  `,
  styles: `
    .app-actions-toggle::after {
      display: none;
    }
  `,
})
export class SuggestionFournisseurActionsComponent {
  readonly fournisseur = input.required<FournisseurSuggestionSummary>();

  readonly menuAction = output<SuggestionFournisseurAction>();

  protected readonly menuItems: MenuEntry[] = [
    { label: 'Éditer', icon: 'fa-solid fa-pencil', action: 'editer' },
    {
      label: 'Valider',
      icon: 'fa-solid fa-check',
      action: 'valider',
      separatorBefore: true,
      hidden: f => f.statut === 'VALIDEE',
    },
    {
      label: 'Commander',
      icon: 'fa-solid fa-cart-shopping',
      action: 'commander',
      separatorBefore: f => f.statut === 'VALIDEE',
    },
    {
      label: 'Vérifier la disponibilité',
      icon: 'fa-solid fa-magnifying-glass',
      action: 'dispo' as const,
      separatorBefore: true,
    },
    { label: 'Export PDF', icon: 'fa-solid fa-file-pdf', action: 'exportPdf', separatorBefore: true },
    { label: 'Export CSV', icon: 'fa-solid fa-file-excel', action: 'exportCsv' },
    { label: 'Supprimer', icon: 'fa-solid fa-trash', action: 'supprimer', separatorBefore: true },
  ];
}
