import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {NgbActiveModal} from '@ng-bootstrap/ng-bootstrap';
import {ButtonComponent} from '../../../../shared/ui';
import {ICustomer} from '../../../../shared/model';
import {
  CustomerSearchTableComponent
} from '../customer-search-table/customer-search-table.component';

/**
 * Modal de sélection de client pour les ventes différées
 * Composant autonome qui retourne le client sélectionné via modalRef.result
 * Utilise le composant partagé CustomerSearchTableComponent
 */
@Component({
  selector: 'app-customer-selection-modal',
  imports: [ButtonComponent, CustomerSearchTableComponent],
  template: `
    <div class="modal-header">
      <h4 class="modal-title">
        <i class="pi pi-user" aria-hidden="true"></i>
        {{ modalTitle }}
      </h4>
      <button type="button" class="btn-close" aria-label="Fermer" (click)="cancel()"></button>
    </div>

    <div class="modal-body">
      <app-customer-search-table [(customers)]="customers"
                                 (customerSelected)="selectCustomer($event)" />
    </div>

    <div class="modal-footer">
      <app-button (clicked)="cancel()" [raised]="true" icon="pi pi-times" label="Annuler"
                  severity="secondary" type="button" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,

  styles: [
    `
      @use 'app/shared/scss/modal-theme' as *;

      :host {
        @include modal-theme;
      }

      .modal-body {
        max-height: 70vh;
        overflow-y: auto;
      }
    `,
  ],
})
export class CustomerSelectionModalComponent {
  modalTitle = 'Sélection client';
  customers: ICustomer[] = [];

  private activeModal = inject(NgbActiveModal);

  selectCustomer(customer: ICustomer): void {
    this.activeModal.close(customer);
  }

  cancel(): void {
    this.activeModal.dismiss();
  }
}
