import { ProduitSearch } from '../../../shared/model';
import { ProductSearchHost } from './mixins/product-handling.mixin';

/**
 * Ce que `sales-home` attend de l'onglet de vente affiché — comptant, assurance, carnet ou devis
 * (lot 10). Les quatre écrans l'implémentent : `sales-home` ne raisonne plus que sur « l'onglet
 * actif », sans `switch` sur le type de vente.
 */
export interface SaleTabHost extends ProductSearchHost {
  /** Ramène le focus sur la recherche produit de l'onglet. */
  focusProductSearch(): void;

  /**
   * Focus à l'ouverture de l'onglet (ou à son retour au premier plan). L'onglet seul en décide :
   * autrefois trois délais concurrents (100, 200, 250 ms) le tranchaient, le plus long gagnant.
   */
  focusInitial(): void;

  /** Un produit reconnu par la douchette, à ajouter à la vente de l'onglet. */
  onProductScanned(product: ProduitSearch, codeScan?: string): void;
}
