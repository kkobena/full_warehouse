import { computed } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withProps, withState } from '@ngrx/signals';
import { filter, map, Observable, Subject } from 'rxjs';
import { ISales, SaleId } from '../../../../shared/model/sales.model';
import { ICustomer, IClientTiersPayant } from '../../../../shared/model';
import { ISalesLine } from '../../../../shared/model';
import { IUser } from '../../../../core/user/user.model';

/**
 * Types d'événements métier émis par les sous-facades.
 */
export type SaleEventType =
  | 'PRODUCT_ADDED'
  | 'LINE_UPDATED'
  | 'LINE_REMOVED'
  | 'STANDBY_SUCCESS'
  | 'SALE_RELOADED'
  | 'SALE_RELOADED_TO_EDIT'
  | 'CUSTOMER_REMOVED'
  | 'CANCEL_SALE'
  | 'CUSTOMER_SET'
  | 'REMISE_UPDATED'
  | 'TIERS_PAYANT_ADDED'
  | 'RESUME_PENDING_SALE';

export interface SaleEvent {
  type: SaleEventType;
  payload?: any;
  /** Monotonically increasing counter — guarantees signal change detection */
  seq: number;
}

/**
 * Sales State Interface
 * Centralizes all state previously scattered across 14+ singleton services
 */
interface SalesState {
  // Current Sale
  currentSale: ISales | null;
  isEdit: boolean;
  isSaving: boolean;
  voFromCashSale: boolean;
  isVenteSansBon: boolean;
  typeVo: string | null;
  printInvoice: boolean;
  printReceipt: boolean;
  plafondIsReached: boolean;
  plafondMessage: string | null;

  // Customer
  selectedCustomer: ICustomer | null;
  selectedAyantDroit: ICustomer | null;

  // Product Search
  selectedProductData: any | null;

  // Users
  cashier: IUser | null;
  seller: IUser | null;

  // Sale Configuration
  saleType: 'COMPTANT' | 'ASSURANCE' | 'CARNET';
  typePrescription: string | null;
  isPresale: boolean;
  isDevis: boolean;

  // Payment
  selectedPaymentMode: string | null;
  lastCurrencyGiven: number;

  // UI State
  isLargeScreen: boolean;
  showInsuranceDataBar: boolean;
  sidebarCollapsed: boolean;

  // Lists
  pendingSales: ISales[];

  // Tiers payants en attente (avant création de la vente backend)
  pendingTiersPayants: IClientTiersPayant[];

  // Error Handling
  error: string | null;
  errorDetails: {
    errorKey: string | null;
    originalError: any;
    attemptedLine?: any;
    isFromTableCellEdit?: boolean;
    reserveInfo?: { rayonStock: number; reserveStock: number; totalAvailable: number };
  } | null;
  loading: boolean;
  /** Lignes dont une modification (quantité, prix, remboursement, suppression) attend la réponse du serveur. */
  lignesEnCours: number[];
  pendingSalesLoading: boolean;

  // Event bus — replaces 12 Subjects with a single signal
  lastEvent: SaleEvent | null;
  _eventSeq: number;
}

/**
 * Initial state for Sales Store
 */
const initialState: SalesState = {
  // Current Sale
  currentSale: null,
  isEdit: false,
  isSaving: false,
  voFromCashSale: false,
  isVenteSansBon: false,
  typeVo: null,
  printInvoice: false,
  printReceipt: true,
  plafondIsReached: false,
  plafondMessage: null,

  // Customer
  selectedCustomer: null,
  selectedAyantDroit: null,

  // Product Search
  selectedProductData: null,

  // Users
  cashier: null,
  seller: null,

  // Sale Configuration
  saleType: 'COMPTANT',
  typePrescription: 'PRESCRIPTION',
  isPresale: false,
  isDevis: false,

  // Payment
  selectedPaymentMode: null,
  lastCurrencyGiven: 0,

  // UI State
  isLargeScreen: true,
  showInsuranceDataBar: true,
  sidebarCollapsed: false,

  // Lists
  pendingSales: [],

  // Tiers payants en attente (avant création de la vente backend)
  pendingTiersPayants: [],

  // Error Handling
  error: null,
  errorDetails: null,
  loading: false,
  lignesEnCours: [],
  pendingSalesLoading: false,

  // Event bus
  lastEvent: null,
  _eventSeq: 0,
};

/**
 * Sales Store
 * Centralized state management for all sales-related data and operations
 * Replaces 14+ singleton services with a single, predictable store
 *
 * @example
 * // In component:
 * store = inject(SalesStore);
 *
 * // Read state
 * currentSale = this.store.currentSale;
 * salesLines = this.store.salesLines;
 *
 * // Update state
 * this.store.setCurrentSale(sale);
 * this.store.addSalesLine(salesLine);
 */
export const SalesStore = signalStore(
  // Pas de `providedIn: 'root'` : fourni par l'écran (voir `sales-providers.ts`) — lot 8.

  // State definition
  withState(initialState),

  // Bus d'événements (lot 6) : un Subject, pas un signal. Lu par `toObservable`, un signal passe par
  // un effect : deux événements émis dans le même tick n'en livraient qu'un — le dernier — et un abonné
  // tardif recevait le dernier événement passé comme s'il venait d'arriver. `lastEvent` reste un
  // état (lecture ponctuelle) ; on s'ABONNE à `events$`.
  withProps(() => ({ _events: new Subject<SaleEvent>() })),
  withProps(store => ({
    /** Chaque événement, dans l'ordre, une seule fois, sans rejeu à l'abonnement. */
    events$: store._events.asObservable() as Observable<SaleEvent>,
  })),
  // Un flux par type d'événement (repris de l'ancienne `SalesFacade`, supprimée au point 1.4).
  withProps(store => {
    const evenement = (type: SaleEventType): Observable<void> =>
      store.events$.pipe(
        filter(e => e.type === type),
        map((): void => undefined),
      );
    return {
      productAddedSuccess$: evenement('PRODUCT_ADDED'),
      standbySuccess$: evenement('STANDBY_SUCCESS'),
      lineUpdatedSuccess$: evenement('LINE_UPDATED'),
      lineRemovedSuccess$: evenement('LINE_REMOVED'),
      saleReloadedSuccess$: evenement('SALE_RELOADED'),
      saleReloadedToEditSuccess$: evenement('SALE_RELOADED_TO_EDIT'),
      customerRemovedSuccess$: evenement('CUSTOMER_REMOVED'),
      cancelSaleSuccess$: evenement('CANCEL_SALE'),
      customerSetSuccess$: evenement('CUSTOMER_SET'),
      remiseUpdatedSuccess$: evenement('REMISE_UPDATED'),
      resumePendingSaleSuccess$: evenement('RESUME_PENDING_SALE'),
      tiersPayantAddedSuccess$: store.events$.pipe(
        filter(e => e.type === 'TIERS_PAYANT_ADDED'),
        map(e => e.payload as IClientTiersPayant),
      ),
    };
  }),

  // Computed selectors
  withComputed(store => ({
    /**
     * Calculate total items quantity in current sale
     */
    totalItems: computed(() => {
      const sale = store.currentSale();
      if (!sale?.salesLines) return 0;
      return sale.salesLines.reduce((sum, line) => sum + (line.quantityRequested || 0), 0);
    }),

    /**
     * Check if current sale can be saved
     */
    canSave: computed(() => {
      const sale = store.currentSale();
      return sale && sale.salesLines && sale.salesLines.length > 0 && !store.isSaving() && !store.loading();
    }),

    /**
     * Check if current sale is a VO (Vente avec Ordonnance) sale
     */
    isVOSale: computed(() => {
      const type = store.saleType();
      return type === 'ASSURANCE' || type === 'CARNET';
    }),

    /**
     * Check if sale has a customer
     */
    hasCustomer: computed(() => {
      return store.selectedCustomer() !== null;
    }),

    /**
     * Get number of lines in current sale
     */
    salesLinesCount: computed(() => {
      const sale = store.currentSale();
      return sale?.salesLines?.length || 0;
    }),

    /**
     * Check if sale is empty
     */
    isEmpty: computed(() => {
      const sale = store.currentSale();
      return !sale?.salesLines || sale.salesLines.length === 0;
    }),

    /**
     * Get remaining amount to pay (restToPay from backend)
     */
    remainingAmount: computed(() => {
      const sale = store.currentSale();
      return sale?.restToPay || 0;
    }),

    /**
     * Get sales lines array from current sale
     */
    salesLines: computed(() => {
      const sale = store.currentSale();
      return sale?.salesLines || [];
    }),

    /**
     * Get currently selected product for search
     */
    selectedProduct: computed(() => {
      return store.selectedProductData();
    }),

    /**
     * Calculate total quantity requested (quantité demandée)
     */
    totalQuantityRequested: computed(() => {
      const sale = store.currentSale();
      if (!sale?.salesLines) return 0;
      return sale.salesLines.reduce((sum, line) => sum + (line.quantityRequested || 0), 0);
    }),

    /**
     * Calculate total quantity sold (quantité servie)
     */
    totalQuantitySold: computed(() => {
      const sale = store.currentSale();
      if (!sale?.salesLines) return 0;
      return sale.salesLines.reduce((sum, line) => sum + (line.quantitySold || 0), 0);
    }),

    /**
     * Determine if current sale requires an avoir
     * Avoir automatique si quantityRequested ≠ quantitySold
     */
    isAvoir: computed(() => {
      const sale = store.currentSale();
      if (!sale?.salesLines || sale.salesLines.length === 0) return false;

      const totalRequested = sale.salesLines.reduce((sum, line) => sum + (line.quantityRequested || 0), 0);
      const totalSold = sale.salesLines.reduce((sum, line) => sum + (line.quantitySold || 0), 0);

      return totalRequested !== totalSold;
    }),
  })),

  // Methods for state updates
  withMethods(store => ({
    /**
     * Set current sale
     */
    setCurrentSale(sale: ISales | null): void {
      patchState(store, { currentSale: sale, error: null });
    },

    /**
     * Set selected customer
     */
    setSelectedCustomer(customer: ICustomer | null): void {
      // Un autre assuré n'hérite pas de l'ayant droit du précédent.
      const changeDassure = store.selectedCustomer()?.id !== customer?.id;
      patchState(store, changeDassure ? { selectedCustomer: customer, selectedAyantDroit: null } : { selectedCustomer: customer });
    },

    /**
     * Set selected ayant droit
     */
    setSelectedAyantDroit(ayantDroit: ICustomer | null): void {
      patchState(store, { selectedAyantDroit: ayantDroit });
    },

    /**
     * Set selected product for search
     */
    setSelectedProductData(product: any | null): void {
      patchState(store, { selectedProductData: product });
    },

    /**
     * Set cashier user
     */
    setCashier(cashier: IUser | null): void {
      patchState(store, { cashier });
    },

    /**
     * Set seller user
     */
    setSeller(seller: IUser | null): void {
      patchState(store, { seller });
    },

    /**
     * Set sale type (COMPTANT, ASSURANCE, CARNET)
     */
    setSaleType(saleType: 'COMPTANT' | 'ASSURANCE' | 'CARNET'): void {
      patchState(store, { saleType });
    },

    /**
     * Set prescription type
     */
    setTypePrescription(typePrescription: string | null): void {
      patchState(store, { typePrescription });
    },

    /**
     * Set presale mode
     */
    setIsPresale(isPresale: boolean): void {
      patchState(store, { isPresale });
    },

    /**
     * Set devis mode
     */
    setIsDevis(isDevis: boolean): void {
      patchState(store, { isDevis });
    },

    /**
     * Set selected payment mode
     */
    setPaymentMode(paymentMode: string | null): void {
      patchState(store, { selectedPaymentMode: paymentMode });
    },

    /**
     * Set last currency given
     */
    setLastCurrencyGiven(amount: number): void {
      patchState(store, { lastCurrencyGiven: amount });
    },

    /**
     * Set loading state
     */
    setLoading(loading: boolean): void {
      patchState(store, { loading });
    },

    /** Signale une ligne en cours de mise à jour (plan 3.5 : retour d'état par ligne). */
    marquerLigneEnCours(ligneId: number): void {
      patchState(store, { lignesEnCours: [...store.lignesEnCours().filter(id => id !== ligneId), ligneId] });
    },

    /** La réponse du serveur est arrivée (succès ou échec) : la ligne n'est plus en cours. */
    libererLigne(ligneId: number): void {
      patchState(store, { lignesEnCours: store.lignesEnCours().filter(id => id !== ligneId) });
    },

    /**
     * Set pending sales loading state (separate from global loading)
     */
    setPendingSalesLoading(pendingSalesLoading: boolean): void {
      patchState(store, { pendingSalesLoading });
    },

    /**
     * Set error message
     */
    setError(error: string | null): void {
      patchState(store, { error });
    },

    /**
     * Set error details for advanced error handling (e.g., force stock)
     */
    setLastErrorDetails(
      errorDetails: {
        errorKey: string | null;
        originalError: any;
        attemptedLine?: any;
        isFromTableCellEdit?: boolean;
        reserveInfo?: { rayonStock: number; reserveStock: number; totalAvailable: number };
      } | null,
    ): void {
      patchState(store, { errorDetails });
    },

    /**
     * Set saving state
     */
    setIsSaving(isSaving: boolean): void {
      patchState(store, { isSaving });
    },

    /**
     * Set edit mode
     */
    setIsEdit(isEdit: boolean): void {
      patchState(store, { isEdit });
    },

    /**
     * Set VO from cash sale flag
     */
    setVoFromCashSale(voFromCashSale: boolean): void {
      patchState(store, { voFromCashSale });
    },

    /**
     * Set vente sans bon flag
     */
    setVenteSansBon(isVenteSansBon: boolean): void {
      patchState(store, { isVenteSansBon });
    },

    /**
     * Set type VO
     */
    setTypeVo(typeVo: string | null): void {
      patchState(store, { typeVo });
    },

    /**
     * Set print invoice flag
     */
    setPrintInvoice(printInvoice: boolean): void {
      patchState(store, { printInvoice });
    },

    /**
     * Set print receipt flag
     */
    setPrintReceipt(printReceipt: boolean): void {
      patchState(store, { printReceipt });
    },

    /**
     * Set plafond reached flag with optional message from backend
     */
    setPlafondIsReached(isReached: boolean, message?: string): void {
      patchState(store, { plafondIsReached: isReached, plafondMessage: message ?? null });
    },

    /**
     * Toggle insurance data bar visibility
     */
    toggleInsuranceDataBar(): void {
      patchState(store, {
        showInsuranceDataBar: !store.showInsuranceDataBar(),
      });
    },

    /**
     * Toggle sidebar collapsed state
     */
    toggleSidebar(): void {
      patchState(store, {
        sidebarCollapsed: !store.sidebarCollapsed(),
      });
    },

    /**
     * Set screen size
     */
    setScreenSize(isLarge: boolean): void {
      patchState(store, { isLargeScreen: isLarge });
    },

    /**
     * Add sales line to current sale
     */
    addSalesLine(salesLine: ISalesLine): void {
      const currentSale = store.currentSale();
      if (!currentSale) return;

      const updatedSale: ISales = {
        ...currentSale,
        salesLines: [...(currentSale.salesLines || []), salesLine],
      };

      patchState(store, { currentSale: updatedSale });
    },

    /**
     * Update sales line in current sale
     */
    updateSalesLine(lineId: number, updates: Partial<ISalesLine>): void {
      const currentSale = store.currentSale();
      if (!currentSale?.salesLines) return;

      const updatedLines = currentSale.salesLines.map(line => (line.id === lineId ? { ...line, ...updates } : line));

      const updatedSale: ISales = {
        ...currentSale,
        salesLines: updatedLines,
      };

      patchState(store, { currentSale: updatedSale });
    },

    /**
     * Remove sales line from current sale
     */
    removeSalesLine(lineId: number): void {
      const currentSale = store.currentSale();
      if (!currentSale?.salesLines) return;

      const updatedLines = currentSale.salesLines.filter(line => line.id !== lineId);

      const updatedSale: ISales = {
        ...currentSale,
        salesLines: updatedLines,
      };

      patchState(store, { currentSale: updatedSale });
    },

    /**
     * Add pending sale to list
     */
    addPendingSale(sale: ISales): void {
      const pendingSales = [...store.pendingSales(), sale];
      patchState(store, { pendingSales });
    },

    /**
     * Set all pending sales (replaces entire list)
     */
    setPendingSales(sales: ISales[]): void {
      patchState(store, { pendingSales: sales });
    },

    /**
     * Remove pending sale from list
     */
    removePendingSale(saleId: SaleId): void {
      const pendingSales = store.pendingSales().filter(s => s.saleId?.id !== saleId.id);
      patchState(store, { pendingSales });
    },

    /**
     * Set pending tiers payants (avant création de la vente backend)
     */
    setPendingTiersPayants(tiersPayants: IClientTiersPayant[]): void {
      patchState(store, { pendingTiersPayants: tiersPayants });
    },

    /**
     * Clear error message
     */
    clearError(): void {
      patchState(store, { error: null, errorDetails: null });
    },

    /**
     * Émet un événement métier : mémorisé dans `lastEvent`, puis livré à chaque abonné de `events$`.
     */
    emitEvent(type: SaleEventType, payload?: any): void {
      const event: SaleEvent = { type, payload, seq: store._eventSeq() + 1 };
      patchState(store, { lastEvent: event, _eventSeq: event.seq });
      store._events.next(event);
    },

    /**
     * Reset store to initial state
     */
    reset(): void {
      patchState(store, initialState);
    },

    /**
     * Reset only current sale
     */
    resetCurrentSale(): void {
      const presale = store.isPresale();
      const devis = store.isDevis();
      patchState(store, {
        currentSale: null,
        isEdit: false,
        isSaving: false,
        voFromCashSale: false,
        isVenteSansBon: false,
        typeVo: null,
        printInvoice: false,
        printReceipt: true,
        plafondIsReached: false,
        plafondMessage: null,
        selectedCustomer: null,
        selectedAyantDroit: null,
        error: null,
        selectedProductData: null,
        seller: null,
        pendingTiersPayants: [],
        saleType: 'COMPTANT',
        typePrescription: 'PRESCRIPTION',
        isPresale: presale, // Conserver le mode prevente apres reset
        isDevis: devis, // Conserver le mode devis apres reset
        lastEvent: null, // Empêcher le replay d'événements stales
      });
    },
  })),
);
