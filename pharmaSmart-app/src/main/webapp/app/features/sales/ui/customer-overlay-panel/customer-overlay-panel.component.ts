import { PastilleAltDirective } from '../pastilles-alt/pastille-alt.directive';
import { Component, computed, inject, input, output, viewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgbPopover, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent, ToucheComponent } from '../../../../shared/ui';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RechercheClientComptoirService } from '../../data-access/services/recherche-client-comptoir.service';
import { CustomerSearchTableComponent } from '../customer-search-table/customer-search-table.component';
import { ICustomer } from '../../../../shared/model';
import { SalesStore } from '../../data-access/store/sales.store';
import { SaleCustomerFacade } from '../../data-access/facades/sale-customer.facade';
import { CommonModule } from '@angular/common';
import { OrdonnanceBoutonComponent } from '../ordonnance-bouton/ordonnance-bouton.component';
import { FicheClientPanelService } from '../../data-access/services/fiche-client-panel.service';

/**
 * Customer Overlay Panel Component
 *
 * Composant de présentation pour afficher et sélectionner un client.
 * Utilise un popover pour afficher la liste des clients.
 *
 * - Sans client: bouton "+" ouvre le popover pour sélectionner
 * - Avec client: affiche les infos, bouton "edit" ouvre le popover pour remplacer,
 *   bouton "x" supprime le client
 */
@Component({
  selector: 'app-customer-overlay-panel',
  imports: [
    PastilleAltDirective,
    OrdonnanceBoutonComponent,
    CommonModule,
    ButtonComponent,
    FormsModule,
    NgbPopover,
    NgbTooltip,
    CustomerSearchTableComponent,
    ToucheComponent,
  ],
  templateUrl: './customer-overlay-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./customer-overlay-panel.component.scss'],
})
export class CustomerOverlayPanelComponent {
  private readonly store = inject(SalesStore);
  private readonly customerFacade = inject(SaleCustomerFacade);
  private readonly ficheClient = inject(FicheClientPanelService);

  constructor() {
    // F4 au comptant (géré par le formulaire de vente) : ouvrir la recherche client ici.
    inject(RechercheClientComptoirService)
      .demandes$.pipe(takeUntilDestroyed())
      .subscribe(() => this.ouvrirRecherche());
  }

  // Inputs
  /** Client passé en input (mode autonome) - prioritaire sur le store */
  readonly customerInput = input<ICustomer | null>(null, { alias: 'customer' });

  /** Utiliser le store (true) ou les inputs (false) */
  readonly useStore = input<boolean>(true);

  // Outputs
  readonly customerSelected = output<ICustomer>();
  readonly customerRemoved = output();

  // ViewChild
  readonly editPopover = viewChild<NgbPopover>('editPopover');
  readonly addPopover = viewChild<NgbPopover>('addPopover');
  private readonly rechercheClient = viewChild(CustomerSearchTableComponent);

  // Computed - utilise soit l'input soit le store selon le mode
  protected readonly customer = computed(() => {
    if (!this.useStore()) {
      return this.customerInput();
    }
    return this.store.selectedCustomer();
  });

  protected getLabel(): string {
    return 'Choisir un client (F4)';
  }

  /** Ouvre la recherche client : choisir un client, ou le changer s'il y en a déjà un. */
  ouvrirRecherche(): void {
    (this.customer() ? this.editPopover() : this.addPopover())?.open();
  }

  protected placerLeCurseur(): void {
    this.rechercheClient()?.placerLeCurseur();
  }

  protected onClose(): void {
    this.editPopover()?.close();
    this.addPopover()?.close();
  }

  protected onCustomerSelected(customer: ICustomer): void {
    if (this.useStore()) {
      this.customerFacade.setCustomer(customer);
    }
    this.customerSelected.emit(customer);
    this.onClose();
  }

  protected remove(): void {
    if (this.useStore()) {
      this.customerFacade.removeCustomer();
    }
    this.customerRemoved.emit();
  }

  protected voirFiche(): void {
    this.ficheClient.ouvrir(this.customer()?.id);
  }
}
