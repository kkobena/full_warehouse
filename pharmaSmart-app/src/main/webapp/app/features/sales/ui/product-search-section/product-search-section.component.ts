import { PastilleAltDirective } from '../pastilles-alt/pastille-alt.directive';
import { NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { FavoriEtoileComponent } from '../favori-etoile/favori-etoile.component';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { ProductSearchComponent } from '../product-search/product-search.component';
import { ButtonComponent, InputNumberComponent, ToucheComponent } from '../../../../shared/ui';
import { ProduitSearch } from '../../../../shared/model';
import { DevisePipe } from 'app/shared/utils/devise';
import { SubstitutionComptoirService } from '../../data-access/services/substitution-comptoir.service';
import { PlanificateurFocus } from '../../data-access/services/planificateur-focus.service';

@Component({
  selector: 'app-product-search-section',
  templateUrl: './product-search-section.component.html',
  styleUrls: ['./product-search-section.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    PastilleAltDirective,
    CommonModule,
    FormsModule,
    ProductSearchComponent,
    InputNumberComponent,
    ButtonComponent,
    DevisePipe,
    FavoriEtoileComponent,
    NgbTooltip,
    ToucheComponent,
  ],
})
export class ProductSearchSectionComponent {
  autofocus = input<boolean>(false);
  /** Colle la section à son parent par le haut (le mixin de style lui laisse 0,75 rem de marge). */
  sansMargeHaute = input<boolean>(false);
  selectedProduct = input<ProduitSearch | null>(null);
  requiresCustomer = input<boolean>(false);
  hasCustomer = input<boolean>(true);
  showStock = input<boolean>(false);
  saleType = input<'COMPTANT' | 'CARNET' | 'ASSURANCE'>('COMPTANT');
  /** Message affiché quand un client doit d'abord être choisi (ventes assurance et carnet). */
  customerRequiredMessage = input<string>("Sélectionnez un client avant d'ajouter un produit");

  productSelected = output<ProduitSearch | null>();
  productScanned = output<ProduitSearch>();
  /** Relaie un code scanné qui ne désigne aucun article (l'étiquette d'un pack, peut-être). */
  codeInconnu = output<string>();
  onKeyEnter = output<boolean>();
  addQuantite = output<number>();

  private produitboxRef = viewChild<ProductSearchComponent>('produitbox');
  private quantityBoxRef = viewChild<InputNumberComponent>('quantityBox');

  protected readonly quantite = signal<number | null>(null);

  /** Anticipe la rupture : la quantité tapée dépasse le stock rayon, avant l'ajout et non dans le panier. */
  protected readonly depasseStock = computed(() => {
    const stock = this.selectedProduct()?.totalQuantity ?? null;
    return stock != null && Number(this.quantite() ?? 0) > stock;
  });

  /** Le produit choisi n'a plus rien au rayon : de quoi proposer un équivalent avant même de taper une quantité. */
  protected readonly enRupture = computed(() => {
    const produit = this.selectedProduct();
    return !!produit && (produit.totalQuantity ?? 0) <= 0;
  });

  private readonly substitution = inject(SubstitutionComptoirService);
  private readonly planificateurFocus = inject(PlanificateurFocus);

  /**
   * Un client est requis et manque : la recherche est grisée AVANT la frappe, avec la raison affichée,
   * plutôt qu'un toast quand le produit est déjà saisi.
   */
  protected rechercheBloquee = computed(() => this.requiresCustomer() && !this.hasCustomer());

  protected quantityIsValid = computed(() => {
    if (this.requiresCustomer()) {
      return !!this.selectedProduct() && this.hasCustomer();
    }
    return !!this.selectedProduct();
  });

  protected quantityIsDisabled = computed(() => {
    if (this.requiresCustomer()) {
      return !this.selectedProduct() || !this.hasCustomer();
    }
    return false;
  });

  getFocus(): void {
    this.produitboxRef()?.getFocus();
  }

  reset(): void {
    this.produitboxRef()?.reset();
  }

  afficherProduit(produit: ProduitSearch): void {
    this.produitboxRef()?.afficher(produit);
  }

  focusProduitControl(): void {
    // Demandé depuis une action déjà planifiée, il part au cycle suivant : la quantité que cette
    // action vient de poser est alors rendue, et c'est elle que select() surligne.
    this.planificateurFocus.planifier(() => {
      this.quantityBoxRef()?.focus();
      this.quantityBoxRef()?.select();
    });
  }

  resetQuantity(qty: number): void {
    this.quantite.set(qty || null);
  }

  /**
   * Ouvre les équivalents en stock du produit choisi ; celui qu'on retient prend sa place dans la recherche, avec la quantité déjà
   * tapée. L'ajout au panier reste un geste à part (Entrée), comme pour tout produit sélectionné.
   */
  protected chercherEquivalents(): void {
    const produit = this.selectedProduct();
    if (!produit) {
      return;
    }
    const quantite = this.quantite();
    this.substitution
      .choisir({ id: produit.id, libelle: produit.libelle, prixUnitaire: produit.regularUnitPrice, quantite })
      .subscribe(choisi => {
        if (!choisi) {
          return;
        }
        this.afficherProduit(choisi);
        this.productSelected.emit(choisi);
        // L'écran remet la quantité à 1 à chaque sélection, par la file du focus : demandé après, le
        // rétablissement passe après.
        if (quantite && quantite > 1) {
          this.planificateurFocus.planifier(() => this.resetQuantity(quantite));
        }
      });
  }

  protected ajouterQuantite(): void {
    const valeur = this.quantite();
    if (this.quantityIsValid() && valeur != null) {
      this.addQuantite.emit(valeur);
    }
  }
}
