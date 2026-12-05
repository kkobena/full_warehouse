import { inject, Signal, signal } from '@angular/core';
import { ISales, ISalesLine, ProduitSearch } from '../../../../shared/model';
import { SalesStore } from '../../data-access/store/sales.store';
import { SaleProductFacade } from '../../data-access/facades/sale-product.facade';
import { CustomerDisplayService } from '../../data-access/services/customer-display.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { createSalesLineFromProduct } from '../../data-access/utils/sales-line.utils';
import { of, switchMap } from 'rxjs';
import { AlerteSanteGuardService } from '../../data-access/services/alerte-sante-guard.service';
import { SubstitutionComptoirService } from '../../data-access/services/substitution-comptoir.service';
import { PlanificateurFocus } from '../../data-access/services/planificateur-focus.service';

/**
 * Type pour les infos de produit en attente d'affichage
 */
export interface PendingDisplayProduct {
  libelle: string;
  quantity: number;
  price: number;
}

/**
 * Interface pour les composants utilisant le ProductSearch
 */
export interface ProductSearchHost {
  productSearchComponent(): { getFocus(): void; reset(): void } | undefined;

  quantityComponent(): { focusProduitControl(): void; reset(qty: number): void } | undefined;
}

/**
 * Type pour la fonction de création de vente (différente selon le type de vente)
 */
export type CreateSaleFunction = (line: ISalesLine) => void;
export type AddProductFunction = (line: ISalesLine) => void;

/**
 * Options pour la configuration du mixin de gestion produits
 */
export interface ProductHandlingConfig {
  requiresCustomer: boolean;
  customerRequiredMessage?: string;
  saleType: 'COMPTANT' | 'CARNET' | 'ASSURANCE';
}

/**
 * Contexte partagé pour les opérations de gestion de produits
 */
export interface ProductHandlingContext {
  store: InstanceType<typeof SalesStore>;
  productFacade: SaleProductFacade;
  customerDisplay: CustomerDisplayService;
  notificationService: NotificationService;
  host: ProductSearchHost;
  config: ProductHandlingConfig;
  // Signals
  selectedProduct: Signal<ProduitSearch | null>;
  currentSale: Signal<ISales | null>;
  hasCustomer?: Signal<boolean>;
  // Callbacks spécifiques au type de vente
  createSale: CreateSaleFunction;
  addProduct: AddProductFunction;
}

/**
 * Mixin pour la gestion des produits dans les composants de vente
 *
 * Fournit les méthodes communes pour :
 * - Sélection de produit
 * - Scan de code-barres
 * - Ajout de quantité
 * - Reset de la sélection
 * - Focus sur la recherche
 *
 * IMPORTANT: Le composant doit s'abonner à store.productAddedSuccess$ pour gérer
 * le reset et le focus après ajout réussi d'un produit.
 *
 * @example
 * ```typescript
 * // Dans le composant
 * private productHandling = createProductHandling({
 *   store: this.store, productFacade: this.productFacade,
 *   customerDisplay: this.customerDisplay,
 *   notificationService: this.notificationService,
 *   host: this,
 *   config: { requiresCustomer: false, saleType: 'COMPTANT' },
 *   selectedProduct: this.store.selectedProduct,
 *   currentSale: this.store.currentSale,
 *   createSale: (line) => this.lifecycleFacade.createComptantSale(line),
 *   addProduct: (line) => this.productFacade.onAddProduit(line),
 * });
 *
 * // Dans ngOnInit - OBLIGATOIRE pour le reset et l'affichage après succès
 * this.store.productAddedSuccess$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
 *   this.productHandling.updatePendingDisplay(); // Affiche le produit sur l'écran client
 *   this.productHandling.resetProductSelection();
 * });
 *
 * // Utilisation
 * onProductSelected(product: ProduitSearch | null): void {
 *   this.productHandling.onProductSelected(product);
 * }
 * ```
 */
export function createProductHandling(context: ProductHandlingContext) {
  const { store, productFacade, customerDisplay, notificationService, host, config, selectedProduct, currentSale } = context;

  // Signal pour stocker les infos du produit en attente d'affichage (après succès API)
  const pendingDisplayProduct = signal<PendingDisplayProduct | null>(null);
  // Appelé dans l'initialiseur de champ du composant : le contexte d'injection est disponible.
  const alerteSanteGuard = inject(AlerteSanteGuardService);
  const substitution = inject(SubstitutionComptoirService);
  const planificateurFocus = inject(PlanificateurFocus);
  let ordonnanceRappelee = false;

  /**
   * Prévient tôt, sans bloquer, qu'un produit sur ordonnance entre au panier : la clôture exigera l'ordonnance
   * ou le prescripteur. Le statut légal vient du produit déjà chargé par la recherche (aucun appel serveur) ;
   * un seul rappel par vente.
   */
  function rappelerOrdonnanceRequise(product: ProduitSearch): void {
    if (!currentSale()?.saleId) {
      // Pas encore de vente : ce produit ouvre la suivante.
      ordonnanceRappelee = false;
    }
    if (ordonnanceRappelee || !product.statutLegal || product.statutLegal === 'SANS_LISTE') {
      return;
    }
    ordonnanceRappelee = true;
    notificationService.warning(
      `« ${product.libelle} » est délivré sur ordonnance : pensez à associer l'ordonnance ou le prescripteur avant l'encaissement.`,
      'Ordonnance requise',
    );
  }

  /**
   * Met le focus sur le composant de recherche produit
   */
  function focusProductSearch(): void {
    planificateurFocus.planifier(() => host.productSearchComponent()?.getFocus());
  }

  /**
   * Réinitialise la sélection produit et remet le focus sur la recherche
   */
  function resetProductSelection(): void {
    // Réinitialiser le produit sélectionné
    productFacade.setSelectedProduct(null);

    // Réinitialiser le composant de recherche
    host.productSearchComponent()?.reset();

    // Réinitialiser la quantité à 1
    host.quantityComponent()?.reset(1);

    // Focus sur recherche produit
    focusProductSearch();
  }

  /**
   * Vérifie si un client est requis et présent
   */
  function checkCustomerRequired(): boolean {
    if (!config.requiresCustomer) {
      return true;
    }

    const hasCustomer = context.hasCustomer?.() ?? !!store.selectedCustomer();
    if (!hasCustomer) {
      notificationService.warning(
        config.customerRequiredMessage || "Veuillez sélectionner un client avant d'ajouter des produits",
        'Client requis',
      );
      return false;
    }
    return true;
  }

  /**
   * Gère la sélection d'un produit avec focus automatique sur la quantité
   */
  function onProductSelected(product: ProduitSearch | null): void {
    if (!product) {
      return;
    }

    // Vérifier si client requis
    if (!checkCustomerRequired()) {
      return;
    }

    productFacade.setSelectedProduct(product);

    // Focus sur quantité après sélection. La remise à 1 passe par la même file : une quantité
    // rétablie ensuite (équivalent choisi) est demandée après, donc appliquée après.
    planificateurFocus.planifier(() => {
      host.quantityComponent()?.focusProduitControl();
      host.quantityComponent()?.reset(1);
    });
  }

  /**
   * Gère le scan d'un code-barres (ajout direct avec quantité 1)
   */
  function onProductScanned(product: ProduitSearch, codeScan?: string | null): void {
    // Vérifier si client requis
    if (!checkCustomerRequired()) {
      return;
    }

    productFacade.setSelectedProduct(product);
    addProductToSale(product, 1, codeScan);
  }

  /**
   * Gère l'ajout de quantité depuis le composant de saisie
   */
  function onAddQuantity(quantity: number): void {
    const product = selectedProduct();
    if (!product || !quantity || quantity <= 0) {
      return;
    }

    addProductToSale(product, quantity);
  }

  /**
   * Ajoute un produit à la vente en cours ou crée une nouvelle vente
   * Note: Le reset et focus sont gérés via souscription à store.productAddedSuccess$ dans le composant
   */
  function addProductToSale(product: ProduitSearch, quantity: number, codeScan?: string | null): void {
    // Allergie connue du patient à une molécule du produit : rien n'est ajouté sans dérogation tracée.
    // Le patient d'une vente assurance peut être un ayant droit plutôt que l'assuré principal.
    const sale = currentSale();
    const customerId =
      store.selectedAyantDroit?.()?.id ?? sale?.ayantDroit?.id ?? sale?.ayantDroitId ?? store.selectedCustomer?.()?.id ?? sale?.customerId;
    const panierIds = (sale?.salesLines ?? []).map(l => l.produitId).filter((id): id is number => id != null);
    alerteSanteGuard
      .verifier(customerId, product)
      .pipe(switchMap(ok => (ok ? alerteSanteGuard.controler(customerId, product, panierIds) : of(false))))
      .subscribe(autorise => {
        if (autorise) {
          rappelerOrdonnanceRequise(product);
          ajouterSansControle(product, quantity, codeScan);
        } else {
          resetProductSelection();
        }
      });
  }

  /**
   * Équivalents d'une ligne du panier (le client en veut un moins cher, ou le produit a changé de disponibilité). Celui qu'on choisit
   * s'AJOUTE, avec la quantité de la ligne, par le circuit ordinaire — donc avec ses contrôles de stock et d'allergie. La ligne
   * d'origine reste : la retirer relève du droit de suppression, que le caissier exerce comme d'habitude.
   */
  function proposerEquivalents(ligne: ISalesLine): void {
    if (!ligne.produitId) {
      return;
    }
    substitution
      .choisir({
        id: ligne.produitId,
        libelle: ligne.produitLibelle ?? '',
        prixUnitaire: ligne.regularUnitPrice,
        quantite: ligne.quantityRequested,
      })
      .subscribe(produit => {
        if (!produit) {
          focusProductSearch();
          return;
        }
        addProductToSale(produit, ligne.quantityRequested ?? 1);
      });
  }

  function ajouterSansControle(product: ProduitSearch, quantity: number, codeScan?: string | null): void {
    const sale = currentSale();
    const salesLine = createSalesLineFromProduct(product, quantity, sale, codeScan);

    // Stocker les infos pour affichage APRÈS succès API (évite les problèmes de synchro en cas d'erreur ex: stock insuffisant)
    pendingDisplayProduct.set({
      libelle: product.libelle || '',
      quantity,
      price: product.regularUnitPrice || 0,
    });

    // Si pas de vente en cours, créer avec ce premier produit
    if (!sale?.saleId) {
      context.createSale(salesLine);
    } else {
      // Sinon ajouter à la vente existante
      context.addProduct(salesLine);
    }
    // Reset, focus et affichage gérés via souscription à store.productAddedSuccess$ dans le composant
  }

  /**
   * Met à jour l'affichage client avec le produit en attente et clear le signal
   * À appeler dans la souscription à productAddedSuccess$ du composant
   */
  function updatePendingDisplay(): void {
    const pending = pendingDisplayProduct();
    if (pending) {
      customerDisplay.updateDisplayForProduct(pending.libelle, pending.quantity, pending.price);
      pendingDisplayProduct.set(null);
    }
  }

  /**
   * Retourne le signal de produit en attente (lecture seule)
   */
  function getPendingDisplayProduct(): PendingDisplayProduct | null {
    return pendingDisplayProduct();
  }

  return {
    focusProductSearch,
    resetProductSelection,
    onProductSelected,
    onProductScanned,
    onAddQuantity,
    addProductToSale,
    proposerEquivalents,
    checkCustomerRequired,
    updatePendingDisplay,
    getPendingDisplayProduct,
  };
}

/**
 * Type retourné par createProductHandling
 */
export type ProductHandling = ReturnType<typeof createProductHandling>;
