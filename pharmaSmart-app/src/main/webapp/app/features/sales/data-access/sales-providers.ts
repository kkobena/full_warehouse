import { Provider } from '@angular/core';
import { SalesStore } from './store/sales.store';
import { VenteDepotStore } from './store/vente-depot.store';
import { SalesFacade } from './facades/sales.facade';
import { SaleLifecycleFacade } from './facades/sale-lifecycle.facade';
import { SaleProductFacade } from './facades/sale-product.facade';
import { SaleCustomerFacade } from './facades/sale-customer.facade';
import { SalePaymentFacade } from './facades/sale-payment.facade';
import { VenteDepotFacade } from './facades/vente-depot.facade';
import { PackComptoirService } from './services/pack-comptoir.service';

/**
 * L'état d'un écran de vente (lot 8) : le store, les façades qui le pilotent et les services qui
 * en dépendent, fournis ENSEMBLE dans `providers` de l'écran. Chaque ouverture de l'écran — vente,
 * prévente, devis — part ainsi d'un état neuf, détruit avec lui, sans reset manuel ; et deux
 * écrans ne partagent plus rien.
 *
 * Tout ce qui injecte l'un d'eux doit vivre sous l'écran. Une modale ouverte par `NgbModal`
 * dépend de l'injecteur racine : lui passer `injector` à `open` si elle en a besoin.
 */
export function provideSalesState(): Provider[] {
  return [SalesStore, SaleLifecycleFacade, SaleProductFacade, SaleCustomerFacade, SalePaymentFacade, SalesFacade, PackComptoirService];
}

/** Même principe pour l'écran de vente dépôt. */
export function provideVenteDepotState(): Provider[] {
  return [VenteDepotStore, VenteDepotFacade];
}
