import { PastilleAltDirective } from '../../ui/pastilles-alt/pastille-alt.directive';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  OnInit,
  output,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FicheClientPanelService } from '../../data-access/services/fiche-client-panel.service';
import { OrdonnancePanelService } from '../../data-access/services/ordonnance-panel.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { map } from 'rxjs';
import { NgxSpinnerModule, NgxSpinnerService } from 'ngx-spinner';
import { NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent, IconFieldComponent } from '../../../../shared/ui';
import { NgbConfirmDialogService } from '../../../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import {
  CustomerSelectionModalComponent,
  ProductListComponent,
  ProductSearchSectionComponent,
  QuickProductsGridComponent,
  SaleActionsComponent,
  SaleSummaryComponent,
  SaleType,
} from '../../ui';
import { SalesStore } from '../../data-access/store/sales.store';
import { SaleLifecycleFacade } from '../../data-access/facades/sale-lifecycle.facade';
import { SaleProductFacade } from '../../data-access/facades/sale-product.facade';
import { SaleCustomerFacade } from '../../data-access/facades/sale-customer.facade';
import { SalePaymentFacade } from '../../data-access/facades/sale-payment.facade';
import { AuthorizationService } from '../../data-access/services/authorization.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { CustomerDisplayService } from '../../data-access/services/customer-display.service';
import { CustomerService } from '../../../../entities/customer/customer.service';
import { ICustomer, IRemise, ISalesLine, ProduitSearch } from '../../../../shared/model';
import {
  createCustomerHandling,
  createDeconditionnementHandling,
  createForceStockHandling,
  createKeyboardShortcuts,
  createProductHandling,
  createSaleLifecycle,
} from '../../shared/mixins';
import { UninsuredCustomerFormComponent } from '../../../../entities/customer/uninsured-customer-form/uninsured-customer-form.component';
import { SaleForEditInfo } from '../../../../shared/model/sales.model';
import { SaleTabHost } from '../../shared/sale-tab-host';
import { PlanificateurFocus } from '../../data-access/services/planificateur-focus.service';

/**
 * SaleDevisComponent
 *
 * Composant pour les devis (vente comptant avec client obligatoire)
 *
 * Fonctionnalités spécifiques:
 * - Client obligatoire (comme CARNET)
 * - Pas de tiers payants (contrairement à CARNET)
 * - Pas de paiement (comme prévente)
 * - Statut DEVIS
 *
 * @example
 * <app-sale-devis />
 */
@Component({
  selector: 'app-sale-devis',
  templateUrl: './sale-devis.component.html',
  styleUrls: ['./sale-devis.component.scss'],
  host: {
    '(window:keydown)': 'handleKeyboardEvent($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PastilleAltDirective,
    CommonModule,
    FormsModule,
    NgbTooltip,
    IconFieldComponent,
    ButtonComponent,
    ProductSearchSectionComponent,
    QuickProductsGridComponent,
    ProductListComponent,
    SaleSummaryComponent,
    SaleActionsComponent,
    NgxSpinnerModule,
  ],
})
export class SaleDevisComponent implements OnInit, SaleTabHost {
  // ViewChild references
  productSearchComponent = viewChild<ProductSearchSectionComponent>('produitbox');
  /** Le panier : F8 / Alt+R y ouvrent la remise. */
  private readonly listeProduits = viewChild(ProductListComponent);
  readonly quantityComponent = computed(() => {
    const section = this.productSearchComponent();
    if (!section) {
      return undefined;
    }
    return {
      focusProduitControl: () => section.focusProduitControl(),
      reset: (qty: number) => section.resetQuantity(qty),
    };
  });
  searchInput = viewChild<ElementRef>('searchInput');
  selectedSaleType = signal<SaleType>('COMPTANT');
  initSaleForEditInfo = model<SaleForEditInfo>(null);
  showStock = input(false);
  // Modal and responsive state

  readonly isSmallScreen = input(false);
  readonly remises = input<IRemise[]>([]);
  readonly isDevis = input(true);
  // Outputs
  switchToComptant = output();
  // State signals
  readonly saleType = signal<'COMPTANT'>('COMPTANT');
  readonly selectedLineId = signal<number | null>(null);
  readonly waitingForForceStockSuccess = signal<boolean>(false);
  readonly forceStockContext = signal<'addProduct' | 'editCell' | null>(null);
  customers = signal<ICustomer[]>([]);
  // Customer search
  protected readonly search = signal('');
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  // Services
  private readonly store = inject(SalesStore);
  private readonly lifecycleFacade = inject(SaleLifecycleFacade);
  private readonly productFacade = inject(SaleProductFacade);
  private readonly customerFacade = inject(SaleCustomerFacade);
  private readonly paymentFacade = inject(SalePaymentFacade);
  readonly currentSale = this.store.currentSale;
  readonly salesLines = this.store.salesLines;
  readonly selectedCustomer = this.store.selectedCustomer;
  // Helper method pour savoir si un client est sélectionné
  hasCustomer = computed(() => !!this.selectedCustomer());
  readonly selectedProduct = this.store.selectedProduct;
  readonly isSaving = this.store.isSaving;
  protected readonly lignesEnCours = this.store.lignesEnCours;
  // Computed signals
  readonly canSave = computed(() => {
    const sale = this.currentSale();
    const lines = this.salesLines();
    const customer = this.selectedCustomer();
    return !!sale && lines.length > 0 && !!customer && !this.isSaving();
  });
  readonly isAvoir = this.store.isAvoir;
  private authorizationService = inject(AuthorizationService);
  private notificationService = inject(NotificationService);
  private readonly ficheClient = inject(FicheClientPanelService);
  private readonly ordonnancePanel = inject(OrdonnancePanelService);
  private customerDisplay = inject(CustomerDisplayService);
  private customerService = inject(CustomerService);
  private spinner = inject(NgxSpinnerService);
  private modalService = inject(NgbModal);
  private destroyRef = inject(DestroyRef);
  private readonly planificateurFocus = inject(PlanificateurFocus);

  // ===== Product Handling Mixin =====
  private productHandling = createProductHandling({
    store: this.store,
    productFacade: this.productFacade,
    customerDisplay: this.customerDisplay,
    notificationService: this.notificationService,
    host: this,
    config: {
      requiresCustomer: true,
      customerRequiredMessage: "Veuillez sélectionner un client avant d'ajouter des produits",
      saleType: 'COMPTANT',
    },
    selectedProduct: this.store.selectedProduct,
    currentSale: this.store.currentSale,
    hasCustomer: this.hasCustomer,
    createSale: (line: ISalesLine) => this.lifecycleFacade.createDevisSale(line),
    addProduct: (line: ISalesLine) => this.productFacade.onAddProduitDevis(line),
  });
  // ===== Force Stock Handling Mixin =====
  private forceStockHandling = createForceStockHandling({
    store: this.store,
    lifecycleFacade: this.lifecycleFacade,
    productFacade: this.productFacade,
    authorizationService: this.authorizationService,
    config: { saleType: 'COMPTANT' },
    currentSale: this.store.currentSale,
    loading: this.store.loading,
    lastError: this.store.error,
    waitingForForceStockSuccess: this.waitingForForceStockSuccess,
    forceStockContext: this.forceStockContext,
    getConfirmDialog: () => this.confirmDialog,
    resetProductSelection: () => this.productHandling.resetProductSelection(),
    // Équivalent choisi en cas de rupture : ajouté par le circuit ordinaire, avec la quantité demandée.
    ajouterSubstitut: (produit, quantite) => this.productHandling.addProductToSale(produit, quantite),
    operations: {
      createSale: (line: ISalesLine) => this.lifecycleFacade.createDevisSale(line),
      addProduct: (line: ISalesLine) => this.productFacade.onAddProduitDevis(line),
    },
  });
  // ===== Deconditionnement Handling Mixin =====
  private deconditionnementHandling = createDeconditionnementHandling({
    store: this.store,
    productFacade: this.productFacade,
    waitingForForceStockSuccess: this.waitingForForceStockSuccess,
    getConfirmDialog: () => this.confirmDialog,
    resetProductSelection: () => this.productHandling.resetProductSelection(),
    operations: {
      createSale: (line: ISalesLine) => this.lifecycleFacade.createDevisSale(line),
      addProduct: (line: ISalesLine) => this.productFacade.onAddProduitDevis(line),
    },
  });
  // ===== Customer Handling Mixin =====
  private customerHandling = createCustomerHandling({
    customerFacade: this.customerFacade,
    notificationService: this.notificationService,
    modalService: this.modalService,
    config: {
      saleType: 'COMPTANT',
      customerRequired: true,
      customerRequiredMessage: 'Un client est obligatoire pour un devis',
    },
    selectedCustomer: this.store.selectedCustomer,
    customers: this.customers,
    customerListComponent: CustomerSelectionModalComponent,
    customerFormComponent: UninsuredCustomerFormComponent,
    selectCustomerFn: customer => this.store.setSelectedCustomer(customer),
    searchFn: (term, limit) => this.customerService.queryUninsuredCustomers({ search: term, size: limit }).pipe(map(res => res.body || [])),
    smartSearch: true,
    onCustomerSelectedCallback: () => this.focusProductSearch(),
  });
  // ===== Sale Lifecycle Mixin =====
  private lifecycle = createSaleLifecycle({
    store: this.store,
    destroyRef: this.destroyRef,
    productHandling: this.productHandling,
    resetForNewSale: () => this.resetForNewSale(),
    onResumePendingSale: false, // Devis ne gère pas la reprise de ventes en attente
  });
  // ===== Keyboard Shortcuts Mixin =====
  private keyboardShortcutsMixin = createKeyboardShortcuts(
    { saleType: 'COMPTANT', isPresale: () => true }, // Toujours en mode "prévente" pour devis (pas de paiement)
    {
      focusProductSearch: () => this.focusProductSearch(),
      focusQuantity: () => this.productSearchComponent()?.focusProduitControl(),
      focusCustomer: () => this.focaliserRechercheClient(),
      addProduct: () => {
        const product = this.selectedProduct();
        if (product) {
          this.productHandling.onAddQuantity(1);
        }
      },
      clearProduct: () => this.productHandling.resetProductSelection(),
      finalizeSale: () => this.onSaveAsDevis(),
      putOnStandby: () => this.onPutOnHold(),
      cancelSale: () => this.onCancel(),
      openCustomerRecord: () => this.ouvrirFicheClient(),
      openOrdonnances: () => this.ouvrirOrdonnances(),
      focusPayment() {}, // Pas de paiement pour devis
      applyDiscount: () => this.listeProduits()?.ouvrirRemise(),
      saveAsPresale: () => this.onSaveAsDevis(),
    },
  );

  constructor() {
    this.ficheClient.redelivrer$.pipe(takeUntilDestroyed()).subscribe(produit => {
      this.productSearchComponent()?.afficherProduit(produit);
      this.onProductSelected(produit);
    });
    // Initialiser les effects de gestion du forçage de stock via le mixin
    this.forceStockHandling.initializeEffects();
    // Initialiser les effects de déconditionnement (après force-stock)
    this.deconditionnementHandling.initializeEffects();
    this.initializeEffects();
  }

  private initializeEffects(): void {
    this.setupSavingStateEffect();
  }

  /**
   * Effect pour contrôler le spinner selon l'état de sauvegarde
   */
  private setupSavingStateEffect(): void {
    effect(() => {
      const active = this.store.loading() || this.isSaving();
      active ? this.spinner.show('sale-spinner') : this.spinner.hide('sale-spinner');
    });
  }

  /**
   * Méthode publique pour mettre le focus sur la recherche produit
   * Appelée par le composant parent lors du changement de tab
   */
  public focusProductSearch(): void {
    this.productHandling.focusProductSearch();
  }

  /** Ouverture du devis : la recherche client, toujours affichée — un devis exige un client. */
  public focusInitial(): void {
    this.focaliserRechercheClient();
  }

  ngOnInit(): void {
    // Initialiser une vente DEVIS (COMPTANT avec statut DEVIS)
    this.lifecycleFacade.initializeDevisSale();

    // Initialize customer display
    this.customerDisplay.initialize('PHARMA SMART');

    // Initialiser les souscriptions communes via le mixin lifecycle
    this.lifecycle.initializeSubscriptions();
  }

  private focaliserRechercheClient(): void {
    this.planificateurFocus.planifier(() => (this.searchInput()?.nativeElement as HTMLInputElement | undefined)?.focus());
  }

  // ===== Customer Search & Selection =====

  onProductSearchEnter(shouldSave: boolean): void {
    if (!shouldSave) {
      return;
    }

    const currentSale = this.currentSale();

    // Si vente en cours avec des lignes, sauvegarder le devis
    if (currentSale && this.salesLines().length > 0) {
      this.onSaveAsDevis();
    }
  }

  /** Fiche client en panneau, sans quitter la vente ; « Re-délivrer » y présélectionne le produit. */
  protected ouvrirOrdonnances(): void {
    if (!this.ordonnancePanel.ouvrir(this.store.selectedCustomer()?.id)) {
      this.notificationService.warning('Aucun client sélectionné');
    }
  }

  protected ouvrirFicheClient(): void {
    if (!this.ficheClient.ouvrir(this.store.selectedCustomer()?.id)) {
      this.notificationService.warning('Aucun client sélectionné');
    }
  }

  onProductSelected(product: ProduitSearch | null): void {
    this.productHandling.onProductSelected(product);
  }

  onAddQuantity(quantity: number): void {
    this.productHandling.onAddQuantity(quantity);
  }

  onProductScanned(product: ProduitSearch, codeScan?: string): void {
    this.productHandling.onProductScanned(product, codeScan);
  }

  onLineQuantityChanged(data: { line: ISalesLine; newQty: number }): void {
    if (data.line.id) {
      this.productFacade.updateLineQuantitySold(data.line.id, data.newQty);
    }
  }

  onLineQuantityRequestedChanged(data: { line: ISalesLine; newQty: number }): void {
    if (data.line.id) {
      this.productFacade.updateLineQuantityRequested(data.line.id, data.newQty);
    }
  }

  onEquivalentsDemandes(line: ISalesLine): void {
    this.productHandling.proposerEquivalents(line);
  }

  onLineRemoved(line: ISalesLine): void {
    if (line.saleLineId) {
      this.productFacade.removeLine(line.saleLineId);
    }
  }

  onLineSelected(line: ISalesLine): void {
    this.selectedLineId.set(line.id || null);
  }

  onAuthorizationRequired(event: { line: ISalesLine; action: 'delete' }): void {
    const saleId = this.currentSale()?.id;
    const saleType = this.selectedSaleType();
    if (this.authorizationService.canDeleteProduct()) {
      this.productFacade.removeLine(event.line.saleLineId);
    } else {
      this.authorizationService
        .requestDeleteProductAuthorization(saleId, saleType)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(authorized => {
          if (authorized && event.line.saleLineId) {
            this.productFacade.removeLine(event.line.saleLineId);
          }
        });
    }
  }

  onSaveAsDevis(): void {
    const sale = this.currentSale();
    if (!sale) {
      this.notificationService.warning('Aucune vente à enregistrer', 'Vente vide');
      return;
    }
    if (this.salesLines().length === 0) {
      this.notificationService.warning('Ajoutez au moins un produit', 'Vente vide');
      return;
    }
    if (!this.hasCustomer()) {
      this.notificationService.error('Un client est obligatoire pour un devis', 'Client requis');
      return;
    }

    this.paymentFacade
      .saveDevis(sale)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          if (result) {
            this.resetForNewSale();
          }
        },
      });
  }

  onPutOnHold(): void {
    const sale = this.currentSale();
    if (!sale || this.salesLines().length === 0) {
      this.notificationService.error('Ajoutez au moins un produit', 'Vente vide');
      return;
    }

    if (!this.hasCustomer()) {
      this.notificationService.error('Un client est obligatoire', 'Client requis');
      return;
    }

    this.paymentFacade.putOnStandby();
  }

  onCancel(): void {
    // Confirm before canceling
    if (this.salesLines().length > 0) {
      this.confirmDialog.onConfirm(
        () => this.lifecycleFacade.cancelSale(),
        'Annulation du devis',
        'Êtes-vous sûr de vouloir annuler ce devis ?',
      );
    } else {
      this.resetForNewSale();
    }
  }

  // ===== Product Management =====

  handleKeyboardEvent(event: KeyboardEvent): void {
    this.keyboardShortcutsMixin.handleKeyboardEvent(event);
  }

  onRemiseSelected(remise: IRemise): void {
    const currentSale = this.currentSale();
    if (!currentSale) {
      this.notificationService.error('Aucune vente en cours');
      return;
    }

    if (this.authorizationService.canApplyDiscount()) {
      this.productFacade.updateRemise(remise);
    } else {
      this.authorizationService
        .requestDiscountAuthorization(currentSale.id, this.selectedSaleType())
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(authorized => {
          if (authorized) {
            this.productFacade.updateRemise(remise);
          }
        });
    }
  }

  onRemoveRemise(): void {
    const currentSale = this.currentSale();
    if (!currentSale?.remise) {
      return;
    }

    const doRemove = () => {
      this.confirmDialog.onConfirm(
        () => this.productFacade.updateRemise(undefined),
        'Supprimer la remise',
        'Voulez-vous vraiment supprimer la remise appliquée ?',
        undefined,
        () => this.productHandling.focusProductSearch(),
      );
    };

    if (this.authorizationService.canApplyDiscount()) {
      doRemove();
    } else {
      this.authorizationService
        .requestDiscountAuthorization(currentSale.id, this.selectedSaleType())
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(authorized => {
          if (authorized) {
            doRemove();
          }
        });
    }
  }

  protected onSearchCustomer(): void {
    if (!this.search()) {
      return;
    }
    this.customerHandling.searchCustomers(this.search(), 1, 5);
    this.search.set('');
  }

  protected onOpenCustomerList(): void {
    this.customerHandling.openCustomerListModal({ modalDialogClass: 'modal-dialog-70' });
  }

  protected onEditCustomer(): void {
    const customer = this.selectedCustomer();
    if (customer) {
      this.customerHandling.openCustomerFormModal(customer, {
        title: 'MODIFICATION CLIENT',
        modalDialogClass: 'modal-dialog-80',
      });
    }
  }

  protected onAddCustomer(): void {
    this.customerHandling.openCustomerFormModal(null, {
      title: 'NOUVEAU CLIENT',
      modalDialogClass: 'modal-dialog-80',
    });
  }

  /**
   * Réinitialiser pour une nouvelle vente
   */
  private resetForNewSale(): void {
    this.customerDisplay.clear();
    this.initSaleForEditInfo.set(null);
    this.selectedLineId.set(null);
    this.customers.set([]);
    this.store.resetCurrentSale();
    this.switchToComptant.emit();
  }
}
