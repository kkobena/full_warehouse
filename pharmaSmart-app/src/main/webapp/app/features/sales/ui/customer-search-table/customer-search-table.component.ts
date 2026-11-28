import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, model, output, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import {
  ButtonComponent,
  ChampRechercheTableauDirective,
  DataTableComponent,
  IconFieldComponent,
  LigneNavigableDirective,
} from '../../../../shared/ui';
import { ICustomer } from '../../../../shared/model';
import { CustomerSearchService } from '../../data-access/services/customer-search.service';
import { UninsuredCustomerFormComponent } from '../../../../entities/customer/uninsured-customer-form/uninsured-customer-form.component';
import { showCommonModal } from '../../../../entities/sales/selling-home/sale-helper';

/**
 * Composant de recherche et sélection de client réutilisable.
 * Utilisé dans :
 * - CustomerOverlayPanelComponent (popover)
 * - CustomerSelectionModalComponent (modal)
 */
@Component({
  selector: 'app-customer-search-table',
  imports: [
    CommonModule,
    FormsModule,
    ButtonComponent,
    ChampRechercheTableauDirective,
    DataTableComponent,
    IconFieldComponent,
    LigneNavigableDirective,
    NgbTooltip,
  ],
  templateUrl: './customer-search-table.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      @import 'app/shared/scss/table-common';

      :host {
        display: block;
      }
    `,
  ],
})
export class CustomerSearchTableComponent {
  readonly customerSelected = output<ICustomer>();

  searchTerm = '';
  customers = model<ICustomer[]>([]);
  loading = signal(false);

  protected searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  private readonly customerSearchService = inject(CustomerSearchService);
  private readonly modalService = inject(NgbModal);

  constructor() {
    afterNextRender(() => this.placerLeCurseur());
  }

  /**
   * Met le curseur dans la recherche. Le conteneur le rappelle quand il a fini de s'afficher
   * (popover, modale animée) : au premier rendu, il n'est pas toujours encore focusable.
   */
  placerLeCurseur(): void {
    this.searchInput()?.nativeElement.focus({ preventScroll: true });
  }

  onSearchChange(term: string): void {
    if (term && term.length >= 2) {
      this.loading.set(true);
      this.customerSearchService.search(term, 20).subscribe({
        next: customers => {
          this.customers.set(customers);
          this.loading.set(false);
        },
        error: () => {
          this.loading.set(false);
        },
      });
    } else {
      this.customers.set([]);
    }
  }

  selectCustomer(customer: ICustomer): void {
    this.customerSelected.emit(customer);
  }

  addNewCustomer(): void {
    showCommonModal(
      this.modalService,
      UninsuredCustomerFormComponent,
      { title: "FORMULAIRE D'AJOUT DE NOUVEAU CLIENT", entity: null },
      (newCustomer: ICustomer) => {
        if (newCustomer) {
          this.customerSelected.emit(newCustomer);
        }
      },
    );
  }
}
