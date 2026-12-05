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
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { NgxSpinnerModule, NgxSpinnerService } from 'ngx-spinner';
import { NgbConfirmDialogService } from '../../../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import {
  AssuredCustomerListModalComponent,
  AyantDroitListModalComponent,
  InsuranceDataBarComponent,
  ProductListComponent,
  ProductSearchSectionComponent,
  SaleActionsComponent,
  SaleSummaryComponent,
  SaleType,
  ThirdPartyAmount,
} from '../../ui';
import { AssureFormStepComponent } from '../../../../entities/customer/assure-form-step/assure-form-step.component';
import { FormAyantDroitComponent } from '../../../../entities/customer/form-ayant-droit/form-ayant-droit.component';
import { AddComplementaireComponent } from '../../ui/add-complementaire/add-complementaire.component';
import { showCommonModal } from '../../../../shared/dialog/show-common-modal';
import { PaymentCompleteEvent, PaymentModeComponent } from '../../ui/payment-mode/payment-mode.component';
import { SalesStore } from '../../data-access/store/sales.store';
import { SaleLifecycleFacade } from '../../data-access/facades/sale-lifecycle.facade';
import { SaleProductFacade } from '../../data-access/facades/sale-product.facade';
import { SaleCustomerFacade } from '../../data-access/facades/sale-customer.facade';
import { SalePaymentFacade } from '../../data-access/facades/sale-payment.facade';
import { CustomerSearchService } from '../../data-access/services/customer-search.service';
import { AuthorizationService } from '../../data-access/services/authorization.service';
import { CustomerDisplayService } from '../../data-access/services/customer-display.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { IClientTiersPayant, ICustomer, IRemise, ISalesLine, ProduitSearch } from '../../../../shared/model';
import { CashRegisterFormComponent } from '../../../../entities/cash-register/user-cash-register/cash-register-form/cash-register-form.component';
import {
  createCustomerHandling,
  createDeconditionnementHandling,
  createForceStockHandling,
  createKeyboardShortcuts,
  createPaymentHandling,
  createProductHandling,
  createSaleLifecycle,
} from '../../shared/mixins';
import { SaleForEditInfo } from '../../../../shared/model/sales.model';
import { IThirdPartySaleLine } from '../../../../shared/model/third-party-sale-line';
import { SaleTabHost } from '../../shared/sale-tab-host';
import { PlanificateurFocus } from '../../data-access/services/planificateur-focus.service';

/**
 * Composant Container : Création de vente ASSURANCE
 *
 * Responsabilités :
 * - Orchestrer les composants UI pour les ventes ASSURANCE
 * - Gérer la logique métier via le store et les sous-façades (cycle, produits, client, paiement)
 * - Gérer les tiers payants (part assurée/part client)
 * - CLIENT OBLIGATOIRE dès le départ
 * - Gérer la navigation et les erreurs
 *
 * Architecture : Container/Presentation pattern
 */
@Component({
  selector: 'app-sale-assurance',
  templateUrl: './sale-assurance.component.html',
  styleUrls: ['./sale-assurance.component.scss'],
  host: {
    '(window:keydown)': 'handleKeyboardEvent($event)',
  },
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    ProductSearchSectionComponent,
    ProductListComponent,
    SaleSummaryComponent,
    SaleActionsComponent,
    PaymentModeComponent,
    InsuranceDataBarComponent,
    NgxSpinnerModule,
  ],
})
export class SaleAssuranceComponent implements OnInit, SaleTabHost {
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
  insuranceDataBar = viewChild<InsuranceDataBarComponent>('insuranceDataBar');
  paymentModeComponent = viewChild<PaymentModeComponent>('paymentMode');
  selectedSaleType = signal<SaleType>('ASSURANCE');
  // Inputs
  readonly isSmallScreen = input(false);
  readonly isCashRegisterOpen = input(false);
  readonly remises = input<IRemise[]>([]);
  readonly isPresale = input(false);
  initSaleForEditInfo = model<SaleForEditInfo>(null);
  showStock = input(false);
  // Outputs
  switchToComptant = output();
  /** La caisse vient d'être ouverte depuis cet onglet : le parent relit son état (lot 10). */
  cashRegisterOpened = output();
  selectedLineId = signal<number | null>(null);

  // Modal and responsive state
  customers = signal<ICustomer[]>([]);
  isDiffere = signal<boolean>(false);
  // Force Stock state signals
  waitingForForceStockSuccess = signal<boolean>(false);
  forceStockContext = signal<'addProduct' | 'editCell' | null>(null);
  // Monnaie calculée en temps réel depuis le composant payment-mode
  currentChange = computed(() => {
    const change = this.paymentModeComponent()?.changeAmount() || 0;
    return change > 0 ? change : null;
  });
  // Computed pour savoir si la vente peut être sauvegardée (spécifique ASSURANCE)
  canSave = computed(() => {
    const sale = this.currentSale();
    const lines = this.salesLines();
    const customer = this.selectedCustomer();
    const tiersPayants = sale?.tiersPayants || [];
    return !!sale && lines.length > 0 && !!customer && tiersPayants.length > 0 && !this.isSaving();
  });
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  // Services
  protected readonly store = inject(SalesStore);
  private readonly lifecycleFacade = inject(SaleLifecycleFacade);
  private readonly productFacade = inject(SaleProductFacade);
  private readonly customerFacade = inject(SaleCustomerFacade);
  private readonly paymentFacade = inject(SalePaymentFacade);
  // State depuis le store (signals computed)
  currentSale = this.store.currentSale;
  thirdPartyDetails = computed(() => {
    const sale = this.currentSale();
    const items = sale?.thirdPartySaleLines || [];
    return items?.length > 1
      ? items.map((item: IThirdPartySaleLine): ThirdPartyAmount => ({
          name: item.name || '',
          id: item.id,
          amount: item.montant || 0,
        }))
      : null;
  });
  selectedCustomer = this.store.selectedCustomer;
  selectedAyantDroit = this.store.selectedAyantDroit;
  selectedProduct = this.store.selectedProduct;
  salesLines = this.store.salesLines;
  canSaveSale = this.store.canSave;
  hasCustomer = this.store.hasCustomer;
  isAvoir = this.store.isAvoir;
  isSaving = this.store.isSaving;
  protected readonly lignesEnCours = this.store.lignesEnCours;
  private customerSearchService = inject(CustomerSearchService);
  private authorizationService = inject(AuthorizationService);
  private notificationService = inject(NotificationService);
  private readonly ficheClient = inject(FicheClientPanelService);
  private readonly ordonnancePanel = inject(OrdonnancePanelService);
  private customerDisplay = inject(CustomerDisplayService);
  private modalService = inject(NgbModal);
  private destroyRef = inject(DestroyRef);
  private spinner = inject(NgxSpinnerService);
  private readonly planificateurFocus = inject(PlanificateurFocus);
  // Computed pour convertir l'input isCashRegisterOpen en Signal<boolean>
  private isCashRegisterOpenSignal = computed(() => (this.isCashRegisterOpen() ?? false) || this.caisseOuverteIci());
  /**
   * Vrai dès que le formulaire de caisse ouvert depuis cet onglet a réussi (lot 10). Le parent relit
   * l'état de la caisse par HTTP : en attendre la réponse — autrefois par un délai de 100 ms —
   * pouvait rouvrir le formulaire sur un poste lent.
   */
  private readonly caisseOuverteIci = signal(false);
  // ===== Product Handling Mixin =====
  private productHandling = createProductHandling({
    store: this.store,
    productFacade: this.productFacade,
    customerDisplay: this.customerDisplay,
    notificationService: this.notificationService,
    host: this,
    config: {
      requiresCustomer: true,
      customerRequiredMessage: "Veuillez sélectionner un client assuré avant d'ajouter des produits",
      saleType: 'ASSURANCE',
    },
    selectedProduct: this.store.selectedProduct,
    currentSale: this.store.currentSale,
    hasCustomer: this.hasCustomer,
    createSale: (line: ISalesLine) => this.lifecycleFacade.createAssuranceSale(line),
    addProduct: (line: ISalesLine) => this.productFacade.onAddProduitCarnet(line),
  });

  // ===== Force Stock Handling Mixin =====
  private forceStockHandling = createForceStockHandling({
    store: this.store,
    lifecycleFacade: this.lifecycleFacade,
    productFacade: this.productFacade,
    authorizationService: this.authorizationService,
    config: { saleType: 'ASSURANCE' },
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
      createSale: (line: ISalesLine) => this.lifecycleFacade.createAssuranceSale(line),
      addProduct: (line: ISalesLine) => this.productFacade.onAddProduitCarnet(line),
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
      createSale: (line: ISalesLine) => this.lifecycleFacade.createAssuranceSale(line),
      addProduct: (line: ISalesLine) => this.productFacade.onAddProduitCarnet(line),
    },
  });

  // ===== Payment Handling Mixin =====
  private paymentHandling = createPaymentHandling({
    paymentFacade: this.paymentFacade,
    notificationService: this.notificationService,
    customerDisplay: this.customerDisplay,
    config: {
      saleType: 'ASSURANCE',
      toleranceThreshold: 5, // Seuil de 5 FCFA pour CARNET
      allowDiffere: true,
    },
    currentSale: this.store.currentSale,
    canSave: this.canSave,
    isCashRegisterOpen: this.isCashRegisterOpenSignal,
    getPaymentModeComponent: () => {
      const comp = this.paymentModeComponent();
      if (!comp) {
        return undefined;
      }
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

    onPaymentSuccess() {},
    // Fonction de sauvegarde personnalisée pour ASSURANCE
    customSaveSale: payments => this.paymentFacade.saveAssuranceSale(payments),
    onDiffereConfirmed: () => this.handleDiffereConfirmed(),
  });

  // ===== Customer Handling Mixin =====
  private customerHandling = createCustomerHandling({
    customerFacade: this.customerFacade,
    customerSearchService: this.customerSearchService,
    notificationService: this.notificationService,
    modalService: this.modalService,
    config: {
      saleType: 'ASSURANCE',
      customerRequired: true, // Client obligatoire pour vente assurance
      customerRequiredMessage: 'Un client assuré est obligatoire pour une vente ASSURANCE',
    },
    selectedCustomer: this.store.selectedCustomer,
    customers: this.customers,
    customerListComponent: AssuredCustomerListModalComponent,
    customerFormComponent: AssureFormStepComponent,
    onCustomerSelectedCallback: customer => {
      // Créer la vente si elle n'existe pas
      const currentSale = this.currentSale();
      if (!currentSale?.saleId) {
        this.lifecycleFacade.initializeAssuranceSale();
        // Définir le client après l'initialisation
        this.customerFacade.setCustomer(customer);
        //   this.currentSale();
      }

      // Mettre à jour les tiers payants via la facade
      if (customer.tiersPayants && customer.tiersPayants.length > 0) {
        this.customerFacade.updateSaleTiersPayants(customer.tiersPayants);
      }

      // Initialiser les tiers payants dans le composant UI (remplace l'ancien effect)
      this.insuranceDataBar()?.initializeFromCustomer(customer);

      // Focus sur le premier champ de numéro de bon (la barre attend le rendu de ses champs)
      this.insuranceDataBar()?.focusFirstBon();
    },
  });

  // ===== Keyboard Shortcuts Mixin =====
  private keyboardShortcutsMixin = createKeyboardShortcuts(
    { saleType: 'ASSURANCE', isPresale: () => this.isPresale() },
    {
      focusProductSearch: () => this.productHandling.focusProductSearch(),
      focusQuantity: () => this.productSearchComponent()?.focusProduitControl(),
      focusCustomer: () => this.focusCustomerSearch(),
      addProduct: () => {
        const product = this.selectedProduct();
        if (product) {
          this.productHandling.onAddQuantity(1);
        }
      },
      clearProduct: () => this.productHandling.resetProductSelection(),
      finalizeSale: () => this.onSave(),
      putOnStandby: () => this.putOnStandby(),
      cancelSale: () => this.onCancel(),
      openCustomerRecord: () => this.ouvrirFicheClient(),
      openOrdonnances: () => this.ouvrirOrdonnances(),
      addAyantDroit: () => this.ajouterAyantDroitAuClavier(),
      focusPayment: () => this.paymentModeComponent()?.focusFirstMode(),
      applyDiscount: () => this.listeProduits()?.ouvrirRemise(),
      printReceipt: () => this.onPrint(),
      saveAsPresale: () => this.onSaveAsPresale(true),
      savePresale: () => this.onSaveAsPresale(false),
    },
  );
  // ===== Sale Lifecycle Mixin =====
  private lifecycle = createSaleLifecycle({
    store: this.store,
    destroyRef: this.destroyRef,
    productHandling: this.productHandling,
    resetForNewSale: () => this.resetForNewSale(),
    onResumePendingSale: () => {
      const currentSale = this.currentSale();
      if (currentSale?.saleId) {
        const updatedTiersPayants = currentSale.tiersPayants || [];
        this.insuranceDataBar()?.updateTiersPayants(updatedTiersPayants);
        this.productHandling.focusProductSearch();
      }
    },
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

  // ===== Effects Initialization =====

  ngOnInit(): void {
    // Initialiser une vente ASSURANCE

    this.lifecycleFacade.initializeAssuranceSale();

    // Initialize typePrescription with default value
    this.store.setTypePrescription('PRESCRIPTION');

    // Initialiser les souscriptions communes via le mixin lifecycle
    this.lifecycle.initializeSubscriptions();

    // Souscription spécifique: ajout de tiers payant complémentaire (uniquement ASSURANCE)
    this.store.tiersPayantAddedSuccess$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(newTiersPayant => {
      const currentSale = this.currentSale();
      if (currentSale?.saleId) {
        // Vente existe sur le backend: utiliser les tiers payants de la vente rechargée
        const updatedTiersPayants = currentSale.tiersPayants || [];
        this.insuranceDataBar()?.updateTiersPayants(updatedTiersPayants);
      } else {
        // Pas de vente backend: ajouter le nouveau tiers payant à la liste locale
        const currentTiersPayants = this.insuranceDataBar()?.getSelectedTiersPayants() || [];
        const updatedTiersPayants = [...currentTiersPayants, newTiersPayant];
        this.insuranceDataBar()?.updateTiersPayants(updatedTiersPayants);
      }
      this.insuranceDataBar()?.focusLastBon();
    });
  }

  /** Ouverture de l'onglet : la recherche client si elle est affichée, sinon la recherche produit. */
  public focusInitial(): void {
    this.planificateurFocus.planifier(() => {
      if (!this.insuranceDataBar()?.focaliserRechercheClient()) {
        this.productSearchComponent()?.getFocus();
      }
    });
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
   * Scanner → ajout automatique avec quantité 1
   */
  onProductScanned(product: ProduitSearch, codeScan?: string): void {
    this.productHandling.onProductScanned(product, codeScan);
  }

  /**
   * Enter dans champ produit vide → validation si amountToBePaid <= 0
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
      const amountToBePaid = currentSale.amountToBePaid || 0;

      // Si montant à payer <= 0, finaliser directement sans paiement
      if (amountToBePaid <= 0) {
        this.confirmDialog.onConfirm(
          () => {
            this.finalizeSaleWithoutPayment();
          },
          'Finaliser la vente',
          'Voulez-vous vraiment finaliser la vente ?',
          null,
          () => this.productSearchComponent()?.getFocus(),
        );
      } else {
        const total = currentSale.salesAmount || 0;
        this.customerDisplay.updateDisplayForTotal(total);
        // Focus sur le champ cash du payment-mode déjà affiché
        this.paymentModeComponent()?.focusFirstMode();
      }
    }
  }

  /**
   * Délègue au mixin productHandling
   * Gère l'ajout de quantité depuis le composant QuantiteProdutSaisieComponent
   */
  onAddQuantity(quantity: number): void {
    this.productHandling.onAddQuantity(quantity);
  }

  onLineQuantityChanged(event: { line: ISalesLine; newQty: number }): void {
    if (event.line && event.line.id) {
      this.productFacade.updateLineQuantitySold(event.line.id, event.newQty);
    }
  }

  onLineQuantityRequestedChanged(event: { line: ISalesLine; newQty: number }): void {
    if (event.line && event.line.id) {
      this.productFacade.updateLineQuantityRequested(event.line.id, event.newQty);
    }
    // Focus géré via souscription à lineUpdatedSuccess$
  }

  onPrixNegocieAjoute(line: ISalesLine): void {
    if (line.id) {
      this.productFacade.recalculerLigne(line.id);
    }
  }

  onLineNonRembourseChanged(event: { line: ISalesLine; nonRembourse: boolean }): void {
    if (event.line.id) {
      this.productFacade.updateLineNonRembourse(event.line.id, event.nonRembourse);
    }
  }

  onEquivalentsDemandes(line: ISalesLine): void {
    this.productHandling.proposerEquivalents(line);
  }

  onLineRemoved(line: ISalesLine): void {
    if (line && line.id) {
      this.store.removeSalesLine(line.id);
    }
  }

  onLineSelected(line: ISalesLine): void {
    if (line && line.id) {
      this.selectedLineId.set(line.id);
    }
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

    if (event.line && event.line.id) {
      this.store.removeSalesLine(event.line.id);
    }
  }

  onCustomerSelectedFromBar(customer: ICustomer): void {
    // Cloner l'objet pour forcer la réactivité
    const newCustomer = { ...customer, tiersPayants: [...(customer.tiersPayants || [])] };
    // Utiliser le mixin qui gère la logique commune + callback ASSURANCE
    this.customerHandling.selectCustomer(newCustomer);
  }

  // ============================================
  // Gestion Tiers Payants
  // ============================================

  onOpenCustomerList(event?: { customers: ICustomer[]; searchTerm: string }): void {
    showCommonModal(
      this.modalService,
      AssuredCustomerListModalComponent,
      {
        search: event?.searchTerm || '',
        headerLibelle: 'CLIENTS ASSURÉS',
        typeTiersPayant: 'ASSURANCE',
        preloaded: event?.customers?.length ? event.customers : null,
      },
      (customer: ICustomer) => {
        if (customer) {
          this.customerHandling.selectCustomer(customer);
        }
      },
      '70%',
      'modal-dialog-70',
    );
  }

  onEditCustomer(): void {
    const customer = this.selectedCustomer();
    if (customer) {
      this.openAssuredCustomerForm(customer);
    }
  }

  onAddCustomer(): void {
    this.openAssuredCustomerForm(null);
  }

  onEditAyantDroit(): void {
    const currentSale = this.currentSale();
    const ayantDroit = currentSale?.ayantDroit;
    if (ayantDroit) {
      this.openAyantDroitForm(ayantDroit);
    }
  }

  /** L'assuré redevient le bénéficiaire : la vente garde un ayant droit (lui-même), la carte se masque. */
  onAssureBeneficiaire(): void {
    const customer = this.selectedCustomer();
    if (customer) {
      this.customerFacade.setAyantDroit(customer);
    }
  }

  onLoadAyantDroits(): void {
    const customer = this.selectedCustomer();
    if (!customer) {
      this.notificationService.warning("Sélectionnez d'abord un client assuré", 'Client requis');
      return;
    }
    const ayantDroits = customer.ayantDroits || [];
    if (ayantDroits.length === 0) {
      this.addAyantDroit();
    } else {
      showCommonModal(
        this.modalService,
        AyantDroitListModalComponent,
        {
          assure: customer,
          tilte: `LISTE DES AYANTS DROITS DU CLIENT [${customer.fullName}]`,
        },
        (ayantDroit: ICustomer) => {
          if (ayantDroit?.id) {
            this.customerFacade.setAyantDroit(ayantDroit);
          }
          this.productHandling.focusProductSearch();
        },
        'xl',
        null,
        () => this.productHandling.focusProductSearch(),
      );
    }
  }

  /**
   * Message d'un contrôle de règlement refusé — référence bancaire manquante, commentaire de
   * différé vide. Sans cette liaison, le refus était SILENCIEUX : le bouton ne faisait rien,
   * et l'utilisateur cliquait à nouveau.
   */
  onPaymentError(error: string): void {
    this.notificationService.error(error);
  }

  onAddComplementaire(): void {
    const customer = this.selectedCustomer();
    const currentSale = this.currentSale();

    if (!customer) {
      this.notificationService.warning("Sélectionnez d'abord un client assuré", 'Client requis');
      return;
    }

    showCommonModal(
      this.modalService,
      AddComplementaireComponent,
      {
        tiersPayantsExisting: currentSale?.tiersPayants || [],
        assure: customer,
      },
      (newTiersPayant: IClientTiersPayant) => {
        if (newTiersPayant) {
          // Utiliser la facade pour ajouter le tiers payant (appel API si vente existe)
          // L'update UI se fait dans l'abonnement à tiersPayantAddedSuccess$
          this.customerFacade.addTiersPayantToSale(newTiersPayant);
        }
      },
      'xl',
    );
  }

  onRemoveTiersPayant(tiersPayant: IClientTiersPayant): void {
    this.confirmDialog.onConfirm(
      () => {
        const currentSale = this.currentSale();

        // Si la vente existe (saleId), utiliser la facade pour appeler l'API
        // Cela permet au backend de recalculer les montants
        if (currentSale?.saleId) {
          this.customerFacade.removeTiersPayantFromSale(tiersPayant, () => {
            this.removeTiersPayantLocally(tiersPayant);
          });
        } else {
          // Si pas de vente backend, retirer localement seulement
          this.removeTiersPayantLocally(tiersPayant);
        }
      },
      'Supprimer tiers payant',
      `Êtes-vous sûr de vouloir supprimer le tiers payant ${tiersPayant.tiersPayantName} ?`,
    );
  }

  onTiersPayantsChanged(tiersPayants: IClientTiersPayant[]): void {
    // Utiliser la facade pour mettre à jour les tiers payants de manière réactive
    this.customerFacade.updateSaleTiersPayants(tiersPayants);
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

  onSave(): void {
    // Validations spécifiques ASSURANCE avant d'appeler le mixin
    if (!this.validateAssuranceSale()) {
      return;
    }

    // Si c'est un avoir, confirmer
    if (this.isAvoir()) {
      this.confirmDialog.onConfirm(
        () => this.paymentHandling.onSave(),
        'Avoir détecté',
        'Cette vente sera enregistrée comme AVOIR (quantité demandée ≠ quantité servie). Confirmer ?',
      );
    } else {
      // Déléguer au mixin paymentHandling
      this.paymentHandling.onSave();
    }
  }

  /**
   * Appelé quand l'utilisateur valide le paiement depuis le composant payment-mode
   * Délègue au mixin paymentHandling
   */
  onPaymentComplete(event: PaymentCompleteEvent): void {
    if (!this.validateAssuranceSale()) {
      return;
    }
    this.paymentHandling.processPayment(event);
  }

  onSaveAndPrint(): void {
    this.store.setPrintReceipt(true);
    this.onSave();
  }

  onPrint(): void {
    const sale = this.currentSale();
    if (sale?.saleId) {
      this.paymentFacade.printCurrentSale();
    } else {
      this.notificationService.error("La vente doit être enregistrée d'abord", 'Impression impossible');
    }
  }

  putOnStandby(): void {
    const sale = this.currentSale();
    if (!sale || this.salesLines().length === 0) {
      this.notificationService.error('Ajoutez au moins un produit', 'Vente vide');
      return;
    }

    if (!this.hasCustomer()) {
      this.notificationService.error('Un client assuré est obligatoire', 'Client requis');
      return;
    }

    this.paymentFacade.putOnStandby();
  }

  // ============================================
  // Handlers pour remise globale (depuis ProductListComponent caption)
  // ============================================

  onSaveAsPresale(transform = true): void {
    if (!this.validateAssuranceSale()) {
      return;
    }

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

  onCancel(): void {
    // Si pas de lignes, reset simple sans confirmation
    if (this.salesLines().length === 0) {
      this.resetForNewSale();
      return;
    }

    // Confirmer avant d'annuler (comportement identique à sale-carnet)
    this.confirmDialog.onConfirm(
      () => this.lifecycleFacade.cancelSale(),
      'Annulation de la vente',
      'Êtes-vous sûr de vouloir annuler cette vente ?',
    );
  }

  // ============================================
  // Actions de vente
  // ============================================

  handleKeyboardEvent(event: KeyboardEvent): void {
    this.keyboardShortcutsMixin.handleKeyboardEvent(event);
  }

  /**
   * Méthode publique pour mettre le focus sur la recherche produit
   * Appelée par le composant parent lors du changement de tab
   */
  public focusProductSearch(): void {
    this.productHandling.focusProductSearch();
  }

  protected ajouterAyantDroitAuClavier(): void {
    if (!this.selectedCustomer()) {
      this.notificationService.warning("Sélectionnez d'abord un client assuré", 'Client requis');
      return;
    }
    this.addAyantDroit();
  }

  private addAyantDroit(): void {
    showCommonModal(
      this.modalService,
      FormAyantDroitComponent,
      {
        entity: undefined,
        assure: this.selectedCustomer(),
        title: "FORMULAIRE D'AJOUT D'AYANT DROIT",
      },
      (newAyantDroit: ICustomer) => {
        if (newAyantDroit) {
          this.customerFacade.setAyantDroit(newAyantDroit);
          this.productHandling.focusProductSearch();
        }
      },
      'xl',
      null,
      () => this.productHandling.focusProductSearch(),
    );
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

  private handleDiffereConfirmed(): void {
    const currentSale = this.store.currentSale();
    if (!currentSale) {
      return;
    }
    currentSale.differe = true;
    this.isDiffere.set(true);
    this.paymentModeComponent()?.focusCommentInput();
  }

  private removeTiersPayantLocally(tiersPayant: IClientTiersPayant): void {
    const dataBar = this.insuranceDataBar();
    if (dataBar) {
      dataBar.removeTiersPayantLocally(tiersPayant);
    }
  }

  private openAssuredCustomerForm(customer: ICustomer | null): void {
    const isEdit = !!customer;
    const header = isEdit ? 'FORMULAIRE DE MODIFICATION DE CLIENT' : "FORMULAIRE D'AJOUT DE NOUVEAU CLIENT";

    showCommonModal(
      this.modalService,
      AssureFormStepComponent,
      {
        entity: customer || undefined,
        typeAssure: 'ASSURANCE',
        header,
      },
      (updatedCustomer: ICustomer) => {
        if (updatedCustomer) {
          this.customerFacade.setCustomer(updatedCustomer);
          this.customerFacade.updateSaleTiersPayants(updatedCustomer.tiersPayants || []);
          this.insuranceDataBar()?.initializeFromCustomer(updatedCustomer);
          this.insuranceDataBar()?.focusFirstBon();
        }
      },
      'xl',
      'modal-dialog-80',
    );
  }

  // ============================================
  // Raccourcis clavier
  // ============================================

  private openAyantDroitForm(ayantDroit: ICustomer): void {
    const customer = this.selectedCustomer();
    if (!customer) {
      return;
    }

    showCommonModal(
      this.modalService,
      FormAyantDroitComponent,
      {
        entity: ayantDroit,
        assure: customer,
        title: 'FORMULAIRE DE MODIFICATION',
      },
      (updatedAyantDroit: ICustomer) => {
        if (updatedAyantDroit) {
          this.customerFacade.setAyantDroit(updatedAyantDroit);
        }
      },
      'xl',
    );
  }

  // ============================================
  // Helpers
  // ============================================

  /**
   * Validations spécifiques pour une vente ASSURANCE
   * Rebuilde les tiers payants avec les numBon des inputs et met à jour la vente
   */
  private validateAssuranceSale(): boolean {
    const sale = this.currentSale();

    if (!sale) {
      this.notificationService.warning('Aucune vente à enregistrer', 'Vente vide');
      return false;
    }

    if (this.salesLines().length === 0) {
      this.notificationService.warning('Ajoutez au moins un produit', 'Vente vide');

      return false;
    }

    if (!this.hasCustomer()) {
      this.notificationService.error('Un client assuré est obligatoire', 'Client requis');
      return false;
    }

    // Rebuilder les tiers payants avec les numBon des inputs
    const tiersPayantsFromInputs = this.insuranceDataBar()?.buildIClientTiersPayantFromInputs() || [];

    if (tiersPayantsFromInputs.length === 0) {
      this.notificationService.error('Ajoutez au moins un tiers payant', 'Tiers payants requis');
      return false;
    }

    // Vérifier les numBon avec les données synchronisées depuis les inputs
    const missingBonNumbers = tiersPayantsFromInputs.filter(tp => !tp.numBon);
    if (missingBonNumbers.length > 0) {
      this.notificationService.error('Veuillez renseigner tous les numéros de bon', 'Numéros de bon requis');
      return false;
    }

    // Mettre à jour les tiers payants dans la vente AVANT de sauvegarder
    // Ceci garantit que les numBon sont synchronisés même si l'événement est asynchrone

    this.customerFacade.updateSaleTiersPayants(tiersPayantsFromInputs);

    return true;
  }

  /**
   * Finalise la vente sans paiement (amountToBePaid <= 0)
   * Délègue au mixin paymentHandling après validation
   */
  private finalizeSaleWithoutPayment(): void {
    if (!this.validateAssuranceSale()) {
      return;
    }
    this.paymentHandling.finalizeSaleWithoutPayment();
  }

  private focusCustomerSearch(): void {
    // Focus sur le champ de recherche client dans la barre assurance
    this.planificateurFocus.planifier(() => this.insuranceDataBar()?.focaliserRechercheClient());
  }

  private resetForNewSale(): void {
    this.customerDisplay.clear();
    this.initSaleForEditInfo.set(null);
    this.selectedLineId.set(null);
    this.customers.set([]);
    this.isDiffere.set(false);
    this.store.resetCurrentSale();
    this.switchToComptant.emit();
  }

  /**
   * Ouvre le modal de formulaire de caisse
   * Utilisé pour enregistrer le montant en caisse avant de finaliser la vente
   */
  private openCashRegister(): void {
    showCommonModal(this.modalService, CashRegisterFormComponent, {}, (resp: boolean) => {
      if (resp) {
        this.caisseOuverteIci.set(true);
        // Le parent n'en était pas prévenu : il croyait la caisse fermée jusqu'au rechargement.
        this.cashRegisterOpened.emit();
        // Finaliser la vente via le mixin, sans attendre la relecture du parent.
        this.paymentHandling.completeSale();
      }
    });
  }
}
