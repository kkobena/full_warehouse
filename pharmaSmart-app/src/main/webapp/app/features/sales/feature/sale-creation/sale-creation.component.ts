import { RechercheClientComptoirService } from '../../data-access/services/recherche-client-comptoir.service';
import { PackComptoirService } from '../../data-access/services/pack-comptoir.service';
import { PlanificateurFocus } from '../../data-access/services/planificateur-focus.service';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FicheClientPanelService } from '../../data-access/services/fiche-client-panel.service';
import { OrdonnancePanelService } from '../../data-access/services/ordonnance-panel.service';
import { take } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { NgxSpinnerModule, NgxSpinnerService } from 'ngx-spinner';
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
import { PaymentCompleteEvent, PaymentModeComponent } from '../../ui/payment-mode/payment-mode.component';

import { CashRegisterFormComponent } from '../../../../entities/cash-register/user-cash-register/cash-register-form/cash-register-form.component';
import { showCommonModal } from '../../../../shared/dialog/show-common-modal';
import { SalesStore } from '../../data-access/store/sales.store';
import { SaleLifecycleFacade } from '../../data-access/facades/sale-lifecycle.facade';
import { SaleProductFacade } from '../../data-access/facades/sale-product.facade';
import { SaleCustomerFacade } from '../../data-access/facades/sale-customer.facade';
import { SalePaymentFacade } from '../../data-access/facades/sale-payment.facade';
import { AuthorizationService } from '../../data-access/services/authorization.service';
import { CustomerDisplayService } from '../../data-access/services/customer-display.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { ICustomer, IRemise, ISalesLine, ProduitSearch } from '../../../../shared/model';
import {
  createDeconditionnementHandling,
  createForceStockHandling,
  createKeyboardShortcuts,
  createPaymentHandling,
  createProductHandling,
  createSaleLifecycle,
} from '../../shared/mixins';
import { SaleForEditInfo } from '../../../../shared/model/sales.model';
import { SaleTabHost } from '../../shared/sale-tab-host';

/**
 * Composant Container : Création de vente (Comptant)
 *
 * Responsabilités :
 * - Orchestrer les composants UI
 * - Gérer la logique métier via le store et les sous-façades (cycle, produits, client, paiement)
 * - Gérer la navigation et les erreurs
 * - Gérer les raccourcis clavier
 *
 * Architecture : Container/Presentation pattern
 */
@Component({
  selector: 'app-sale-creation',
  templateUrl: './sale-creation.component.html',
  styleUrls: ['./sale-creation.component.scss'],
  host: {
    '(window:keydown)': 'handleKeyboardEvent($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    ProductSearchSectionComponent,
    QuickProductsGridComponent,
    ProductListComponent,
    SaleSummaryComponent,
    SaleActionsComponent,
    PaymentModeComponent,
    NgxSpinnerModule,
  ],
})
export class SaleCreationComponent implements OnInit, SaleTabHost {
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
  paymentMode = viewChild<PaymentModeComponent>('paymentMode');
  initSaleForEditInfo = model<SaleForEditInfo>(null);
  cashRegisterOpened = output();
  // Modal and responsive state
  readonly isCashRegisterOpen = input(false);
  readonly isSmallScreen = input(false);
  readonly isPresale = input(false);
  remises = input<IRemise[]>([]);
  showStock = input(false);
  // Local UI state
  customers = signal<ICustomer[]>([]);
  selectedLineId = signal<number | null>(null);
  selectedSaleType = signal<SaleType>('COMPTANT');
  isDiffere = signal<boolean>(false); // Signal local pour forcer la détection de changement
  // Monnaie calculée en temps réel depuis le composant payment-mode
  currentChange = computed(() => {
    const change = this.paymentMode()?.changeAmount() || 0;
    return change > 0 ? change : null;
  });
  canEditPrice = signal<boolean>(false);
  // Force Stock state signals
  waitingForForceStockSuccess = signal<boolean>(false);
  forceStockContext = signal<'addProduct' | 'editCell' | null>(null);
  // UI state for sidebar and pending sales
  // Services
  protected readonly store = inject(SalesStore);
  private readonly lifecycleFacade = inject(SaleLifecycleFacade);
  private readonly productFacade = inject(SaleProductFacade);
  private readonly customerFacade = inject(SaleCustomerFacade);
  private readonly paymentFacade = inject(SalePaymentFacade);
  // State depuis le store (signals computed)
  currentSale = this.store.currentSale;
  salesLines = this.store.salesLines;
  selectedProduct = this.store.selectedProduct;
  canSave = this.store.canSave;
  isSaving = this.store.isSaving;
  protected readonly lignesEnCours = this.store.lignesEnCours;
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly rechercheClient = inject(RechercheClientComptoirService);
  private authorizationService = inject(AuthorizationService);
  private notificationService = inject(NotificationService);
  private readonly packComptoir = inject(PackComptoirService);
  private readonly planificateurFocus = inject(PlanificateurFocus);
  private readonly ficheClient = inject(FicheClientPanelService);
  private readonly ordonnancePanel = inject(OrdonnancePanelService);
  private customerDisplay = inject(CustomerDisplayService);
  private modalService = inject(NgbModal);
  private destroyRef = inject(DestroyRef);
  private spinner = inject(NgxSpinnerService);
  // Événement de paiement en attente (pour flux avoir avec sélection client)
  private pendingPaymentEvent = signal<PaymentCompleteEvent | null>(null);
  // Flag pour éviter de réafficher le dialogue avoir après confirmation
  private avoirConfirmed = signal<boolean>(false);
  // ===== Product Handling Mixin =====
  private productHandling = createProductHandling({
    store: this.store,
    productFacade: this.productFacade,
    customerDisplay: this.customerDisplay,
    notificationService: this.notificationService,
    host: this,
    config: {
      requiresCustomer: false, // Client optionnel pour vente comptant
      saleType: 'COMPTANT',
    },
    selectedProduct: this.store.selectedProduct,
    currentSale: this.store.currentSale,
    createSale: (line: ISalesLine) => this.lifecycleFacade.initializeComptantSale(line),
    addProduct: (line: ISalesLine) => this.productFacade.onAddProduit(line),
  });
  // Computed pour convertir l'input isCashRegisterOpen en Signal<boolean>
  private isCashRegisterOpenSignal = computed(() => (this.isCashRegisterOpen() ?? false) || this.caisseOuverteIci());
  /**
   * Vrai dès que le formulaire de caisse ouvert depuis cet onglet a réussi (lot 10). Le parent relit
   * l'état de la caisse par HTTP : en attendre la réponse — autrefois par un délai de 100 ms —
   * pouvait rouvrir le formulaire sur un poste lent.
   */
  private readonly caisseOuverteIci = signal(false);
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
      createSale: (line: ISalesLine) => this.lifecycleFacade.createComptantSale(line),
      addProduct: (line: ISalesLine) => this.productFacade.onAddProduit(line),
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
      createSale: (line: ISalesLine) => this.lifecycleFacade.createComptantSale(line),
      addProduct: (line: ISalesLine) => this.productFacade.onAddProduit(line),
    },
  });
  // ===== Keyboard Shortcuts Mixin =====
  private keyboardShortcuts = createKeyboardShortcuts(
    { saleType: 'COMPTANT', isPresale: () => this.isPresale() },
    {
      focusProductSearch: () => this.productHandling.focusProductSearch(),
      focusQuantity: () => this.productSearchComponent()?.focusProduitControl(),
      // Le panneau client est dans l'en-tête (sales-home) : on lui transmet la demande.
      focusCustomer: () => this.rechercheClient.ouvrir(),
      addProduct: () => {
        const product = this.selectedProduct();
        if (product) {
          this.productFacade.addProductToSale(product, 1);
        }
      },
      clearProduct: () => this.productHandling.resetProductSelection(),
      finalizeSale: () => this.onSave(),
      putOnStandby: () => this.onPutOnHold(),
      cancelSale: () => this.onCancel(),
      openCustomerRecord: () => this.ouvrirFicheClient(),
      openOrdonnances: () => this.ouvrirOrdonnances(),
      focusPayment: () => this.paymentMode()?.focusFirstMode(),
      applyDiscount: () => this.listeProduits()?.ouvrirRemise(),
      printReceipt: () => this.onPrint(),
      saveAsPresale: () => this.onSaveAsPresale(true),
      savePresale: () => this.onSaveAsPresale(false),
    },
  );
  // ===== Payment Handling Mixin =====
  private paymentHandling = createPaymentHandling({
    paymentFacade: this.paymentFacade,
    notificationService: this.notificationService,
    customerDisplay: this.customerDisplay,
    config: {
      saleType: 'COMPTANT',
      toleranceThreshold: 5, // Seuil de tolérance pour le reste à payer
      allowDiffere: true,
    },
    currentSale: this.store.currentSale,
    canSave: this.canSave,
    isCashRegisterOpen: this.isCashRegisterOpenSignal,
    getPaymentModeComponent: () => {
      const comp = this.paymentMode();
      if (!comp) {
        return undefined;
      }
      // Adapter le type pour le mixin
      return {
        selectedModes: () =>
          comp.selectedModes().map(m => ({
            mode: m.mode,
            amount: m.amount ?? 0,
            amountEntered: m.amountEntered,
          })),
        totalPaid: () => comp.totalPaid(),
        changeAmount: () => comp.changeAmount(),
        changeExact: () => comp.changeExact(),
        focusFirstMode: () => comp.focusFirstMode(),
        validate: () => comp.validate(),
      };
    },
    openCashRegister: () => this.openCashRegister(),
    resetForNewSale: () => this.resetForNewSale(),
    showConfirmDialog: (onConfirm, title, message, onCancel) =>
      this.confirmDialog.onConfirm(onConfirm, title, message, undefined, onCancel),
    onDiffereConfirmed: () => this.handleDiffereConfirmed(),
  });
  // ===== Sale Lifecycle Mixin =====
  private lifecycle = createSaleLifecycle({
    store: this.store,
    destroyRef: this.destroyRef,
    productHandling: this.productHandling,
    resetForNewSale: () => this.resetForNewSale(),
  });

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

  /**
   * Méthode publique pour mettre le focus sur la recherche produit
   * Appelée par le composant parent lors du changement de tab
   */
  public focusProductSearch(): void {
    this.productHandling.focusProductSearch();
  }

  /** Ouverture de l'onglet comptant : la recherche produit. */
  public focusInitial(): void {
    this.focusProductSearch();
  }

  ngOnInit(): void {
    // Initialize customer display
    this.customerDisplay.initialize('PHARMA SMART');

    // Initialiser les souscriptions communes via le mixin lifecycle
    this.lifecycle.initializeSubscriptions();

    // Souscription spécifique: suppression du client (uniquement vente comptant)
    this.store.customerRemovedSuccess$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.productHandling.focusProductSearch();
    });

    // Vérifier si l'utilisateur peut modifier les prix
    this.canEditPrice.set(this.authorizationService.canModifyPrice());
  }

  /**
   * Délègue au mixin productHandling
   * Focus automatique sur quantité après sélection
   */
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

  /**
   * Délègue au mixin productHandling
   * Gère l'ajout de quantité depuis le composant QuantiteProdutSaisieComponent
   */
  onAddQuantity(quantity: number): void {
    this.productHandling.onAddQuantity(quantity);
  }

  // ===== Handlers pour ProductSearchComponent =====

  /**
   * Délègue au mixin productHandling
   * Gère le scan d'un code-barres
   */
  onProductScanned(product: ProduitSearch, codeScan?: string): void {
    this.productHandling.onProductScanned(product, codeScan);
  }

  /** Scanné dans le champ produit sans désigner d'article : si c'est un pack, ses articles s'ajoutent. */
  onCodeInconnu(code: string): void {
    if (this.isPresale()) {
      return;
    }
    this.packComptoir.chercher(code).subscribe(pack => {
      if (pack) {
        this.productSearchComponent()?.reset();
        this.packComptoir.ajouter(pack, (produit, quantite) => this.ajouterArticleDePack(produit, quantite));
      }
    });
  }

  /** Un article d'un pack scanné, à sa quantité dans le pack : le circuit ordinaire, contrôles compris. */
  ajouterArticleDePack(product: ProduitSearch, quantite: number): void {
    this.productHandling.addProductToSale(product, quantite);
  }

  /**
   *  Gestion Enter dans champ produit vide
   * Si vente en cours → ouvre modal paiement avec focus sur CASH
   * Si montant = 0 → sauvegarde directe
   */
  onProductSearchEnter(shouldSave: boolean): void {
    if (!shouldSave) {
      return;
    }

    const currentSale = this.currentSale();

    // Si vente en cours avec des lignes
    if (currentSale && currentSale.salesLines && currentSale.salesLines.length > 0) {
      // Pré-vente : rien à encaisser, Entrée enregistre la pré-vente après confirmation.
      if (this.isPresale()) {
        this.confirmDialog.onConfirm(
          () => this.onSaveAsPresale(false),
          'Finaliser la pré-vente',
          'Voulez-vous enregistrer la pré-vente ?',
          null,
          () => this.productSearchComponent()?.getFocus(),
        );
        return;
      }
      const total = currentSale.salesAmount || 0;
      this.customerDisplay.updateDisplayForTotal(total);
      this.paymentMode()?.focusFirstMode();
    }
  }

  onLineQuantityChanged(data: { line: ISalesLine; newQty: number }): void {
    if (data.line.id) {
      this.productFacade.updateLineQuantitySold(data.line.id, data.newQty);
    }
    // Focus géré via souscription à lineUpdatedSuccess$
  }

  onLineQuantityRequestedChanged(data: { line: ISalesLine; newQty: number }): void {
    if (data.line.id) {
      this.productFacade.updateLineQuantityRequested(data.line.id, data.newQty);
    }
    // Focus géré via souscription à lineUpdatedSuccess$
  }

  // ===== Handlers pour ProductListComponent =====

  onEquivalentsDemandes(line: ISalesLine): void {
    this.productHandling.proposerEquivalents(line);
  }

  onLineRemoved(line: ISalesLine): void {
    if (line.saleLineId) {
      this.productFacade.removeLine(line.saleLineId);
    }
    // Focus géré via souscription à lineRemovedSuccess$
  }

  onAuthorizationRequired(event: { line: ISalesLine; action: 'delete' }): void {
    const saleId = this.currentSale()?.id;
    const saleType = this.selectedSaleType();

    if (event.action === 'delete') {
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
  }

  onLineSelected(line: ISalesLine): void {
    this.selectedLineId.set(line.id || null);
  }

  onLinePriceChanged(data: { line: ISalesLine; newPrice: number }): void {
    if (data.line.id) {
      this.productFacade.updateLinePrice(data.line.id, data.newPrice);
    }
    // Focus géré via souscription à lineUpdatedSuccess$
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

  // ===== Handlers pour remise globale (depuis ProductListComponent caption) =====

  /**
   * Appelé par le bouton Save
   * Construit l'événement de paiement et délègue à la validation commune
   */
  /**
   * Message d'un contrôle de règlement refusé — référence bancaire manquante, commentaire de
   * différé vide. Sans cette liaison, le refus était SILENCIEUX : le bouton ne faisait rien,
   * et l'utilisateur cliquait à nouveau.
   */
  onPaymentError(error: string): void {
    this.notificationService.error('Erreur', error);
  }

  onSave(): void {
    // Construire l'événement de paiement depuis le composant payment-mode
    const event = this.paymentHandling.buildPaymentEvent();
    if (event) {
      this.validateAndProcessPayment(event);
    }
  }

  // ===== Handlers pour SaleActionsComponent =====

  /**
   * Appelé quand l'utilisateur valide le paiement depuis le composant payment-mode (Enter dans input)
   * Délègue à la validation commune
   */
  onPaymentComplete(event: PaymentCompleteEvent): void {
    this.validateAndProcessPayment(event);
  }

  finalizeSale(): void {
    const sale = this.store.currentSale();
    if (!sale) {
      return;
    }

    // Vérifier si la caisse est ouverte
    if (!this.isCashRegisterOpenSignal()) {
      this.openCashRegister();
      return;
    }

    // Vérifier si avoir (livraison partielle) sans client
    const isAvoir = this.store.isAvoir();
    const hasCustomer = this.store.hasCustomer();

    if (isAvoir && !hasCustomer) {
      // Ouvrir le modal de sélection client pour l'avoir
      // Si c'est aussi un différé, c'est déjà marqué dans currentSale.differe
      this.openCustomerModal(false); // false = pour avoir (pas initialement différé)
      return;
    }

    // Sauvegarder la vente (utiliser saveSale, pas createComptantSale)
    this.paymentFacade
      .saveSale()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          if (result) {
            // Clear customer display after sale
            this.customerDisplay.clear();
            // Réinitialiser pour nouvelle vente après sauvegarde
            this.resetForNewSale();
          }
        },
        error() {
          // L'erreur est déjà gérée par le facade
        },
      });
  }

  onSaveAndPrint(): void {
    const sale = this.store.currentSale();
    if (!sale || !this.canSave()) {
      this.notificationService.warning('Vente invalide', "Veuillez ajouter au moins un produit avant d'enregistrer la vente");
      return;
    }

    // Activer l'impression automatique après la sauvegarde
    this.store.setPrintReceipt(true);

    // Sauvegarder (l'impression sera déclenchée après succès)
    this.paymentFacade
      .saveSale()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          if (result?.saleId) {
            this.paymentFacade.printReceipt(result.saleId);
            this.resetForNewSale();
          }
        },
        error() {
          // L'erreur est déjà gérée par le facade
        },
      });
  }

  onPrint(): void {
    const sale = this.currentSale();
    if (sale?.saleId) {
      this.paymentFacade.printCurrentSale();
    } else {
      this.notificationService.warning('Impression impossible', 'La vente doit être enregistrée avant impression');
    }
  }

  onCancel(): void {
    const hasLines = this.salesLines().length > 0;

    if (hasLines) {
      // Si la vente a des lignes, demander confirmation
      this.confirmDialog.onConfirm(
        () => {
          this.lifecycleFacade.cancelSale(); // Reset géré via souscription à cancelSaleSuccess$
        },
        'Annulation de la vente',
        'Voulez-vous vraiment annuler cette vente ? Toutes les données seront perdues.',
      );
    } else {
      // Si pas de lignes, juste reset l'UI (pas besoin de cancelSale)
      this.resetForNewSale();
    }
  }

  /**
   * Sauvegarde la vente après confirmation de vente différée
   * Cette méthode ne repasse pas par processPaymentValidation pour éviter la boucle
   */
  onPutOnHold(): void {
    const sale = this.currentSale();
    if (!sale || this.salesLines().length === 0) {
      this.notificationService.warning('Vente vide', 'Ajoutez au moins un produit avant de mettre en attente');
      return;
    }

    // Mettre la vente en attente via le facade
    // Le composant s'abonne déjà à standbySuccess$ dans ngOnInit
    this.paymentFacade.putOnStandby();
  }

  onSaveAsPresale(transform = true): void {
    const sale = this.currentSale();
    if (!sale) {
      this.notificationService.warning('Aucune vente à enregistrer', 'Vente vide');
      return;
    }
    if (this.salesLines().length === 0) {
      this.notificationService.warning('Ajoutez au moins un produit', 'Vente vide');
      return;
    }

    const isAvoir = this.store.isAvoir();
    const hasCustomer = this.store.hasCustomer();

    if (isAvoir && !this.avoirConfirmed()) {
      this.confirmDialog.onConfirm(
        () => {
          this.avoirConfirmed.set(true);
          if (!hasCustomer) {
            this.openCustomerModalForPresale();
          } else {
            this.doFinalizePresale(transform);
          }
        },
        'Avoir détecté',
        'Cette vente sera enregistrée comme AVOIR (quantité demandée ≠ quantité servie). Confirmer ?',
      );
    } else {
      this.doFinalizePresale(transform);
    }
  }

  handleKeyboardEvent(event: KeyboardEvent): void {
    this.keyboardShortcuts.handleKeyboardEvent(event);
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
   * Méthode unifiée pour la validation et le traitement du paiement
   * Gère le flux avoir avec vérification client, puis délègue au mixin paymentHandling
   * Utilisée par onSave() et onPaymentComplete() pour avoir le même comportement
   */
  private validateAndProcessPayment(event: PaymentCompleteEvent): void {
    // Vérifier si la vente peut être sauvegardée
    if (!this.paymentHandling.validateSaleForSave()) {
      return;
    }

    const isAvoir = this.store.isAvoir();
    const hasCustomer = this.store.hasCustomer();

    // Si c'est un avoir ET pas encore confirmé, afficher un dialogue de confirmation
    if (isAvoir && !this.avoirConfirmed()) {
      this.confirmDialog.onConfirm(
        () => {
          // Marquer l'avoir comme confirmé pour ne plus afficher le dialogue
          this.avoirConfirmed.set(true);

          // Après confirmation avoir, vérifier si client associé
          if (!hasCustomer) {
            // Stocker l'événement de paiement pour le récupérer après sélection client
            this.pendingPaymentEvent.set(event);
            // Ouvrir modal sélection client pour avoir
            this.openCustomerModal(false);
          } else {
            this.paymentHandling.processPayment(event);
          }
        },
        'Avoir détecté',
        'Cette vente sera enregistrée comme AVOIR (quantité demandée ≠ quantité servie). Confirmer ?',
      );
    } else {
      // Avoir déjà confirmé ou pas un avoir → traiter directement
      this.paymentHandling.processPayment(event);
    }
  }

  /**
   * Callback appelé par le mixin quand une vente différée est confirmée
   * Gère la sélection client si nécessaire
   */
  private handleDiffereConfirmed(): void {
    const currentSale = this.store.currentSale();
    if (!currentSale) {
      return;
    }

    // Vérifier si un client est déjà associé
    if (!currentSale.customerId) {
      // Pas de client → Ouvrir modal sélection client
      this.openCustomerModal(true); // true = pour différé
    } else {
      // Client déjà présent, marquer directement en différé
      currentSale.differe = true;
      this.isDiffere.set(true); // Mettre à jour le signal pour afficher le champ commentaire
    }
  }

  // ===== Gestion des ventes en attente =====

  /**
   * Méthode unifiée pour les avoirs ET les ventes différées
   * @param isForDiffere - true si c'est pour une vente différée, false si c'est pour un avoir
   */
  private openCustomerModal(isForDiffere: boolean): void {
    const currentSale = this.store.currentSale();
    const isAvoir = this.store.isAvoir();

    // Déterminer le titre du modal selon le contexte
    let modalTitle = 'SÉLECTION CLIENT';
    if (isAvoir && currentSale?.differe) {
      modalTitle += ' - Avoir avec règlement différé';
    } else if (isAvoir) {
      modalTitle += ' - Avoir (livraison partielle)';
    } else if (isForDiffere) {
      modalTitle += ' - Vente différée';
    }

    const modalRef = this.modalService.open(CustomerSelectionModalComponent, {
      size: 'xl',
      backdrop: 'static',
      centered: true,
    });
    modalRef.componentInstance.modalTitle = modalTitle;

    modalRef.result.then(
      (customer: ICustomer) => {
        if (customer && customer.id) {
          // Assigner le customerId immédiatement sur la vente (évite race condition avec API async)
          if (currentSale) {
            currentSale.customerId = customer.id;

            // Si c'est pour un différé, marquer comme différé
            if (isForDiffere) {
              currentSale.differe = true;
              this.isDiffere.set(true);
            }
          }

          // Pour avoir sans différé → Attendre que le client soit vraiment associé avant de finaliser
          // Sinon l'appel API de setCustomer n'est pas terminé quand finalizeSale() est appelé
          if (isAvoir && !currentSale?.differe) {
            // S'abonner au succès de l'association client AVANT d'appeler setCustomer
            this.store.customerSetSuccess$.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
              // Après association client réussie, continuer avec le paiement
              // Utiliser l'événement de paiement en attente si disponible (évite de reconstruire et re-montrer des dialogs)
              const pendingEvent = this.pendingPaymentEvent();
              if (pendingEvent) {
                this.pendingPaymentEvent.set(null);
                this.paymentHandling.processPayment(pendingEvent);
              } else {
                // Sinon construire un nouvel événement (cas du bouton Save)
                this.paymentHandling.onSave();
              }
            });
          }

          // Synchroniser avec la facade (appel API asynchrone)
          this.customerFacade.setCustomer(customer);

          // Si différé → Focus sur commentaire (pas besoin d'attendre customerSetSuccess)
          if (currentSale?.differe) {
            this.paymentMode()?.focusCommentInput();
          }
        } else {
          const message = isAvoir
            ? 'Un client est obligatoire pour un avoir (livraison partielle)'
            : 'Un client est obligatoire pour une vente différée';
          this.notificationService.warning(message, 'Client requis');
        }
      },
      () => {
        // Modal fermé sans sélection
        const message = isAvoir
          ? 'Un client est obligatoire pour un avoir (livraison partielle)'
          : 'Un client est obligatoire pour une vente différée';
        this.notificationService.warning(message, 'Vente annulée');
      },
    );
  }

  /**
   * Ouvre le modal de sélection client pour le flux avoir en mode prévente
   * Après sélection, attend l'association client puis finalise la prévente
   */
  private openCustomerModalForPresale(): void {
    const currentSale = this.store.currentSale();

    const modalRef = this.modalService.open(CustomerSelectionModalComponent, {
      size: 'xl',
      backdrop: 'static',
      centered: true,
    });
    modalRef.componentInstance.modalTitle = 'SÉLECTION CLIENT - Avoir (livraison partielle)';

    modalRef.result.then(
      (customer: ICustomer) => {
        if (customer && customer.id) {
          if (currentSale) {
            currentSale.customerId = customer.id;
          }
          this.store.customerSetSuccess$.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
            this.doFinalizePresale();
          });
          this.customerFacade.setCustomer(customer);
        } else {
          this.notificationService.warning('Client requis', 'Un client est obligatoire pour un avoir (livraison partielle)');
        }
      },
      () => {
        this.notificationService.warning('Vente annulée', 'Un client est obligatoire pour un avoir (livraison partielle)');
      },
    );
  }

  private doFinalizePresale(transform = true): void {
    const sale = this.currentSale();
    if (!sale) {
      return;
    }

    this.paymentFacade
      .finalizePresale(sale, transform)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: result => {
          if (result) {
            this.resetForNewSale();
          }
        },
      });
  }

  /**
   * Réinitialiser pour une nouvelle vente
   * Appelé après sauvegarde ou annulation pour rester sur l'écran de vente
   * NOTE: Ne PAS appeler cancelSale() ici car:
   * - Après sauvegarde: la vente est déjà reset par saveSale()
   * - Après annulation: cancelSale() doit être appelé AVANT resetForNewSale()
   */
  private resetForNewSale(): void {
    // Reset UI uniquement
    this.customerDisplay.clear();
    this.store.resetCurrentSale();
    this.initSaleForEditInfo.set(null);
    this.customers.set([]);
    this.selectedLineId.set(null);
    this.isDiffere.set(false); // Reset signal vente différée
    this.avoirConfirmed.set(false); // Reset flag confirmation avoir
    this.pendingPaymentEvent.set(null); // Reset événement de paiement en attente
    // Reset le state du facade (sans appeler cancelSale)

    // Reset product search component
    this.planificateurFocus.planifier(() => {
      this.productSearchComponent()?.reset();
      this.productSearchComponent()?.getFocus();
    });
  }

  // ===== Gestion du vendeur =====

  /**
   * Ouvre le modal de formulaire de caisse
   * Utilisé pour enregistrer le montant en caisse avant de finaliser la vente
   */
  private openCashRegister(): void {
    showCommonModal(this.modalService, CashRegisterFormComponent, {}, (resp: boolean) => {
      if (resp) {
        this.caisseOuverteIci.set(true);
        // Notifier le parent que la caisse est maintenant ouverte
        this.cashRegisterOpened.emit();
        // Reprendre la finalisation : la caisse est ouverte, sans attendre la relecture du parent.
        this.finalizeSale();
      }
    });
  }
}
