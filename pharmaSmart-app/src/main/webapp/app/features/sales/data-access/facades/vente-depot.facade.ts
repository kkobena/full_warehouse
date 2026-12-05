import { inject, Injectable, signal } from '@angular/core';
import { HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { filter, finalize, map } from 'rxjs/operators';

import { VenteDepotStore } from '../store/vente-depot.store';
import { VenteDepotApiService } from '../services/vente-depot-api.service';
import { SalesApiService } from '../services/sales-api.service';
import { MagasinService } from 'app/features/magasin/data-access/services/magasin.service';
import { ConfigurationService } from '../../../../shared/configuration.service';
import { TauriPrinterService } from '../../../../shared/services/tauri-printer.service';
import { FinalyseSale, ISales, SaleId, Sales, SaveResponse } from '../../../../shared/model/sales.model';
import { ISalesLine, SaleLineId } from '../../../../shared/model/sales-line.model';
import { IRemise, ProduitSearch } from '../../../../shared/model';
import { IMagasin } from '../../../../shared/model';
import { IUser } from '../../../../core/user/user.model';

/**
 * Façade orchestrant les ventes dépôt dans le module features/sales.
 *
 * Délègue les appels HTTP à VenteDepotApiService et SalesApiService.
 * Centralise l'état dans VenteDepotStore (ngrx/signals).
 * Expose des Observables typés via store.events$ que
 * le composant consomme pour réagir aux résultats des opérations.
 *
 * Expose aussi les méthodes/signals nécessaires pour la compatibilité
 * avec les mixins (product-handling, force-stock, deconditionnement).
 */
/** Fourni par l'écran (voir `sales-providers.ts`), pas à la racine : un état par écran — lot 8. */
@Injectable()
export class VenteDepotFacade {
  private readonly store = inject(VenteDepotStore);
  private readonly api = inject(VenteDepotApiService);
  private readonly salesApi = inject(SalesApiService);
  private readonly magasinService = inject(MagasinService);
  private readonly configurationService = inject(ConfigurationService);
  private readonly tauriPrinterService = inject(TauriPrinterService);

  // ── Délégation état Store ────────────────────────────────────
  readonly currentSale = this.store.currentSale;
  readonly selectedDepot = this.store.selectedDepot;
  readonly depots = this.store.depots;
  readonly quantityMax = this.store.quantityMax;
  readonly canReceipt = this.store.canReceipt;
  readonly canInvoice = this.store.canInvoice;
  readonly cashier = this.store.cashier;
  readonly seller = this.store.seller;
  readonly loading = this.store.loading;
  readonly error = this.store.error;
  readonly isAvoir = this.store.isAvoir;
  readonly isEmpty = this.store.isEmpty;
  readonly canSave = this.store.canSave;
  readonly salesLines = this.store.salesLines;
  readonly selectedProduct = this.store.selectedProduct;
  readonly errorDetails = this.store.errorDetails;

  /** Alias pour compatibilité avec le mixin force-stock (attend `lastError`). */
  readonly lastError = this.store.error;

  /** Pas de client pour les ventes dépôt — signal toujours null. */
  readonly selectedCustomer = signal(null).asReadonly();

  // ── Observables typés (remplacent les Subjects) ──────────────

  readonly productOpResult$ = this.store.events$.pipe(
    filter(e => e.type === 'PRODUCT_ADDED'),
    map(e => e.payload as SaveResponse),
  );

  /** Observable filtré sur les ajouts réussis (pour product-handling mixin). */
  readonly productAddedSuccess$ = this.productOpResult$.pipe(filter(r => r.success));

  /** Observable filtré sur les mises à jour de lignes réussies. */
  readonly lineUpdatedSuccess$ = this.store.events$.pipe(
    filter(e => e.type === 'LINE_UPDATED'),
    map(e => e.payload as SaveResponse),
    filter(r => r.success),
  );

  /** Émis quand la vente a été relue (`loadSaleForEdit`, après un forçage de stock refusé dans la grille). */
  readonly saleReloadedSuccess$ = this.store.events$.pipe(
    filter(e => e.type === 'SALE_RELOADED'),
    map((): void => undefined),
  );

  readonly saleFinalized$ = this.store.events$.pipe(
    filter(e => e.type === 'SALE_FINALIZED'),
    map(e => e.payload as FinalyseSale),
  );

  // ── Initialisation ───────────────────────────────────────────

  init(): void {
    this.loadDepots();
    this.loadQuantityMax();
  }

  // ── Mutations état ───────────────────────────────────────────

  resetForNewSession(): void {
    this.store.resetForNewSession();
  }

  reset(): void {
    this.store.reset();
  }

  setSeller(user: IUser | null): void {
    this.store.setSeller(user);
  }

  setCashier(user: IUser | null): void {
    this.store.setCashier(user);
  }

  setSelectedDepot(depot: IMagasin | null): void {
    this.store.setSelectedDepot(depot);
  }

  setSelectedProduct(product: ProduitSearch | null): void {
    this.store.setSelectedProduct(product);
  }

  clearError(): void {
    this.store.clearError();
  }

  // ── Opérations métier ────────────────────────────────────────

  create(salesLine: ISalesLine): void {
    this.store.setLoading(true);
    this.api
      .create(this.buildNewSale(salesLine))
      .pipe(finalize(() => this.store.setLoading(false)))
      .subscribe({
        next: (res: HttpResponse<ISales>) => {
          this.store.setCurrentSale(res.body);
          this.store.clearError();
          this.store.emitEvent('PRODUCT_ADDED', { success: true });
        },
        error: err => this.handleError(err, salesLine),
      });
  }

  addItemToSale(salesLine: ISalesLine): void {
    const saleId = this.store.currentSale()!.saleId;
    this.handleSaleUpdate(this.api.addItem({ ...salesLine, saleCompositeId: saleId }, saleId), salesLine);
  }

  addOrIncrementProduct(salesLine: ISalesLine): void {
    const currentSale = this.store.currentSale();
    if (!currentSale?.salesLines) {
      this.addItemToSale(salesLine);
      return;
    }
    const existingLine = currentSale.salesLines.find(l => l.produitId === salesLine.produitId);
    if (existingLine) {
      this.updateItemQtyRequested({ ...existingLine, quantityRequested: salesLine.quantityRequested });
    } else {
      this.addItemToSale(salesLine);
    }
  }

  removeItemFromSale(id: SaleLineId): void {
    const saleId = this.store.currentSale()!.saleId;
    this.handleSaleUpdate(this.api.deleteItem(id, saleId));
  }

  updateItemQtyRequested(salesLine: ISalesLine): void {
    const saleId = this.store.currentSale()!.saleId;
    this.handleSaleUpdate(this.api.incrementItemQtyRequested({ ...salesLine, saleCompositeId: saleId }, saleId), salesLine);
  }

  updateItemQtyRequestedWithSet(salesLine: ISalesLine): void {
    const saleId = this.store.currentSale()!.saleId;
    this.handleSaleUpdate(this.api.setItemQtyRequested({ ...salesLine, saleCompositeId: saleId }, saleId), salesLine);
  }

  updateLineQuantityRequested(lineId: number, newQty: number): void {
    const currentSale = this.store.currentSale();
    if (!currentSale?.salesLines || !currentSale.saleId) {
      return;
    }
    const line = currentSale.salesLines.find(l => l.id === lineId);
    if (!line) {
      return;
    }
    const updatedLine: ISalesLine = { ...line, quantityRequested: newQty, saleCompositeId: currentSale.saleId };
    this.store.setLoading(true);
    this.api
      .setItemQtyRequested(updatedLine, currentSale.saleId)
      .pipe(finalize(() => this.store.setLoading(false)))
      .subscribe({
        next: (sale: ISales) => {
          this.store.setCurrentSale(sale);
          this.store.clearError();
          this.store.emitEvent('LINE_UPDATED', { success: true });
        },
        error: err => {
          const errorKey = err?.error?.errorKey ?? null;
          this.store.setError(errorKey);
          this.store.setErrorDetails({
            errorKey,
            originalError: err,
            attemptedLine: updatedLine,
            isFromTableCellEdit: true,
            reserveInfo: err.error?.payload,
          });
          this.store.emitEvent('PRODUCT_ADDED', { success: false, error: err, payload: updatedLine });
        },
      });
  }

  updateLineQuantitySold(lineId: number, newQty: number): void {
    const currentSale = this.store.currentSale();
    if (!currentSale?.salesLines || !currentSale.saleId) {
      return;
    }
    const line = currentSale.salesLines.find(l => l.id === lineId);
    if (!line) {
      return;
    }
    const updatedLine: ISalesLine = { ...line, quantitySold: newQty, saleCompositeId: currentSale.saleId };
    this.handleSaleUpdate(this.api.updateItemQtySold(updatedLine, currentSale.saleId));
  }

  updateLinePrice(lineId: number, newPrice: number): void {
    const currentSale = this.store.currentSale();
    if (!currentSale?.salesLines || !currentSale.saleId) {
      return;
    }
    const line = currentSale.salesLines.find(l => l.id === lineId);
    if (!line) {
      return;
    }
    const updatedLine: ISalesLine = { ...line, regularUnitPrice: newPrice, saleCompositeId: currentSale.saleId };
    this.handleSaleUpdate(this.api.updateItemPrice(updatedLine, currentSale.saleId));
  }

  updateRemise(remise?: IRemise): void {
    const saleId = this.store.currentSale()!.saleId;
    const action$ = remise ? this.api.addRemise({ id: saleId, value: remise.id }) : this.api.removeRemise(saleId);
    this.handleSaleUpdate(action$);
  }

  /**
   * Relit la vente enregistrée. Appelé par le mixin force-stock quand le caissier renonce à forcer
   * le stock après avoir corrigé une quantité dans la grille : la grille affiche encore la quantité
   * refusée, la relecture la ramène à celle du serveur. Même nom que dans `SaleLifecycleFacade`, que le mixin attend.
   */
  loadSaleForEdit(saleId: SaleId): void {
    this.store.setLoading(true);
    this.api
      .findSale(saleId)
      .pipe(finalize(() => this.store.setLoading(false)))
      .subscribe({
        next: (sale: ISales) => {
          this.store.setCurrentSale(sale);
          this.store.clearError();
          this.store.emitEvent('SALE_RELOADED');
        },
        error: err => this.handleError(err),
      });
  }

  changeDepot(saleId: SaleId, depotId: number): Observable<HttpResponse<SaleId>> {
    return this.api.changeDepot(saleId, depotId);
  }

  cancelSale(): void {
    const currentSale = this.store.currentSale();
    if (!currentSale?.saleId) {
      this.store.resetForNewSession();
      return;
    }
    this.store.setLoading(true);
    this.api
      .deletePrevente(currentSale.saleId)
      .pipe(finalize(() => this.store.setLoading(false)))
      .subscribe({
        next: () => this.store.resetForNewSession(),
        error: err => this.handleError(err),
      });
  }

  finalizeSale(): void {
    const currentSale = this.store.currentSale()!;
    currentSale.payments = [];
    currentSale.type = 'DEPOT';
    currentSale.avoir = this.store.isAvoir();
    this.save(currentSale);
  }

  printInvoice(saleId: SaleId): void {
    this.store.setLoading(true);
    this.api
      .printInvoice(saleId)
      .pipe(finalize(() => this.store.setLoading(false)))
      .subscribe(blob => {
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl);
      });
  }

  printReceipt(saleId: SaleId): void {
    this.store.setLoading(true);
    this.salesApi
      .printReceipt(saleId)
      .pipe(finalize(() => this.store.setLoading(false)))
      .subscribe();
  }

  printReceiptForTauri(saleId: SaleId, isEdition = false): void {
    this.store.setLoading(true);
    this.salesApi
      .getEscPosReceiptForTauri(saleId, isEdition)
      .pipe(finalize(() => this.store.setLoading(false)))
      .subscribe({
        next: async (data: ArrayBuffer) => {
          try {
            await this.tauriPrinterService.printEscPosFromBuffer(data);
          } catch (err) {
            this.store.emitEvent('PRODUCT_ADDED', { success: false, error: err });
          }
        },
        error: err => this.store.emitEvent('PRODUCT_ADDED', { success: false, error: err }),
      });
  }

  // ── Privé ─────────────────────────────────────────────────────

  private loadDepots(): void {
    this.magasinService.fetchAllDepots({ types: ['DEPOT'] }).subscribe((res: HttpResponse<IMagasin[]>) => {
      this.store.setDepots(res.body ?? []);
    });
  }

  private loadQuantityMax(): void {
    this.configurationService.find('APP_QTY_MAX').subscribe({
      next: res => this.store.setQuantityMax(Number(res.body?.value ?? 10000)),
      error: () => this.store.setQuantityMax(10000),
    });
  }

  private save(currentSale: ISales): void {
    this.store.setLoading(true);
    currentSale.payrollAmount = currentSale.amountToBePaid;
    currentSale.restToPay = currentSale.amountToBePaid;
    this.api
      .save(currentSale)
      .pipe(finalize(() => this.store.setLoading(false)))
      .subscribe({
        next: (res: HttpResponse<FinalyseSale>) =>
          this.store.emitEvent('SALE_FINALIZED', new FinalyseSale(true, undefined, res.body?.saleId)),
        error: err => this.store.emitEvent('SALE_FINALIZED', new FinalyseSale(false, err)),
      });
  }

  private handleSaleUpdate(observable: Observable<ISales>, attemptedLine: ISalesLine | null = null): void {
    this.store.setLoading(true);
    observable.pipe(finalize(() => this.store.setLoading(false))).subscribe({
      next: (sale: ISales) => {
        this.store.setCurrentSale(sale);
        this.store.clearError();
        this.store.emitEvent('PRODUCT_ADDED', { success: true });
      },
      error: err => this.handleError(err, attemptedLine),
    });
  }

  /**
   * Gère les erreurs HTTP en mettant à jour errorDetails dans le store
   * pour que les mixins force-stock et déconditionnement puissent réagir.
   */
  private handleError(err: any, attemptedLine: ISalesLine | null = null): void {
    const errorKey = err?.error?.errorKey ?? null;
    this.store.setError(errorKey);
    this.store.setErrorDetails({
      errorKey,
      originalError: err,
      attemptedLine: attemptedLine ?? undefined,
      reserveInfo: err.error?.payload,
    });
    this.store.emitEvent('PRODUCT_ADDED', { success: false, error: err, payload: attemptedLine });
  }

  private buildNewSale(salesLine: ISalesLine): ISales {
    return {
      ...new Sales(),
      salesLines: [salesLine],
      natureVente: 'ASSURANCE',
      magasin: { id: this.store.selectedDepot()?.id },
      typePrescription: 'DEPOT',
      cassierId: this.store.cashier()?.id,
      sellerId: this.store.seller()?.id,
      type: 'DEPOT',
      categorie: 'VO',
    };
  }
}
