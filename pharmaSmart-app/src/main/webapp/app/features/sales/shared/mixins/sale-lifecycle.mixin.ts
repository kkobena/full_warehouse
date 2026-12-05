import { DestroyRef, Injector, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SalesStore } from '../../data-access/store/sales.store';
import { ProductHandling } from './product-handling.mixin';
import { PanierFocusService } from '../../data-access/services/panier-focus.service';

/**
 * Contexte pour le mixin de cycle de vie des ventes
 */
export interface SaleLifecycleContext {
  store: InstanceType<typeof SalesStore>;
  destroyRef: DestroyRef;
  productHandling: ProductHandling;
  resetForNewSale: () => void;
  /** Extra callback after product added (e.g., emit output event) */
  onProductAddedExtra?: () => void;
  /**
   * Handler for resumePendingSaleSuccess$.
   * - undefined → subscribe with default behavior (focusProductSearch)
   * - false → don't subscribe
   * - () => void → subscribe with custom handler
   */
  onResumePendingSale?: (() => void) | false;
}

/**
 * Mixin pour les subscriptions communes du cycle de vie des ventes
 *
 * sale-creation, sale-carnet, sale-assurance et sale-devis.
 *
 * @example
 * ```typescript
 * private lifecycle = createSaleLifecycle({
 *   store: this.store,
 *   destroyRef: this.destroyRef,
 *   productHandling: this.productHandling,
 *   resetForNewSale: () => this.resetForNewSale(),
 * });
 *
 * ngOnInit(): void {
 *   this.lifecycle.initializeSubscriptions();
 *   // ... component-specific init
 * }
 * ```
 */
export function createSaleLifecycle(context: SaleLifecycleContext) {
  const { store, destroyRef, productHandling, resetForNewSale } = context;
  // Appelé dans l'initialiseur de champ du composant : le contexte d'injection est disponible.
  const panierFocus = inject(PanierFocusService);
  const injector = inject(Injector);

  /**
   * Initialise toutes les souscriptions communes du cycle de vie
   * Doit être appelé dans ngOnInit()
   */
  function initializeSubscriptions(): void {
    store.standbySuccess$.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      resetForNewSale();
    });

    store.productAddedSuccess$.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      productHandling.updatePendingDisplay();
      productHandling.resetProductSelection();
      context.onProductAddedExtra?.();
    });

    store.lineUpdatedSuccess$.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      // Une correction faite au clavier dans la grille (↑/↓, +/-, Ctrl+↑/↓) reste dans la grille ;
      // toute autre validation ramène, comme toujours, le focus sur la recherche produit.
      if (panierFocus.consommer()) {
        return;
      }
      productHandling.focusProductSearch();
    });

    store.lineRemovedSuccess$.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      productHandling.focusProductSearch();
    });

    store.remiseUpdatedSuccess$.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      productHandling.focusProductSearch();
    });

    store.saleReloadedSuccess$.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      productHandling.resetProductSelection();
    });

    store.cancelSaleSuccess$.pipe(takeUntilDestroyed(destroyRef)).subscribe(() => {
      resetForNewSale();
    });

    if (context.onResumePendingSale !== false) {
      const reprendre = (): void => {
        if (context.onResumePendingSale) {
          context.onResumePendingSale();
        } else {
          productHandling.focusProductSearch();
        }
      };
      store.resumePendingSaleSuccess$.pipe(takeUntilDestroyed(destroyRef)).subscribe(reprendre);

      // Reprendre une vente d'un autre type fait basculer d'onglet APRÈS l'événement : l'onglet
      // (détruit quand on le quitte) naît trop tard pour le recevoir, le bus ne rejouant rien
      // (lot 6). Il le lit donc à sa création, et y répond une fois rendu — son en-tête assurance
      // et son champ de recherche existent alors.
      if (store.lastEvent()?.type === 'RESUME_PENDING_SALE') {
        afterNextRender(reprendre, { injector });
      }
    }
  }

  return {
    initializeSubscriptions,
  };
}

/**
 * Type retourné par createSaleLifecycle
 */
export type SaleLifecycle = ReturnType<typeof createSaleLifecycle>;
