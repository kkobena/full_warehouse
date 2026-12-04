import { inject, Injectable } from '@angular/core';
import { catchError, EMPTY, finalize } from 'rxjs';
import { SalesStore } from '../store/sales.store';
import { SalesApiService } from '../services/sales-api.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { UpdateSaleInfo } from '../../../../shared/model/sales.model';
import { IClientTiersPayant, ICustomer } from '../../../../shared/model';

/**
 * Customer Facade — Client, tiers payants
 *
 * Client, ayant droit et tiers payants : le serveur renvoie la vente recalculée, posée telle quelle
 * (lot 5), sans relecture.
 */
/** Fourni par l'écran (voir `sales-providers.ts`), pas à la racine : un état par écran — lot 8. */
@Injectable()
export class SaleCustomerFacade {
  private readonly store = inject(SalesStore);
  private readonly apiService = inject(SalesApiService);
  private readonly notificationService = inject(NotificationService);

  // ── Public methods ─────────────────────────────────────────

  setCustomer(customer: ICustomer): void {
    const currentSale = this.store.currentSale();

    if (!currentSale?.saleId) {
      this.store.setSelectedCustomer(customer);
      return;
    }

    this.store.setLoading(true);
    this.store.setSelectedCustomer(customer);

    const updateSaleInfo: UpdateSaleInfo = { id: currentSale.saleId, value: customer.id! };
    const updateObservable$ =
      currentSale.type === 'VNO'
        ? this.apiService.addCustommerToCashSale(updateSaleInfo)
        : this.apiService.changeAssuranceCustomer(updateSaleInfo);

    updateObservable$
      .pipe(
        catchError(error => {
          console.error('Error setting customer:', error);
          return EMPTY;
        }),
        finalize(() => this.store.setLoading(false)),
      )
      .subscribe(sale => {
        if (sale) {
          this.store.setCurrentSale({
            ...sale,
            differe: currentSale.differe,
            avoir: currentSale.avoir,
          });
          this.store.emitEvent('CUSTOMER_SET');
        }
      });
  }

  /**
   * Retire le client d'une vente COMPTANT (route dédiée, vente recalculée en réponse).
   *
   * Sur une vente assurance ou carnet, l'assuré porte les tiers payants : le retirer n'a pas de sens,
   * et aucun écran n'y mène (le panneau client n'est affiché qu'au comptant). La branche qui le
   * faisait réenregistrait la vente entière puis la relisait ; elle est retirée — l'appel n'a pas
   * d'effet. On change d'assuré par `setCustomer`.
   */
  removeCustomer(): void {
    const currentSale = this.store.currentSale();
    if (!currentSale?.saleId || this.store.saleType() !== 'COMPTANT') {
      return;
    }

    this.store.setLoading(true);
    this.store.setSelectedCustomer(null);

    this.apiService
      .removeCustomerFromCashSale(currentSale.saleId)
      .pipe(
        catchError(error => {
          console.error('Error removing customer:', error);
          return EMPTY;
        }),
        finalize(() => this.store.setLoading(false)),
      )
      .subscribe(sale => {
        if (sale) {
          this.store.setCurrentSale(sale);
          this.store.emitEvent('CUSTOMER_REMOVED');
        }
      });
  }

  updateSaleTiersPayants(tiersPayants: IClientTiersPayant[]): void {
    const currentSale = this.store.currentSale();
    if (currentSale?.saleId) {
      this.store.setCurrentSale({
        ...currentSale,
        tiersPayants,
      });
    } else {
      this.store.setPendingTiersPayants(tiersPayants);
    }
  }

  removeTiersPayantFromSale(tiersPayant: IClientTiersPayant, onSuccess?: () => void): void {
    const currentSale = this.store.currentSale();
    if (!currentSale) {
      return;
    }

    const updatedTiersPayants = (currentSale.tiersPayants || []).filter(tp => tp.id !== tiersPayant.id);

    if (currentSale.saleId && tiersPayant.id) {
      this.store.setLoading(true);

      this.apiService
        .removeThirdPartyFromSales(tiersPayant.id, currentSale.saleId)
        .pipe(
          catchError(error => {
            console.error('Error removing tiers payant:', error);
            this.notificationService.error('Erreur lors de la suppression du tiers payant');
            return EMPTY;
          }),
          finalize(() => this.store.setLoading(false)),
        )
        .subscribe(saleFromBackend => {
          if (saleFromBackend) {
            this.store.setCurrentSale(saleFromBackend);
            if (onSuccess) {
              onSuccess();
            }
          }
        });
    } else {
      this.store.setCurrentSale({
        ...currentSale,
        tiersPayants: updatedTiersPayants,
      });
      if (onSuccess) {
        onSuccess();
      }
    }
  }

  setAyantDroit(ayantDroit: ICustomer): void {
    this.store.setSelectedAyantDroit(ayantDroit);

    const currentSale = this.store.currentSale();
    if (!currentSale) return;

    if (!currentSale.saleId) {
      this.store.setCurrentSale({ ...currentSale, ayantDroit, ayantDroitId: ayantDroit.id });
      return;
    }

    this.store.setLoading(true);
    const updateSaleInfo: UpdateSaleInfo = { id: currentSale.saleId, value: ayantDroit.id! };
    this.apiService
      .changeAyantDroit(updateSaleInfo)
      .pipe(
        catchError(error => {
          console.error('Error setting ayant droit:', error);
          this.notificationService.error("Erreur lors de la mise à jour de l'ayant droit");
          return EMPTY;
        }),
        finalize(() => this.store.setLoading(false)),
      )
      .subscribe(sale => {
        if (sale) {
          this.store.setCurrentSale(sale);
        }
      });
  }

  addTiersPayantToSale(tiersPayant: IClientTiersPayant): void {
    const currentSale = this.store.currentSale();

    if (currentSale?.saleId) {
      this.store.setLoading(true);

      this.apiService
        .addTiersPayantComplementaire(currentSale.saleId, tiersPayant)
        .pipe(
          catchError(error => {
            console.error('Error adding tiers payant:', error);
            this.notificationService.error("Erreur lors de l'ajout du tiers payant complémentaire");
            return EMPTY;
          }),
          finalize(() => this.store.setLoading(false)),
        )
        .subscribe(saleFromBackend => {
          if (saleFromBackend) {
            this.store.setCurrentSale(saleFromBackend);
            this.store.emitEvent('TIERS_PAYANT_ADDED', tiersPayant);
          }
        });
    } else {
      if (currentSale) {
        const existingTiersPayants = currentSale.tiersPayants || [];
        const updatedTiersPayants = [...existingTiersPayants, tiersPayant];
        this.store.setCurrentSale({
          ...currentSale,
          tiersPayants: updatedTiersPayants,
        });
      }
      this.store.emitEvent('TIERS_PAYANT_ADDED', tiersPayant);
    }
  }
}
