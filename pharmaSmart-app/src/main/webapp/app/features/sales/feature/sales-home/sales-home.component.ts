import { PastillesAltComponent } from '../../ui/pastilles-alt/pastilles-alt.component';
import { PastillesAltService } from '../../data-access/services/pastilles-alt.service';
import { PastilleAltDirective } from '../../ui/pastilles-alt/pastille-alt.directive';
import { listerDestinations } from './sales-home-destinations';
import {
  AfterViewInit,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  model,
  OnInit,
  signal,
  viewChild,
  ChangeDetectionStrategy,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { fournirInfobullesEnHaut } from '../../shared/infobulles-en-haut';
import { suivreCompteurVentesEnAttente } from '../../shared/compteur-ventes-en-attente';
import { HauteurEcranVenteDirective } from '../../shared/hauteur-ecran-vente.directive';
import {
  NgbModal,
  NgbNav,
  NgbNavChangeEvent,
  NgbNavContent,
  NgbNavItem,
  NgbNavLink,
  NgbNavOutlet,
  NgbTooltip,
} from '@ng-bootstrap/ng-bootstrap';
import { ApresVenteModalComponent } from '../../ui/apres-vente-modal/apres-vente-modal.component';
import { SalesHelpPanelComponent } from '../../ui/sales-help-panel/sales-help-panel.component';
import { SalesHelpService } from '../../data-access/services/sales-help.service';
import { FormTransactionComponent } from 'app/entities/mvt-caisse/form-transaction/form-transaction.component';
import { MvtCaisseServiceService } from 'app/entities/mvt-caisse/mvt-caisse-service.service';
import { PaymentId } from 'app/entities/reglement/model/reglement.model';
import { TauriPrinterService } from 'app/shared/services/tauri-printer.service';
import { ButtonComponent, OffcanvasComponent, SelectSearchComponent } from '../../../../shared/ui';
import { SaleCreationComponent } from '../sale-creation/sale-creation.component';
import { SaleAssuranceComponent } from '../sale-assurance/sale-assurance.component';
import { SaleCarnetComponent } from '../sale-carnet/sale-carnet.component';
import { SaleDevisComponent } from '../sale-devis/sale-devis.component';
import {
  ChoixProduitScanModalComponent,
  CustomerOverlayPanelComponent,
  FicheClientPanelComponent,
  OrdonnancePanelComponent,
  PendingSalesListComponent,
} from '../../ui';
import { FicheClientPanelService } from '../../data-access/services/fiche-client-panel.service';
import { OrdonnancePanelService } from '../../data-access/services/ordonnance-panel.service';
import { SalesStore } from '../../data-access/store/sales.store';
import { SaleLifecycleFacade } from '../../data-access/facades/sale-lifecycle.facade';
import { SaleProductFacade } from '../../data-access/facades/sale-product.facade';
import { SalePaymentFacade } from '../../data-access/facades/sale-payment.facade';
import { UserVendeurService } from '../../data-access/services/user-vendeur.service';
import { IUser } from '../../../../core/user/user.model';
import { CustomerDisplayService } from '../../data-access/services/customer-display.service';
import { MagasinService } from 'app/features/magasin/data-access/services/magasin.service';
import { AccountService } from '../../../../core/auth/account.service';
import { CashRegisterService } from '../../../../entities/cash-register/cash-register.service';
import { RemiseCacheService } from '../../data-access/services/remise-cache.service';
import { SalesApiService } from '../../data-access/services/sales-api.service';
import { finalize, tap, TimeoutError } from 'rxjs';
import { timeout } from 'rxjs/operators';
import { ProduitSearch, SalesStatut } from '../../../../shared/model';
import { PackComptoirService } from '../../data-access/services/pack-comptoir.service';
import { provideSalesState } from '../../data-access/sales-providers';
import { SaleTabHost } from '../../shared/sale-tab-host';
import { SaleForEditInfo, SaleId } from '../../../../shared/model/sales.model';
import { ProduitService } from '../../../../entities/produit/produit.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { ScanAudioFeedbackService } from '../../../../shared/services/scan-audio-feedback.service';
import { SalesScannerService } from '../../data-access/services/sales-scanner.service';
import { ScanOrchestratorService } from '../../../../shared/scanner';
import { SaleType } from '../../models/enumerations/sale-type.enum';
import { AuthorizationService } from '../../data-access/services/authorization.service';
import { NgbConfirmDialogService } from '../../../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import { AbilityService } from '../../../../core/auth/ability.service';
import { PlanificateurFocus } from '../../data-access/services/planificateur-focus.service';

@Component({
  selector: 'app-sales-home',
  templateUrl: './sales-home.component.html',
  styleUrls: ['./sales-home.component.scss'],
  host: {
    '(window:keydown)': 'handleGlobalKeyboardEvent($event)',
    '[attr.data-comptoir-mode]': 'comptoirMode()',
    '[attr.data-comptoir-doc]': "isPresaleMode() || isDevisMode() ? 'true' : null",
  },
  providers: [provideSalesState(), ScanOrchestratorService, SalesScannerService, fournirInfobullesEnHaut()],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PastilleAltDirective,
    PastillesAltComponent,
    SalesHelpPanelComponent,
    HauteurEcranVenteDirective,
    FicheClientPanelComponent,
    OrdonnancePanelComponent,
    CommonModule,
    FormsModule,
    ButtonComponent,
    NgbTooltip,
    OffcanvasComponent,
    NgbNav,
    NgbNavItem,
    NgbNavLink,
    NgbNavContent,
    NgbNavOutlet,
    SelectSearchComponent,
    SaleCreationComponent,
    SaleAssuranceComponent,
    SaleCarnetComponent,
    SaleDevisComponent,
    PendingSalesListComponent,
    CustomerOverlayPanelComponent,
  ],
})
export class SalesHomeComponent implements OnInit, AfterViewInit {
  readonly isPresale = input(false);
  readonly isDevis = input(false);
  initSaleForEditInfo = model<SaleForEditInfo>(null);
  showStock = signal(false);
  protected readonly store = inject(SalesStore);
  private readonly lifecycleFacade = inject(SaleLifecycleFacade);
  private readonly productFacade = inject(SaleProductFacade);
  private readonly paymentFacade = inject(SalePaymentFacade);
  protected readonly ficheClient = inject(FicheClientPanelService);
  protected readonly ordonnancePanel = inject(OrdonnancePanelService);
  protected userVendeurService = inject(UserVendeurService); // Pour liste vendeurs uniquement
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly planificateurFocus = inject(PlanificateurFocus);
  // Références aux composants enfants (tabs) pour déléguer l'ajout de produits
  protected saleCreation = viewChild<SaleCreationComponent>(SaleCreationComponent);
  protected saleAssurance = viewChild<SaleAssuranceComponent>(SaleAssuranceComponent);
  protected saleCarnet = viewChild<SaleCarnetComponent>(SaleCarnetComponent);
  protected saleDevis = viewChild<SaleDevisComponent>(SaleDevisComponent);

  /**
   * L'onglet de vente affiché (lot 10) : le seul endroit où le type de vente choisit un écran.
   * Scan, focus et remise à zéro de la recherche passent par lui.
   */
  private readonly ongletActif = computed<SaleTabHost | undefined>(() => {
    switch (this.active()) {
      case 'assurance':
        return this.saleAssurance();
      case 'carnet':
        return this.saleCarnet();
      default:
        return this.isDevisMode() ? this.saleDevis() : this.saleCreation();
    }
  });
  protected active = signal('comptant');
  protected sidebarCollapsed = signal(false);
  /**
   * Types de vente en rangée au-dessus de la zone de travail plutôt qu'en colonne à gauche : iPad Pro 13 (1376 px),
   * Surface Pro 10 (1440), Nest Hub Max (1280), portables 1366. La colonne y prend 240 px sur des écrans déjà étroits.
   */
  private readonly largeurNavHorizontale = window.matchMedia('(max-width: 1440px)');
  protected readonly navHorizontale = signal(this.largeurNavHorizontale.matches);
  protected userSeller = signal<IUser | null>(null);
  protected appendTo = 'body'; // Utilisé dans app-select-search du template
  protected pendingSalesSidebar = signal(false);
  /** Panneau d'aide (raccourcis et navigation au clavier), ouvert depuis le menu des types de vente. */
  protected aideOuverte = inject(SalesHelpService).ouvert;
  protected countPendingSales = signal('0');
  /** Écran de moins de 1800 px : suit le redimensionnement et le passage de la fenêtre sur un autre écran. */
  private readonly largeurEcranReduit = window.matchMedia('(max-width: 1799.98px)');
  protected readonly isSmallScreen = signal(this.largeurEcranReduit.matches);
  protected isCashRegisterOpen = signal(false);
  private router = inject(Router);
  private readonly apiService = inject(SalesApiService);
  private customerDisplayService = inject(CustomerDisplayService);
  private magasinService = inject(MagasinService);
  private accountService = inject(AccountService);
  private cashRegisterService = inject(CashRegisterService);
  private destroyRef = inject(DestroyRef);
  private remiseCacheService = inject(RemiseCacheService);
  protected remises = this.remiseCacheService.remises;
  /** Orchestrateur unifié HID + CDC — point d'entrée unique pour le scan vente. */
  private readonly salesScanner = inject(SalesScannerService);
  private readonly packComptoir = inject(PackComptoirService);
  /** Mode scanner courant exposé au template (badge SERIAL). */
  protected readonly scannerMode = this.salesScanner.scannerMode;
  private produitService = inject(ProduitService);
  private notificationService = inject(NotificationService);
  private readonly mvtCaisseService = inject(MvtCaisseServiceService);
  private readonly tauriPrinterService = inject(TauriPrinterService);
  private scanAudio = inject(ScanAudioFeedbackService);
  private authorizationService = inject(AuthorizationService);
  private readonly ability = inject(AbilityService);
  private readonly modalService = inject(NgbModal);
  // L'après-vente n'a de sens qu'avec l'un des deux droits : retourner une vente ou clôturer un avoir.
  private readonly peutRetourner = this.ability.canSignal('execute', 'ventes.retours-client.create');
  private readonly peutCloturer = this.ability.canSignal('execute', 'ventes.avoirs.cloturer');
  protected readonly canApresVente = computed(() => this.peutRetourner() || this.peutCloturer());
  // Entrée / sortie de caisse sans quitter le comptoir : même droit que l'onglet « Mouvements de caisse ».
  protected readonly canMouvementCaisse = this.ability.canSignal('display', 'mvt-caisse.mvt-caisse');
  // ── Abilities : types de vente conditionnés par privilège d'action ─────
  protected readonly canSaleAssurance = this.ability.canSignal('execute', 'pr-sale-assurance');
  protected readonly canSaleCarnet = this.ability.canSignal('execute', 'pr-sale-carnet');
  // Navigation du bandeau : mêmes habilitations que les routes (`sales.routes.ts`) ; le proforma n'a pas de
  // sujet propre sur sa route, son menu est l'entrée `ventes.devis`.
  private readonly canComptoir = this.ability.canSignal('execute', 'nouvelle-vente');
  private readonly canPrevente = this.ability.canSignal('access', 'nouvelle-prevente');
  private readonly canProformaAcces = this.ability.canSignal('access', 'ventes.devis');
  private readonly canProformaMenu = this.ability.canSignal('display', 'ventes.devis');
  /** Destinations du bandeau ; vide quand il n'y a nulle part où aller. */
  protected readonly destinations = computed(() =>
    listerDestinations(
      {
        comptoir: this.canComptoir(),
        prevente: this.canPrevente(),
        proforma: this.canProformaAcces() || this.canProformaMenu(),
      },
      this.isDevisMode() ? 'proforma' : this.isPresaleMode() ? 'prevente' : 'comptoir',
    ),
  );
  private isPresaleFromRoute = signal(false);
  /**
   * Type de vente courant, pour l'accent des styles du comptoir (docs/PLAN-STYLES-COMPTOIR.md). La prévente
   * et le proforma suivent la même logique que la vente — la couleur suit le type — avec leur propre palette
   * (`data-comptoir-doc`) ; le libellé et l'icône du bandeau disent de quel document il s'agit.
   */
  protected comptoirMode = computed<'comptant' | 'assurance' | 'carnet'>(() => {
    const type = this.active();
    return type === 'assurance' || type === 'carnet' ? type : 'comptant';
  });
  /** Type de la vente affiché dans le bandeau : libellé et icône, pour que la couleur ne soit pas le seul repère. */
  protected typeVente = computed(() => {
    switch (this.comptoirMode()) {
      case 'assurance':
        return { libelle: 'Assurance', icone: 'fa-solid fa-shield' };
      case 'carnet':
        return { libelle: 'Carnet', icone: 'fa-solid fa-book' };
      default:
        return { libelle: 'Comptant', icone: 'fa-solid fa-wallet' };
    }
  });

  protected isPresaleMode = computed(() => this.isPresale() || this.isPresaleFromRoute());
  /** Identifiant de la vente courante : son changement est ce qui fait bouger le compteur des ventes en attente. */
  private readonly idVenteCourante = computed(() => this.store.currentSale()?.saleId?.id ?? null);
  private isDevisFromRoute = signal(false);
  protected isDevisMode = computed(() => this.isDevis() || this.isDevisFromRoute());
  // Scan global - file d'attente multi-scan
  /**
   * Codes scannés pas encore traités, avec leur heure d'arrivée. Tous y entrent, même pendant une mise à
   * jour de la vente : une rafale de scans n'en perd plus aucun. La file se vide un code à la fois, et
   * seulement quand la vente n'est pas en cours de mise à jour (`loading`).
   */
  private scanQueue: { code: string; at: number }[] = [];
  /** Un code est en cours de traitement : recherche, recherche de pack, ou choix du caissier. */
  private processingQueue = false;
  /** Timer d'expiration des scans en attente (évite un rejeu fantôme si loading reste bloqué). */
  private pendingScanTimer: ReturnType<typeof setTimeout> | null = null;
  /** Dernier code scanné + timestamp — pour ignorer les rebonds / doubles déclenchements. */
  private lastScan: { code: string; at: number } | null = null;
  /** Fenêtre anti-rebond : un même code reçu sous ce délai est ignoré. */
  private static readonly DEDUP_WINDOW_MS = 400;
  /** TTL d'un scan resté en file pendant un loading. */
  private static readonly PENDING_TTL_MS = 5000;
  /** Timeout HTTP de la recherche produit après scan. */
  private static readonly SCAN_SEARCH_TIMEOUT_MS = 3000;
  /** Produits proposés au choix sur un scan ambigu : autant que de touches 1 à 9. */
  private static readonly SCAN_CHOIX_MAX = 9;

  constructor() {
    // Pastilles Alt : Alt + 1/2/3 (types de vente), écoutés par handleGlobalKeyboardEvent — mêmes conditions.
    const pastilles = inject(PastillesAltService);
    effect(() => {
      const touches = ['1'];
      if (!this.isDevisMode() && this.canSaleAssurance()) {
        touches.push('2');
      }
      if (this.canSaleCarnet()) {
        touches.push('3');
      }
      pastilles.declarer(this, touches);
    });
    this.destroyRef.onDestroy(() => pastilles.retirerDeclaration(this));

    const changerNav = (e: MediaQueryListEvent): void => this.navHorizontale.set(e.matches);
    const changerEcran = (e: MediaQueryListEvent): void => this.isSmallScreen.set(e.matches);
    this.largeurNavHorizontale.addEventListener('change', changerNav);
    this.largeurEcranReduit.addEventListener('change', changerEcran);
    inject(DestroyRef).onDestroy(() => {
      this.largeurNavHorizontale.removeEventListener('change', changerNav);
      this.largeurEcranReduit.removeEventListener('change', changerEcran);
    });
    this.showStock.set(this.authorizationService.canShowStock());
    // La file de scans reprend dès que la vente n'est plus en cours de mise à jour.
    effect(() => {
      if (!this.store.loading()) {
        untracked(() => this.processNextScan());
      }
    });
    // Compteur des ventes en attente : à chaque changement de vente courante et au retour sur
    // l'onglet, plus de minuterie. Le serveur filtre sur le caissier : rien avant qu'il soit connu.
    suivreCompteurVentesEnAttente(
      () => this.idVenteCourante(),
      () => !!this.store.cashier() && !this.isPresaleMode(),
      () => this.loadPendingSalesCount(),
    );
  }

  ngOnInit(): void {
    // Le store est fourni par cet écran (lot 8) : il naît vide, aucun reset n'est nécessaire.

    // Initialiser le scanner — détection automatique USB (CDC/HID) sans requête DB
    void this.salesScanner.setup();
    // S'abonner aux codes-barres (HID ou SERIAL — interface unifiée)
    this.salesScanner.onScan$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(code => this.enqueueScan(code));
    // Cleanup du scanner à la destruction du composant
    this.destroyRef.onDestroy(() => {
      this.clearPendingScanTimer();
      this.salesScanner.teardown();
    });
    // Initialiser le caissier (utilisateur connecté)
    const currentUser = this.accountService.trackCurrentAccount()();
    if (currentUser) {
      this.store.setCashier(currentUser as IUser);
    }
    // Synchroniser le mode prevente dans le store
    this.store.setIsPresale(this.isPresale());
    // Synchroniser le mode devis dans le store
    this.store.setIsDevis(this.isDevis());
    // S'abonner au rechargement de vente (après annulation forçage stock)
    this.store.saleReloadedToEditSuccess$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      history.replaceState({}, '');
      this.iniLoadSaleForEdit();
    });

    // S'abonner à la reprise d'une vente en attente pour switcher le tab APRÈS hydratation du store
    this.store.resumePendingSaleSuccess$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      const saleType = this.store.saleType();
      if (saleType === 'ASSURANCE') {
        this.active.set('assurance');
      } else if (saleType === 'CARNET') {
        this.active.set('carnet');
      } else {
        this.active.set('comptant');
      }
      this.focusActiveTab();
    });

    // Vérifier si une caisse est ouverte
    this.hasCashRegisterOpen();

    const saleInfo = this.router.currentNavigation()?.extras?.state?.['saleInfo'] ?? history.state?.saleInfo;
    if (saleInfo) {
      const isEdit = saleInfo.isEdit;
      const saleId: SaleId = saleInfo.saleId;
      const isPresale = saleInfo.isPresale === true;
      this.isPresaleFromRoute.set(isPresale);
      this.initSaleForEditInfo.set({ saleId, isPresale, isEdit });
      this.loadSale(saleId);
    }

    // Initialiser le vendeur depuis le store ou depuis le caissier par défaut
    let currentSeller = this.store.seller();
    if (!currentSeller && currentUser) {
      currentSeller = currentUser as IUser;
      this.store.setSeller(currentSeller);
    }

    if (currentSeller) {
      this.userSeller.set(currentSeller);
      // Initialise l'afficheur client avec le nom du magasin
      this.magasinService
        .findCurrentUserMagasin()
        .then(magasin => {
          const storeName = magasin?.name || 'PHARMA SMART';
          this.customerDisplayService.initialize(storeName, currentSeller);
        })
        .catch(error => {
          console.error('Error loading store name:', error);
          this.customerDisplayService.initialize('PHARMA SMART', currentSeller);
        });
    }
  }

  ngAfterViewInit(): void {
    // Focus d'arrivée sur l'écran, décidé par l'onglet affiché (le devis ouvert par sa route,
    // notamment) — mais seulement si personne ne l'a déjà : au comptant, la recherche produit se
    // l'est donné à sa création, et le caissier y tape peut-être déjà. La reprendre refermerait sa
    // liste de suggestions (getFocus ferme le ng-select).
    this.planificateurFocus.planifier(() => {
      if (!document.activeElement || document.activeElement === document.body) {
        this.ongletActif()?.focusInitial();
      }
    });
  }
  protected loadPendingSalesCount(): void {
    this.apiService
      .countPendingSales({
        userId: this.store.cashier()?.id,
        statut: [SalesStatut.ACTIVE],
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(resp => this.countPendingSales.set(resp?.body?.toString() ?? '0'));
  }

  /**
   * Transforme la vente comptant courante en vente ASSURANCE.
   */
  protected onChangeCashSaleToVo(): void {
    this.lifecycleFacade.transformCashSaleToAssurance();
  }

  /**
   * Transforme la vente comptant courante en vente CARNET.
   */
  protected onChangeCashSaleToCarnet(): void {
    this.lifecycleFacade.transformCashSaleToCarnet();
  }

  /**
   * Recharge l'état de la caisse (appelé après ouverture de caisse depuis un composant enfant)
   */
  protected onCashRegisterStatusChanged(): void {
    // Un onglet vient d'ouvrir la caisse : elle l'est, sans attendre la confirmation du serveur.
    this.isCashRegisterOpen.set(true);
    this.cashRegisterService
      .getConnectedUserHasOpenCashRegister()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.isCashRegisterOpen.set(res.body ?? false);
        },
        error: () => {
          this.isCashRegisterOpen.set(false);
        },
      });
  }

  /**
   * Basculer vers l'onglet COMPTANT après finalisation d'une vente ASSURANCE/CARNET
   */
  protected onSwitchToComptant(): void {
    this.active.set('comptant');
    this.focusActiveTab();
  }

  /**
   * Gère les raccourcis globaux (navigation inter-onglets, ventes en attente).
   * Les F-keys contextuelles (F1-F10) sont gérées par les composants enfants.
   */
  /**
   * La frappe vient-elle d'un HUMAIN dans un champ de saisie ?
   *
   * Une douchette envoie ses caractères là où est le focus, et le détecteur HID la reconnaît
   * à sa VITESSE. Une saisie humaine rapide lui ressemble donc à s'y méprendre : un numéro de
   * bon, un montant, une quantité, un formulaire de fenêtre modale — et l'écran répondait
   * « Produit non trouvé : BON20260829 » avec un bip d'erreur, au milieu d'une saisie
   * parfaitement normale.
   *
   * La règle retenue : on ne nourrit le détecteur que si la frappe ne vise AUCUN champ, ou
   * vise la recherche produit — les deux seules situations où l'on scanne réellement. Tout
   * autre champ, y compris dans une modale, appartient à l'utilisateur.
   */
  private frappeHumaine(event: KeyboardEvent): boolean {
    const cible = event.target as HTMLElement | null;
    if (!cible) {
      return false;
    }
    if (cible.closest('.modal, .modal-content')) {
      return true;
    }
    const estUnChamp = cible instanceof HTMLInputElement || cible instanceof HTMLTextAreaElement || cible.isContentEditable;
    return estUnChamp && cible.id !== 'produitbox';
  }

  handleGlobalKeyboardEvent(event: KeyboardEvent): void {
    // 1. Raccourcis clavier (Alt+1/2/3, F11)
    // Utilise event.code (indépendant du layout clavier) pour éviter l'insertion
    // de caractères spéciaux (¹ ² ³, emoji, etc.) quand un input a le focus.
    if (event.altKey && !event.ctrlKey && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
      event.preventDefault();
      const digit = event.code.replace('Digit', '');
      // En mode devis, pas de tab assurance (Alt+2 ignoré)
      // Idem si le privilège d'action correspondant n'est pas accordé
      if ((this.isDevisMode() || !this.canSaleAssurance()) && digit === '2') {
        return;
      }
      if (!this.canSaleCarnet() && digit === '3') {
        return;
      }
      const tabMap: Record<string, string> = this.isDevisMode()
        ? { '1': 'comptant', '3': 'carnet' } // En mode devis: 1=comptant, 3=carnet
        : { '1': 'comptant', '2': 'assurance', '3': 'carnet' };
      const targetTab = tabMap[digit];
      if (targetTab) {
        this.switchToTab(targetTab);
      }
      return;
    }

    if (event.key === 'F11' && !this.isPresaleMode()) {
      event.preventDefault();
      this.openPendingSales();
      return;
    }

    // 2. Scanner global - délègue à SalesScannerService (no-op si mode SERIAL actif)
    //
    // Sauf si la frappe vient d'une fenêtre MODALE : on y remplit un formulaire (création de
    // client, autorisation, motif d'annulation), et le détecteur HID reconnaît une frappe
    // rapide comme un code-barres. L'écran répondait alors « Produit non trouvé : … » par
    // -dessus le formulaire — un message alarmant au milieu d'une saisie parfaitement normale,
    // et un bip d'erreur avec.
    if (this.frappeHumaine(event)) {
      return;
    }

    const result = this.salesScanner.processKeyEvent(event);
    if (result.isScanInProgress) {
      // Ne pas bloquer la saisie dans les inputs en mode TIMING
      // (les caractères du scanner apparaissent dans l'input, nettoyés après dispatch)
      // En mode PREFIX_SUFFIX, on peut toujours bloquer car la détection est certaine
      const activeEl = document.activeElement;
      const isInInput = activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement;
      if (!isInInput) {
        event.preventDefault();
      }
    }
  }

  /**
   * L'onglet est affiché, fondu de ngbNav terminé : son composant existe enfin, il peut prendre le focus.
   *
   * Avec les animations (le cas de tout navigateur), ngbNav ne crée le panneau du nouvel onglet qu'à la
   * fin de la transition. La demande de focus faite au changement d'onglet (focusActiveTab) passait
   * avant : l'onglet n'existait pas encore et le focus restait sur le lien du menu. L'ancien
   * `setTimeout(…, 100)` tombait par chance après la transition. Sans animation, `shown` arrive tout de
   * suite et la demande est simplement faite deux fois.
   */
  protected onOngletAffiche(): void {
    this.focusActiveTab();
  }

  /** Clic sur un onglet : ngbNav ne bascule jamais seul, le changement passe par changerTypeDeVente. */
  protected onNavChange(evt: NgbNavChangeEvent): void {
    evt.preventDefault();
    this.changerTypeDeVente(evt.nextId);
  }

  protected onSelectUser(): void {
    const seller = this.userSeller();
    if (seller) {
      this.store.setSeller(seller);
    }
  }

  // ===== Transitions entre onglets =====

  protected toggleSidebar(): void {
    this.sidebarCollapsed.update(collapsed => !collapsed);
  }

  /** Change d'écran de vente. La vente en cours reste d'abord à terminer ou à mettre en attente (bouton désactivé). */
  protected allerVers(url: string): void {
    void this.router.navigateByUrl(url);
  }

  protected previousState(): void {
    window.history.back();
  }

  /** Retour client ou clôture d'avoir sans quitter la vente : le panier en cours n'est pas touché. */
  protected openApresVente(): void {
    const ref = this.modalService.open(ApresVenteModalComponent, { centered: true, size: 'xl', scrollable: true });
    // La fenêtre est rendue hors de `app-sales-home` : elle reçoit l'accent du type de vente en entrée.
    ref.componentInstance.mode = this.comptoirMode();
    ref.componentInstance.doc = this.isPresaleMode() || this.isDevisMode();
  }

  /** Entrée ou sortie de caisse sans quitter le comptoir : le panier en cours n'est pas touché. */
  protected ouvrirMouvementCaisse(): void {
    const ref = this.modalService.open(FormTransactionComponent, { size: 'lg', backdrop: 'static', centered: true });
    ref.componentInstance.header = 'Mouvement de Caisse';
    ref.result.then(
      (paymentId: PaymentId) => {
        if (paymentId) {
          this.proposerRecuMouvement(paymentId);
        }
      },
      () => {
        /* fermé sans enregistrement */
      },
    );
  }

  /** Reçu du mouvement, après confirmation : comme l'écran des mouvements de caisse. */
  private proposerRecuMouvement(paymentId: PaymentId): void {
    this.confirmDialog.onConfirm(
      () => {
        if (this.tauriPrinterService.isRunningInTauri()) {
          this.mvtCaisseService.getEscPosReceiptForTauri(paymentId).subscribe({
            next: escpos => this.tauriPrinterService.printEscPosFromBuffer(escpos).catch(() => this.signalerEchecRecu()),
            error: () => this.signalerEchecRecu(),
          });
        } else {
          this.mvtCaisseService.printReceipt(paymentId).subscribe({ error: () => this.signalerEchecRecu() });
        }
      },
      'Reçu du mouvement de caisse',
      'Mouvement enregistré. Voulez-vous imprimer le reçu ?',
    );
  }

  private signalerEchecRecu(): void {
    this.notificationService.error("Le reçu n'a pas pu être imprimé");
  }

  protected openPendingSales(): void {
    this.pendingSalesSidebar.set(true);
  }

  protected closePendingSales(): void {
    this.pendingSalesSidebar.set(false);
  }

  protected onDrawerHide(): void {
    this.pendingSalesSidebar.set(false);
  }

  protected onSaleResumed(_sale: any): void {
    // Fermer le drawer. Le switch de tab se fait dans le handler RESUME_PENDING_SALE
    // (après hydratation du store) pour garantir que saleType est correct.
    this.pendingSalesSidebar.set(false);
  }

  private goToNextTab(toTab: any): void {
    this.store.setSelectedCustomer(null);
    this.active.set(toTab);
    this.focusActiveTab();
  }

  /**
   * Seul chemin d'un changement de type de vente, au clic comme au clavier (Alt+1/2/3) — lot 7.
   * Sans produit au panier, on bascule directement. Sinon, après confirmation :
   *   - comptant → assurance / carnet : la vente est transformée ;
   *   - assurance → carnet : elle passe en carnet, client et produits gardés ;
   *   - toute autre sortie d'une vente assurance ou carnet : elle est mise en attente, et le dit.
   * L'onglet ne change qu'une fois l'opération réussie : un refus laisse le caissier sur sa vente.
   */
  private changerTypeDeVente(versOnglet: string): void {
    const depuisOnglet = this.active();
    if (versOnglet === depuisOnglet) {
      return;
    }
    this.productFacade.setSelectedProduct(null);
    const vente = this.store.currentSale();
    if (!vente?.salesLines?.length) {
      this.goToNextTab(versOnglet);
      return;
    }
    if (this.isDevisMode()) {
      this.confirmDialog.onConfirm(
        () => {
          this.store.resetCurrentSale();
          this.goToNextTab(versOnglet);
        },
        'Changement de type de vente',
        'La proforma en cours sera perdue. Souhaitez-vous continuer ?',
      );
      return;
    }
    this.confirmDialog.onConfirm(
      () => this.executerChangementDeType(depuisOnglet, versOnglet, vente.numberTransaction),
      'Changement de type de vente',
      this.messageChangementDeType(depuisOnglet, versOnglet, vente.numberTransaction),
    );
  }

  private messageChangementDeType(depuisOnglet: string, versOnglet: string, numero?: string): string {
    if (depuisOnglet === SaleType.COMPTANT) {
      return versOnglet === SaleType.CARNET
        ? 'La vente sera transformée en vente carnet. Voulez-vous continuer ?'
        : 'La vente sera transformée en vente assurance. Voulez-vous continuer ?';
    }
    if (depuisOnglet === SaleType.ASSURANCE && versOnglet === SaleType.CARNET) {
      return 'La vente passera en carnet, avec son client et ses produits. Voulez-vous continuer ?';
    }
    return `${this.libelleVente(numero)} sera mise en attente${this.isPresaleMode() ? '' : ' (F11 pour la reprendre)'}. Voulez-vous continuer ?`;
  }

  private executerChangementDeType(depuisOnglet: string, versOnglet: string, numero?: string): void {
    const basculer = (): void => {
      this.active.set(versOnglet);
      this.focusActiveTab();
    };
    if (depuisOnglet === SaleType.COMPTANT) {
      this.store.setSelectedCustomer(null);
      if (versOnglet === SaleType.CARNET) {
        this.onChangeCashSaleToCarnet();
      } else {
        this.onChangeCashSaleToVo();
      }
      basculer();
      return;
    }
    const operation$ =
      depuisOnglet === SaleType.ASSURANCE && versOnglet === SaleType.CARNET
        ? this.lifecycleFacade.passerAssuranceEnCarnet()
        : this.paymentFacade.mettreEnAttente().pipe(
            tap(misEnAttente => {
              if (misEnAttente) {
                this.notificationService.success(
                  `${this.libelleVente(numero)} mise en attente${this.isPresaleMode() ? '' : ' — F11 pour la reprendre'}`,
                );
              }
            }),
          );
    operation$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(reussi => {
      if (reussi) {
        basculer();
      }
    });
  }

  private libelleVente(numero?: string): string {
    return numero ? `La vente n° ${numero}` : 'La vente';
  }

  /**
   * Rend le focus à l'onglet actif, qui le place lui-même (`focusInitial`) : recherche produit au
   * comptant, recherche client en assurance et carnet tant qu'aucun client n'est choisi.
   * Appelé au changement d'onglet et après les actions de l'écran (reprise, scan, chargement).
   */
  private focusActiveTab(): void {
    // Après le rendu : l'onglet qu'on vient d'activer existe, et décide seul de son focus d'ouverture.
    this.planificateurFocus.planifier(() => this.ongletActif()?.focusInitial());
  }

  /**
   * Vérifie si l'utilisateur a une caisse ouverte
   */
  private hasCashRegisterOpen(): void {
    this.cashRegisterService
      .getConnectedUserHasOpenCashRegister()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.isCashRegisterOpen.set(res.body ?? false);
        },
        error: () => {
          this.isCashRegisterOpen.set(false);
        },
      });
  }

  /**
   * Charge une vente pour édition (vente clôturée ASSURANCE/CARNET)
   *
   */
  private loadSale(saleId: SaleId): void {
    this.lifecycleFacade.loadSale(saleId);
  }

  private iniLoadSaleForEdit(): void {
    const sale = this.store.currentSale();
    const isLoading = this.store.loading();
    const error = this.store.error();

    // Si erreur de chargement
    if (error && !isLoading) {
      this.router.navigate(['/sales']);
      return;
    }

    // Si vente chargée avec succès
    if (sale && sale.saleId && !isLoading) {
      if (this.isPresaleMode() && sale.statut !== SalesStatut.PROCESSING) {
        this.store.resetCurrentSale();
        this.router.navigate(['/sales']);
        return;
      }

      if (sale.statut === SalesStatut.CLOSED) {
        this.store.resetCurrentSale();
        this.router.navigate(['/sales']);
        return;
      }
      // Basculer vers l'onglet approprié selon le type de vente
      if (sale.natureVente === 'ASSURANCE') {
        this.active.set('assurance');
      } else if (sale.natureVente === 'CARNET') {
        this.active.set('carnet');
      } else {
        this.active.set('comptant');
      }

      // Charger le vendeur si présent et pas encore défini
      if (sale.sellerId && !this.userSeller()) {
        const seller = this.userVendeurService.vendeurs().find(u => u.id === sale.sellerId);
        if (seller) {
          this.userSeller.set(seller);
        }
      }

      // Focus sur le tab actif après chargement
      this.focusActiveTab();
    }
  }

  /** Alt+1/2/3 : même chemin que le clic. */
  private switchToTab(tab: string): void {
    this.changerTypeDeVente(tab);
  }

  // ===== Scan global - file d'attente et dispatch =====

  private enqueueScan(code: string): void {
    // Anti-rebond : ignorer un code identique reçu trop vite (double trigger / rebond mécanique)
    const now = Date.now();
    if (this.lastScan && this.lastScan.code === code && now - this.lastScan.at < SalesHomeComponent.DEDUP_WINDOW_MS) {
      return;
    }
    this.lastScan = { code, at: now };
    this.scanQueue.push({ code, at: now });
    if (this.store.loading()) {
      this.armPendingScanTimer();
    }
    this.processNextScan();
  }

  /** Arme le TTL : si loading reste bloqué, on abandonne les scans plutôt que de les rejouer plus tard hors contexte. */
  private armPendingScanTimer(): void {
    if (this.pendingScanTimer) {
      return;
    }
    this.pendingScanTimer = setTimeout(() => {
      this.pendingScanTimer = null;
      this.purgerScansPerimes();
      if (this.scanQueue.length > 0) {
        this.armPendingScanTimer();
      }
    }, SalesHomeComponent.PENDING_TTL_MS);
  }

  private clearPendingScanTimer(): void {
    if (this.pendingScanTimer) {
      clearTimeout(this.pendingScanTimer);
      this.pendingScanTimer = null;
    }
  }

  /** Retire les scans restés trop longtemps en file, en le disant : le caissier doit les rescanner. */
  private purgerScansPerimes(): void {
    const limite = Date.now() - SalesHomeComponent.PENDING_TTL_MS;
    const perimes = this.scanQueue.filter(scan => scan.at < limite);
    if (perimes.length === 0) {
      return;
    }
    this.scanQueue = this.scanQueue.filter(scan => scan.at >= limite);
    this.scanAudio.beepError();
    const detail = perimes.length > 1 ? `${perimes.length} scans abandonnés` : 'Scan abandonné';
    this.notificationService.warning(`${detail} — chargement trop long, scannez à nouveau`, 'Scan');
  }

  private processNextScan(): void {
    if (this.processingQueue || this.store.loading()) {
      return;
    }
    this.purgerScansPerimes();
    const suivant = this.scanQueue.shift();
    if (!suivant) {
      this.clearPendingScanTimer();
      return;
    }
    this.processingQueue = true;
    this.searchAndDispatch(suivant.code);
  }

  /** Le code courant est traité : on passe au suivant (qui attend, si besoin, la fin du loading). */
  private libererFileDeScans(): void {
    this.processingQueue = false;
    this.processNextScan();
  }

  private searchAndDispatch(code: string): void {
    // Le code reste « en cours » tant que la suite (pack, choix du caissier) n'est pas terminée.
    let suiteAsynchrone = false;
    this.produitService
      .rechercherAuComptoir({ page: 0, size: SalesHomeComponent.SCAN_CHOIX_MAX, search: code }, false)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        timeout(SalesHomeComponent.SCAN_SEARCH_TIMEOUT_MS),
        finalize(() => {
          if (!suiteAsynchrone) {
            this.libererFileDeScans();
          }
        }),
      )
      .subscribe({
        next: res => {
          const results = res.body || [];
          if (results.length === 1) {
            this.scanAudio.beepSuccess();
            this.dispatchScannedProduct(results[0], code);
          } else if (results.length === 0) {
            // Aucun article : c'est peut-être l'étiquette d'un pack monté par l'officine.
            suiteAsynchrone = true;
            this.chercherPack(code);
          } else {
            // Plusieurs articles : rien n'est ajouté d'office, le caissier choisit.
            suiteAsynchrone = true;
            this.scanAudio.beepWarning();
            this.choisirProduitScanne(results, code);
          }
        },
        error: (err: unknown) => {
          this.scanAudio.beepError();
          if (err instanceof TimeoutError) {
            this.notificationService.error('Recherche produit trop lente — scan abandonné', 'Scan');
          } else {
            this.notificationService.error('Erreur de recherche produit', 'Scan');
          }
        },
      });
  }

  /**
   * Scan ambigu : plusieurs produits partagent le code. Le caissier choisit dans une fenêtre ; Échap ou
   * Annuler n'ajoute rien. Les scans suivants attendent la réponse.
   */
  private choisirProduitScanne(produits: ProduitSearch[], code: string): void {
    this.clearActiveInputAfterScan(code);
    const ref = this.modalService.open(ChoixProduitScanModalComponent, { centered: true, size: 'lg' });
    ref.componentInstance.code = code;
    ref.componentInstance.produits = produits;
    ref.result
      .then(
        (produit: ProduitSearch) => this.dispatchScannedProduct(produit, code),
        () => {
          /* annulé : rien n'est ajouté */
        },
      )
      .finally(() => {
        // Les scans arrivés pendant le choix n'ont pas attendu un loading bloqué : leur délai repart de zéro.
        const maintenant = Date.now();
        this.scanQueue.forEach(scan => (scan.at = maintenant));
        this.libererFileDeScans();
        this.focusActiveTab();
      });
  }

  /**
   * Le code scanné désigne-t-il un pack en vigueur ? Ses articles s'ajoutent alors au panier, chacun sur
   * sa ligne et à sa quantité ; le serveur reconnaît le pack complet et pose la remise. Un pack ne se
   * vend qu'au comptant, comme toute promotion.
   */
  private chercherPack(code: string): void {
    this.packComptoir
      .chercher(code)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.libererFileDeScans()),
      )
      .subscribe(pack => {
        if (!pack) {
          this.scanAudio.beepError();
          this.notificationService.error(`Produit non trouvé : ${code}`, 'Scan');
          return;
        }
        const creation = this.saleCreation();
        if (this.active() !== 'comptant' || this.isDevisMode() || !creation) {
          this.scanAudio.beepError();
          this.notificationService.warning(`« ${pack.libelle} » est un pack : il ne se vend qu'au comptant.`, 'Scan');
          return;
        }
        this.scanAudio.beepSuccess();
        this.clearActiveInputAfterScan(code);
        this.packComptoir.ajouter(pack, (produit, quantite) => creation.ajouterArticleDePack(produit, quantite));
      });
  }

  private dispatchScannedProduct(product: ProduitSearch, codeScan?: string): void {
    // Nettoyer l'input actif (code-barres du scanner visible dans un champ)
    this.clearActiveInputAfterScan(codeScan);

    this.ongletActif()?.onProductScanned(product, codeScan);
  }

  /**
   * Nettoie les traces du scan : reset le product-search et retire le code-barres de l'input actif
   * si ce n'est pas le champ produit (ex: champ paiement).
   */
  private clearActiveInputAfterScan(code?: string): void {
    // 1. Reset le product-search (supprime le texte code-barres + cache dropdown)
    this.ongletActif()?.productSearchComponent()?.reset();

    // 2. Si le focus est dans un autre input (ex: champ paiement), retirer le code-barres qu'y a tapé
    //    la douchette — et lui seul : un montant en cours de frappe reste en place.
    const activeEl = document.activeElement;
    if (code && (activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement)) {
      const isProductSearch = activeEl.closest('app-product-search');
      const position = activeEl.value.lastIndexOf(code);
      if (!isProductSearch && position >= 0) {
        activeEl.value = activeEl.value.slice(0, position) + activeEl.value.slice(position + code.length);
        activeEl.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }
  }
}
