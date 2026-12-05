import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { take } from 'rxjs/operators';

import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { fournirInfobullesEnHaut } from '../../shared/infobulles-en-haut';
import { HauteurEcranVenteDirective } from '../../shared/hauteur-ecran-vente.directive';
import { ButtonComponent, OffcanvasComponent, SelectSearchComponent } from '../../../../shared/ui';
import { NgxSpinnerComponent, NgxSpinnerService } from 'ngx-spinner';

import { VenteDepotFacade } from '../../data-access/facades/vente-depot.facade';
import { provideVenteDepotState } from '../../data-access/sales-providers';
import { RemiseCacheService } from '../../data-access/services/remise-cache.service';
import { AuthorizationService } from '../../data-access/services/authorization.service';
import { CustomerDisplayService } from '../../data-access/services/customer-display.service';
import { ProductListComponent, ProductSearchSectionComponent, SaleActionsComponent, SaleSummaryComponent } from '../../ui';
import {
  createDeconditionnementHandling,
  createForceStockHandling,
  createKeyboardShortcuts,
  createProductHandling,
  ProductSearchHost,
} from '../../shared/mixins';

import { AccountService } from '../../../../core/auth/account.service';
import { UserVendeurService } from '../../data-access/services/user-vendeur.service';
import { TauriPrinterService } from '../../../../shared/services/tauri-printer.service';
import { NotificationService } from '../../../../shared/services/notification.service';

import { NgbConfirmDialogService } from '../../../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';

import { FinalyseSale, SaleId } from '../../../../shared/model/sales.model';
import { IMagasin, IRemise, ISalesLine, ProduitSearch } from '../../../../shared/model';
import { SaleLineId } from '../../../../shared/model/sales-line.model';
import { IUser } from '../../../../core/user/user.model';
import { ErrorService } from '../../../../shared/error.service';
import { SalesHelpPanelComponent } from '../../ui/sales-help-panel/sales-help-panel.component';
import { SalesHelpService } from '../../data-access/services/sales-help.service';
import { PlanificateurFocus } from '../../data-access/services/planificateur-focus.service';

@Component({
  selector: 'app-vente-depot',
  host: {
    '(window:keydown)': 'handleKeyboardEvent($event)',
  },
  providers: [provideVenteDepotState(), fournirInfobullesEnHaut()],
  imports: [
    SalesHelpPanelComponent,
    OffcanvasComponent,
    HauteurEcranVenteDirective,
    CommonModule,
    FormsModule,
    ButtonComponent,
    SelectSearchComponent,
    NgbTooltip,
    ProductListComponent,
    ProductSearchSectionComponent,
    SaleActionsComponent,
    SaleSummaryComponent,
    NgxSpinnerComponent,
  ],
  templateUrl: './vente-depot.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './vente-depot.component.scss',
})
export class VenteDepotComponent implements OnInit, ProductSearchHost {
  productSearchComponent = viewChild<ProductSearchSectionComponent>('produitbox');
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
  // ── Autorisations ─────────────────────────────────────────────
  readonly canApplyDiscount = signal<boolean>(false);
  readonly canModifyPrice = signal<boolean>(false);
  // Force Stock state signals (requis par les mixins)
  readonly waitingForForceStockSuccess = signal<boolean>(false);
  readonly forceStockContext = signal<'addProduct' | 'editCell' | null>(null);
  // ── Services ─────────────────────────────────────────────────
  protected readonly facade = inject(VenteDepotFacade);
  protected readonly userVendeurService = inject(UserVendeurService);
  protected readonly remiseCacheService = inject(RemiseCacheService);
  // ── État local ────────────────────────────────────────────────
  protected readonly selectedDepot = signal<IMagasin | null>(null);
  protected userCaissier: IUser | null = null;
  protected readonly userSeller = signal<IUser | undefined>(undefined);
  /** Panneau d'aide ouvert par F1 (mixin de raccourcis). */
  protected aideOuverte = inject(SalesHelpService).ouvert;
  // ── Confirm Dialog ──────────────────────────────────────────
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly depotBox = viewChild<SelectSearchComponent>('depotBox');
  private readonly authorizationService = inject(AuthorizationService);
  private readonly accountService = inject(AccountService);
  private readonly tauriPrinterService = inject(TauriPrinterService);
  private readonly notificationService = inject(NotificationService);
  private readonly customerDisplay = inject(CustomerDisplayService);
  private readonly errorService = inject(ErrorService);
  private readonly destroyRef = inject(DestroyRef);

  // ── Mixins ──────────────────────────────────────────────────
  private readonly spinner = inject(NgxSpinnerService);
  private readonly planificateurFocus = inject(PlanificateurFocus);
  private productHandling = createProductHandling({
    store: this.facade as any,
    productFacade: this.facade as any,
    customerDisplay: this.customerDisplay,
    notificationService: this.notificationService,
    host: this,
    config: {
      requiresCustomer: false,
      saleType: 'COMPTANT',
    },
    selectedProduct: this.facade.selectedProduct,
    currentSale: this.facade.currentSale,
    createSale: (line: ISalesLine) => this.facade.create(line),
    addProduct: (line: ISalesLine) => this.facade.addOrIncrementProduct(line),
  });
  private forceStockHandling = createForceStockHandling({
    store: this.facade as any,
    lifecycleFacade: this.facade as any,
    productFacade: this.facade as any,
    authorizationService: this.authorizationService,
    config: { saleType: 'COMPTANT' },
    currentSale: this.facade.currentSale,
    loading: this.facade.loading,
    lastError: this.facade.lastError,
    waitingForForceStockSuccess: this.waitingForForceStockSuccess,
    forceStockContext: this.forceStockContext,
    getConfirmDialog: () => this.confirmDialog,
    resetProductSelection: () => this.productHandling.resetProductSelection(),
    operations: {
      createSale: (line: ISalesLine) => this.facade.create(line),
      addProduct: (line: ISalesLine) => this.facade.addOrIncrementProduct(line),
    },
  });
  private deconditionnementHandling = createDeconditionnementHandling({
    store: this.facade as any,
    productFacade: this.facade as any,
    waitingForForceStockSuccess: this.waitingForForceStockSuccess,
    getConfirmDialog: () => this.confirmDialog,
    resetProductSelection: () => this.productHandling.resetProductSelection(),
    operations: {
      createSale: (line: ISalesLine) => this.facade.create(line),
      addProduct: (line: ISalesLine) => this.facade.addOrIncrementProduct(line),
    },
  });
  private keyboardShortcuts = createKeyboardShortcuts(
    { saleType: 'COMPTANT' },
    {
      focusProductSearch: () => this.productHandling.focusProductSearch(),
      focusQuantity: () => this.productSearchComponent()?.focusProduitControl(),
      focusCustomer() {},
      addProduct: () => {
        const product = this.facade.selectedProduct();
        if (product) {
          this.addQuantity(1);
        }
      },
      clearProduct: () => this.productHandling.resetProductSelection(),
      finalizeSale: () => this.save(),
      putOnStandby() {},
      cancelSale: () => this.onCancel(),
      printReceipt: () => {
        const sale = this.facade.currentSale();
        if (sale?.saleId) {
          this.printSale(sale.saleId);
        }
      },
      printInvoice: () => {
        const sale = this.facade.currentSale();
        if (sale?.saleId) {
          this.facade.printInvoice(sale.saleId);
        }
      },
    },
  );

  constructor() {
    this.canApplyDiscount.set(this.authorizationService.canApplyDiscount());
    this.canModifyPrice.set(this.authorizationService.canModifyPrice());

    // Initialiser les effects des mixins (ordre important : force-stock avant déconditionnement)
    this.forceStockHandling.initializeEffects();
    this.deconditionnementHandling.initializeEffects();

    // Effect spinner
    effect(() => {
      this.facade.loading() ? this.spinner.show('sale-spinner') : this.spinner.hide('sale-spinner');
    });
    // Le dépôt est le premier geste : le curseur y est dès le chargement (la recherche produit est grisée sans dépôt).
    afterNextRender(() => this.depotBox()?.focus());
  }

  // ── Lifecycle ─────────────────────────────────────────────────

  ngOnInit(): void {
    // Store fourni par cet écran (lot 8) : il naît vide, sans reset.
    this.facade.init();

    // Initialise le caissier
    const account = this.accountService.trackCurrentAccount();
    this.userCaissier = { ...account() } as IUser;
    this.facade.setCashier(this.userCaissier);
    this.userSeller.set(this.userCaissier ?? undefined);
    this.facade.setSeller(this.userCaissier ?? null);

    // Souscription au succès d'ajout de produit (reset sélection + affichage client)
    this.facade.productAddedSuccess$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.productHandling.updatePendingDisplay();
      this.productHandling.resetProductSelection();
    });

    // Souscription aux erreurs non gérées par les mixins (erreurs non-stock)
    this.facade.productOpResult$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(res => {
      if (!res.success) {
        const errorKey = res.error?.error?.errorKey;
        // Les erreurs stock/stockChInsufisant sont gérées par les mixins
        if (errorKey !== 'stock' && errorKey !== 'stockChInsufisant') {
          this.onCommonError(res);
        }
      }
    });

    // Vente relue après un forçage de stock refusé dans la grille (mixin force-stock, mode editCell)
    this.facade.saleReloadedSuccess$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.productHandling.resetProductSelection();
    });

    // Souscription à la finalisation
    this.facade.saleFinalized$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(res => this.onFinalyse(res));
  }

  // ── Raccourcis clavier ────────────────────────────────────────

  handleKeyboardEvent(event: KeyboardEvent): void {
    this.keyboardShortcuts.handleKeyboardEvent(event);
  }

  // ── Actions publiques ─────────────────────────────────────────

  protected save(): void {
    if (this.facade.currentSale()) {
      this.facade.finalizeSale();
    }
  }

  protected previousState(): void {
    this.facade.resetForNewSession();
    this.selectedDepot.set(null);
    window.history.back();
  }

  protected onCancel(): void {
    if (this.facade.currentSale()) {
      this.confirmDialog.onConfirm(
        () => {
          this.facade.cancelSale();
        },
        'Annulation de la vente',
        'Voulez-vous vraiment annuler cette vente ? Toutes les données seront perdues.',
      );
    } else {
      this.facade.resetForNewSession();
    }
  }

  // ── Handlers ProductSearchSectionComponent ────────────────────

  protected onProductSelected(product: ProduitSearch | null): void {
    if (!this.facade.selectedDepot()) {
      this.notificationService.warning('Veuillez sélectionner un dépôt', 'Dépôt requis');
      this.focusDepotBox();
      return;
    }
    this.productHandling.onProductSelected(product);
  }

  protected onProductScanned(product: ProduitSearch, codeScan?: string): void {
    if (!this.facade.selectedDepot()) {
      this.notificationService.warning('Veuillez sélectionner un dépôt', 'Dépôt requis');
      this.focusDepotBox();
      return;
    }
    this.productHandling.onProductScanned(product, codeScan);
  }

  protected onSaveKeyDown(shouldSave: boolean): void {
    if (shouldSave && (this.facade.currentSale()?.salesLines?.length ?? 0) > 0) {
      this.confirmDialog.onConfirm(
        () => {
          this.save();
        },
        'Finaliser la vente',
        'Voulez-vous vraiment finaliser la vente ?',
        null,
        () => this.productSearchComponent()?.getFocus(),
      );
    }
  }

  protected addQuantity(qte: number): void {
    if (!this.facade.selectedDepot()) {
      this.notificationService.warning('Veuillez sélectionner un dépôt', 'Dépôt requis');
      this.focusDepotBox();
      return;
    }
    this.productHandling.onAddQuantity(qte);
  }

  // ── Handlers toolbar ──────────────────────────────────────────

  protected onSelectUser(): void {
    this.facade.setSeller(this.userSeller() ?? null);
    this.productSearchComponent()?.getFocus();
  }

  protected onSelectDepot(): void {
    if (this.facade.currentSale()) {
      this.confirmDialog.onConfirm(
        () => {
          this.facade
            .changeDepot(this.facade.currentSale()!.saleId, this.selectedDepot()!.id)
            .pipe(take(1))
            .subscribe({
              next: () => {
                this.facade.setSelectedDepot(this.selectedDepot());
                this.productSearchComponent()?.getFocus();
              },
              error: error => this.onCommonError(error),
            });
        },
        'Modification Dépôt',
        'Voulez-vous vraiment changer le dépôt de la vente en cours ?',
        null,
        () => {
          this.facade.setSelectedDepot(this.selectedDepot());
          this.productSearchComponent()?.getFocus();
        },
      );
    } else {
      this.facade.setSelectedDepot(this.selectedDepot());
      this.productSearchComponent()?.getFocus();
    }
  }

  // ── Handlers ProductListComponent ─────────────────────────────

  protected onQuantitySoldChanged(event: { line: ISalesLine; newQty: number }): void {
    if (event.line.id) {
      this.facade.updateLineQuantitySold(event.line.id, event.newQty);
    }
  }

  protected onQuantityRequestedChanged(event: { line: ISalesLine; newQty: number }): void {
    if (event.line.id) {
      this.facade.updateLineQuantityRequested(event.line.id, event.newQty);
    }
  }

  protected onPriceChanged(event: { line: ISalesLine; newPrice: number }): void {
    if (event.line.id) {
      this.facade.updateLinePrice(event.line.id, event.newPrice);
    }
  }

  protected onAuthorizationRequired(event: { line: ISalesLine; action: 'delete' }): void {
    if (event.action === 'delete') {
      this.facade.removeItemFromSale(event.line.saleLineId as SaleLineId);
      /*  this.authorizationService
          .requestDeleteProductAuthorization(saleId)
          .pipe(take(1))
          .subscribe(authorized => {
            if (authorized) {
              this.facade.removeItemFromSale(event.line.saleLineId as SaleLineId);
            }
          });*/
    }
  }

  protected onRemiseSelected(remise: IRemise): void {
    if (this.canApplyDiscount()) {
      this.facade.updateRemise(remise);
    } else {
      this.authorizationService
        .requestDiscountAuthorization(this.facade.currentSale()?.id)
        .pipe(take(1))
        .subscribe(authorized => {
          if (authorized) {
            this.facade.updateRemise(remise);
          }
        });
    }
  }

  protected onRemoveRemise(): void {
    if (!this.facade.currentSale()?.remise) {
      return;
    }

    const doRemove = () => {
      this.confirmDialog.onConfirm(
        () => this.facade.updateRemise(undefined),
        'Supprimer la remise',
        'Voulez-vous vraiment supprimer la remise appliquée ?',
        undefined,
        () => this.productSearchComponent()?.getFocus(),
      );
    };

    if (this.canApplyDiscount()) {
      doRemove();
    } else {
      this.authorizationService
        .requestDiscountAuthorization(this.facade.currentSale()?.id)
        .pipe(take(1))
        .subscribe(authorized => {
          if (authorized) {
            doRemove();
          }
        });
    }
  }

  // ── Handlers de résultats ───────────────────────────────────

  private onFinalyse(finalyseSale: FinalyseSale): void {
    if (finalyseSale.success) {
      const saleId = finalyseSale.saleId!;
      if (this.facade.canReceipt()) {
        this.printSale(saleId);
      }
      if (this.facade.canInvoice()) {
        const sale = this.facade.currentSale();
        if (sale) {
          this.facade.printInvoice(sale.saleId);
        }
      }
      this.resetAll();
    } else {
      this.onCommonError(finalyseSale);
    }
  }

  private resetAll(): void {
    this.facade.resetForNewSession();
    this.selectedDepot.set(null);
    this.userSeller.set(this.userCaissier ?? undefined);
    this.facade.setSeller(this.userCaissier ?? null);
    this.productHandling.resetProductSelection();
  }

  // ── Privé ─────────────────────────────────────────────────────

  private printSale(saleId: SaleId): void {
    if (this.tauriPrinterService.isRunningInTauri()) {
      this.facade.printReceiptForTauri(saleId);
    } else {
      this.facade.printReceipt(saleId);
    }
  }

  private focusDepotBox(): void {
    // Après le ng-select produit, qui reprend le focus en se refermant sur la sélection refusée.
    this.planificateurFocus.planifier(() => document.querySelector<HTMLElement>('.depot-select .ng-select')?.focus());
  }

  private onCommonError(error: any): void {
    const status = error?.error?.status ?? error?.status;
    if (status === 412) {
      this.productHandling.resetProductSelection();
    } else {
      this.notificationService.error(this.errorService.getErrorMessage(error?.error ?? error), 'Erreur');
    }
  }
}
