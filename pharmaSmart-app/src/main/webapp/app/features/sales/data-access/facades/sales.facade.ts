import { computed, inject, Injectable } from '@angular/core';
import { filter, map } from 'rxjs';
import { SalesStore } from '../store/sales.store';
import { SaleEvent } from '../store/sales.store';
import { IClientTiersPayant, ISalesLine } from '../../../../shared/model';
import { SaleLifecycleFacade } from './sale-lifecycle.facade';
import { SaleProductFacade } from './sale-product.facade';
import { SaleCustomerFacade } from './sale-customer.facade';
import { SalePaymentFacade } from './sale-payment.facade';

/**
 * Sales Facade — Orchestrateur mince
 * Délègue aux sous-facades et ré-expose leur API publique.
 * Les 13 consommateurs continuent d'injecter SalesFacade sans modification.
 *
 * Events are now centralized in the store via `lastEvent` signal.
 * Observable streams are derived from `store.events$` (a Subject: every event, once, no replay).
 */
/** Fourni par l'écran (voir `sales-providers.ts`), pas à la racine : un état par écran — lot 8. */
@Injectable()
export class SalesFacade {
  // ── Sub-facades ────────────────────────────────────────────
  private readonly lifecycleFacade = inject(SaleLifecycleFacade);
  private readonly productFacade = inject(SaleProductFacade);
  private readonly customerFacade = inject(SaleCustomerFacade);
  private readonly paymentFacade = inject(SalePaymentFacade);

  // ── Store (exposed for direct access) ──────────────────────
  readonly store = inject(SalesStore);

  // ============================================
  // EXPOSE STORE STATE (Read-only)
  // ============================================

  readonly canSave = this.store.canSave;
  readonly currentSale = this.store.currentSale;
  readonly totalAmount = computed(() => this.currentSale()?.salesAmount || 0);
  readonly discountAmount = computed(() => this.currentSale()?.discountAmount || 0);
  readonly taxAmount = computed(() => this.currentSale()?.taxAmount || 0);
  readonly netAmount = computed(() => this.currentSale()?.netAmount || 0);
  readonly amountToBePaid = computed(() => this.currentSale()?.amountToBePaid || 0);
  readonly selectedCustomer = this.store.selectedCustomer;
  readonly selectedAyantDroit = this.store.selectedAyantDroit;
  readonly cashier = this.store.cashier;
  readonly seller = this.store.seller;
  readonly saleType = this.store.saleType;
  readonly isPresale = this.store.isPresale;
  readonly isDevis = this.store.isDevis;
  readonly pendingTiersPayants = this.store.pendingTiersPayants;
  readonly isSaving = this.store.isSaving;
  readonly loading = this.store.loading;
  readonly error = this.store.error;
  readonly errorDetails = this.store.errorDetails;
  readonly lastError = this.store.error;
  readonly plafondIsReached = this.store.plafondIsReached;
  readonly plafondMessage = this.store.plafondMessage;
  readonly pendingSales = this.store.pendingSales;
  readonly pendingSalesLoading = this.store.pendingSalesLoading;
  readonly selectedProduct = this.store.selectedProduct;
  readonly salesLines = this.store.salesLines;
  readonly hasCustomer = this.store.hasCustomer;
  readonly isAvoir = this.store.isAvoir;
  readonly typePrescription = computed(() => this.store.typePrescription());

  /** Store event signal — components can also use effect() on this directly */
  readonly lastEvent = this.store.lastEvent;

  // ============================================
  // STORE BINDINGS (Pass-through)
  // ============================================

  setSelectedCustomer = this.store.setSelectedCustomer.bind(this.store);
  setCashier = this.store.setCashier.bind(this.store);
  setSeller = this.store.setSeller.bind(this.store);
  setIsPresale = this.store.setIsPresale.bind(this.store);
  setIsDevis = this.store.setIsDevis.bind(this.store);
  setTypePrescription = this.store.setTypePrescription.bind(this.store);
  setPrintReceipt = this.store.setPrintReceipt.bind(this.store);
  updateSalesLine = this.store.updateSalesLine.bind(this.store);
  removeSalesLine = this.store.removeSalesLine.bind(this.store);
  clearError = this.store.clearError.bind(this.store);
  reset = this.store.reset.bind(this.store);
  resetCurrentSale = this.store.resetCurrentSale.bind(this.store);

  // ============================================
  // EVENTS — Derived from store events$
  // ============================================

  /** Tous les événements du store, chacun livré une fois (lot 6 : plus de `toObservable`). */
  readonly events$ = this.store.events$;

  /** Helper: filter events$ by type and map to void */
  private eventOf(type: SaleEvent['type']) {
    return this.events$.pipe(
      filter((e: SaleEvent) => e.type === type),
      map((): void => undefined),
    );
  }

  readonly productAddedSuccess$ = this.eventOf('PRODUCT_ADDED');
  readonly standbySuccess$ = this.eventOf('STANDBY_SUCCESS');
  readonly lineUpdatedSuccess$ = this.eventOf('LINE_UPDATED');
  readonly lineRemovedSuccess$ = this.eventOf('LINE_REMOVED');
  readonly saleReloadedSuccess$ = this.eventOf('SALE_RELOADED');
  readonly saleReloadedToEditSuccess$ = this.eventOf('SALE_RELOADED_TO_EDIT');
  readonly customerRemovedSuccess$ = this.eventOf('CUSTOMER_REMOVED');
  readonly cancelSaleSuccess$ = this.eventOf('CANCEL_SALE');
  readonly customerSetSuccess$ = this.eventOf('CUSTOMER_SET');
  readonly remiseUpdatedSuccess$ = this.eventOf('REMISE_UPDATED');
  readonly resumePendingSaleSuccess$ = this.eventOf('RESUME_PENDING_SALE');

  readonly tiersPayantAddedSuccess$ = this.events$.pipe(
    filter((e: SaleEvent) => e.type === 'TIERS_PAYANT_ADDED'),
    map((e: SaleEvent): IClientTiersPayant => e.payload as IClientTiersPayant),
  );

  // ============================================
  // LIFECYCLE — Delegate to SaleLifecycleFacade
  // ============================================

  createComptantSale = this.lifecycleFacade.createComptantSale;
  createDevisSale = this.lifecycleFacade.createDevisSale;
  createAssuranceSale = this.lifecycleFacade.createAssuranceSale;
  createCarnetSale = this.lifecycleFacade.createCarnetSale;
  loadSaleForEdit = this.lifecycleFacade.loadSaleForEdit;
  loadSale = this.lifecycleFacade.loadSale;
  resumePendingSale = this.lifecycleFacade.resumePendingSale;
  cancelSale = this.lifecycleFacade.cancelSale;

  initializeComptantSale = this.lifecycleFacade.initializeComptantSale.bind(this.lifecycleFacade);
  initializeAssuranceSale = this.lifecycleFacade.initializeAssuranceSale.bind(this.lifecycleFacade);
  initializeCarnetSale = this.lifecycleFacade.initializeCarnetSale.bind(this.lifecycleFacade);
  initializeDevisSale = this.lifecycleFacade.initializeDevisSale.bind(this.lifecycleFacade);
  initializeDevisCarnetSale = this.lifecycleFacade.initializeDevisCarnetSale.bind(this.lifecycleFacade);
  transformCashSaleToAssurance = this.lifecycleFacade.transformCashSaleToAssurance.bind(this.lifecycleFacade);
  transformCashSaleToCarnet = this.lifecycleFacade.transformCashSaleToCarnet.bind(this.lifecycleFacade);
  passerAssuranceEnCarnet = this.lifecycleFacade.passerAssuranceEnCarnet.bind(this.lifecycleFacade);

  // ============================================
  // PRODUCT — Delegate to SaleProductFacade
  // ============================================

  addProductToSale = this.productFacade.addProductToSale.bind(this.productFacade);
  onAddProduit = this.productFacade.onAddProduit.bind(this.productFacade);
  onAddProduitCarnet = this.productFacade.onAddProduitCarnet.bind(this.productFacade);
  onAddProduitDevis = this.productFacade.onAddProduitDevis.bind(this.productFacade);
  updateItemQtyRequested = this.productFacade.updateItemQtyRequested.bind(this.productFacade);
  updateItemQtyRequestedWithSet = this.productFacade.updateItemQtyRequestedWithSet.bind(this.productFacade);
  removeLine = this.productFacade.removeLine.bind(this.productFacade);
  setSelectedProduct = this.productFacade.setSelectedProduct.bind(this.productFacade);
  updateLineQuantitySold = this.productFacade.updateLineQuantitySold.bind(this.productFacade);
  updateLineQuantityRequested = this.productFacade.updateLineQuantityRequested.bind(this.productFacade);
  updateLinePrice = this.productFacade.updateLinePrice.bind(this.productFacade);
  recalculerLigne = this.productFacade.recalculerLigne.bind(this.productFacade);
  updateLineNonRembourse = this.productFacade.updateLineNonRembourse.bind(this.productFacade);
  updateRemise = this.productFacade.updateRemise.bind(this.productFacade);

  // ============================================
  // CUSTOMER — Delegate to SaleCustomerFacade
  // ============================================

  setCustomer = this.customerFacade.setCustomer.bind(this.customerFacade);
  removeCustomer = this.customerFacade.removeCustomer.bind(this.customerFacade);
  updateSaleTiersPayants = this.customerFacade.updateSaleTiersPayants.bind(this.customerFacade);
  removeTiersPayantFromSale = this.customerFacade.removeTiersPayantFromSale.bind(this.customerFacade);
  addTiersPayantToSale = this.customerFacade.addTiersPayantToSale.bind(this.customerFacade);
  setAyantDroit = this.customerFacade.setAyantDroit.bind(this.customerFacade);

  // ============================================
  // PAYMENT — Delegate to SalePaymentFacade
  // ============================================

  saveSale = this.paymentFacade.saveSale.bind(this.paymentFacade);
  saveAssuranceSale = this.paymentFacade.saveAssuranceSale.bind(this.paymentFacade);
  putOnStandby = this.paymentFacade.putOnStandby.bind(this.paymentFacade);
  mettreEnAttente = this.paymentFacade.mettreEnAttente.bind(this.paymentFacade);
  finalizePresale = this.paymentFacade.finalizePresale.bind(this.paymentFacade);
  saveDevis = this.paymentFacade.saveDevis.bind(this.paymentFacade);
  saveDevisCarnet = this.paymentFacade.saveDevisCarnet.bind(this.paymentFacade);
  loadPendingSales = this.paymentFacade.loadPendingSales.bind(this.paymentFacade);
  printInvoice = this.paymentFacade.printInvoice.bind(this.paymentFacade);
  printReceipt = this.paymentFacade.printReceipt.bind(this.paymentFacade);
  printCurrentSale = this.paymentFacade.printCurrentSale.bind(this.paymentFacade);

  /**
   * Create comptant sale with first product (matches original createComptant)
   */
  createComptant(salesLine: ISalesLine): void {
    this.initializeComptantSale(salesLine);
  }
}
