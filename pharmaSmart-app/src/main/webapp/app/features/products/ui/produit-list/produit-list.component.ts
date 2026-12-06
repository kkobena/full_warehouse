import { Component, computed, effect, input, output, signal, ChangeDetectionStrategy } from '@angular/core';
import { injectTableRows } from 'app/shared/utils';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDropdown, NgbDropdownItem, NgbDropdownMenu, NgbDropdownToggle, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { AppTableLazyLoadEvent, BadgeComponent, CheckboxComponent, DataTableComponent } from 'app/shared/ui';
import { IProduit } from 'app/shared/model/produit.model';
import { EtaProduitComponent } from 'app/shared/eta-produit/eta-produit.component';
import { BadgePromoComponent } from '../../../promotion/ui/badge-promo/badge-promo.component';
import { IPromotionArticle } from '../../../promotion/models/promotion.model';

export type ProduitMenuAction =
  | 'view'
  | 'edit'
  | 'print-label'
  | 'commander'
  | 'generiques'
  | 'add-detail'
  | 'decondition'
  | 'prix-reference'
  | 'saisir-lots'
  | 'suspend'
  | 'activate'
  | 'archive'
  | 'delete'
  | 'clone-rayon';

interface MenuEntry {
  label: string;
  icon: string;
  action: ProduitMenuAction;
  disabled?: boolean;
  danger?: boolean;
  separatorBefore?: boolean;
}

@Component({
  selector: 'app-produit-list',
  templateUrl: './produit-list.component.html',
  styleUrls: ['./produit-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    DataTableComponent,
    BadgeComponent,
    CheckboxComponent,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
    NgbTooltip,
    EtaProduitComponent,
    BadgePromoComponent,
  ],
})
export class ProduitListComponent {
  readonly produits = input.required<IProduit[]>();
  readonly totalItems = input<number>(0);
  /** Pass a positive number to override; 0 (default) = auto-compute from viewport. */
  readonly rows = input<number>(0);
  readonly loading = input<boolean>(false);
  readonly selectedProduit = input<IProduit | null>(null);
  readonly clearSelectionTrigger = input<number>(0);
  readonly canCreate = input<boolean>(true);
  readonly canEdit = input<boolean>(true);
  /** Produits épinglés à la grille du comptoir : l'état de la case « Favori » de chaque ligne. */
  readonly favorisIds = input<ReadonlySet<number>>(new Set<number>());
  /** Articles en promotion aujourd'hui dans le magasin : la pastille « PROMO » à côté du libellé. */
  readonly promotions = input<ReadonlyMap<number, IPromotionArticle>>(new Map());
  readonly canDelete = input<boolean>(true);

  readonly produitSelected = output<IProduit>();
  readonly lazyLoad = output<AppTableLazyLoadEvent>();
  readonly editRequested = output<IProduit>();
  /** Case « Favori » cochée ou décochée : épingler ou retirer le produit de la grille du comptoir. */
  readonly favoriChanged = output<{ produit: IProduit; favori: boolean }>();
  readonly deleteRequested = output<IProduit>();
  readonly menuAction = output<{ action: ProduitMenuAction; produit: IProduit }>();
  readonly selectionChanged = output<IProduit[]>();

  private readonly autoRows = injectTableRows({ overhead: 220 });
  protected readonly effectiveRows = computed(() => {
    const r = this.rows();
    return r > 0 ? r : this.autoRows();
  });

  protected selectedIds = signal<Set<number>>(new Set());
  protected allSelected = computed(() => {
    const ids = this.selectedIds();
    const produits = this.produits();
    return produits.length > 0 && produits.every(p => ids.has(p.id!));
  });

  constructor() {
    effect(() => {
      // Reset selection when parent triggers it (page change, filter, explicit clear)
      void this.clearSelectionTrigger();
      this.selectedIds.set(new Set());
    });
  }

  protected onRowClick(produit: IProduit): void {
    this.produitSelected.emit(produit);
  }

  protected estFavori(produit: IProduit): boolean {
    return produit.id != null && this.favorisIds().has(produit.id);
  }

  protected toggleCheckbox(produit: IProduit): void {
    const id = produit.id!;
    this.selectedIds.update(ids => {
      const next = new Set(ids);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    this.emitSelection();
  }

  protected toggleAll(): void {
    if (this.allSelected()) {
      this.selectedIds.set(new Set());
    } else {
      this.selectedIds.set(new Set(this.produits().map(p => p.id!)));
    }
    this.emitSelection();
  }

  protected isChecked(produit: IProduit): boolean {
    return this.selectedIds().has(produit.id!);
  }

  private emitSelection(): void {
    const ids = this.selectedIds();
    this.selectionChanged.emit(this.produits().filter(p => ids.has(p.id!)));
  }

  protected onMenuAction(produit: IProduit, action: ProduitMenuAction): void {
    if (action === 'edit') {
      this.editRequested.emit(produit);
    } else if (action === 'delete') {
      this.deleteRequested.emit(produit);
    } else {
      this.menuAction.emit({ action, produit });
    }
  }

  protected stockSeverity(produit: IProduit): 'success' | 'warn' | 'danger' | 'secondary' {
    const qty = produit.totalQuantity ?? 0;
    const seuil = produit.seuilMini ?? 0;
    if (qty <= 0) return 'danger';
    if (seuil > 0 && qty < seuil) return 'warn';
    return 'success';
  }

  protected tauxMarge(produit: IProduit): number | null {
    const pv = produit.regularUnitPrice;
    const pa = produit.costAmount;
    if (!pv || pv === 0 || pa == null) return null;
    return Math.round(((pv - pa) / pv) * 100);
  }

  protected joursStock(produit: IProduit): number | null {
    const v = produit.couvertureStockJours;
    if (v == null || v < 0) return null;
    return v;
  }

  protected classeLabel(classe?: string): string {
    if (!classe) return '—';
    return classe.replace('_', '+');
  }

  protected menuItemsFor(produit: IProduit): MenuEntry[] {
    const hasRealRayon = produit.rayonProduits?.some(rp => rp.codeRayon !== 'SANS') ?? false;
    const isDisabled = produit.status === 'DISABLE';
    const items: MenuEntry[] = [{ label: 'Voir le détail', icon: 'fa-solid fa-eye', action: 'view' }];

    if (this.canEdit()) {
      items.push({ label: 'Éditer', icon: 'fa-solid fa-pencil', action: 'edit', disabled: isDisabled });
    }

    items.push({ label: 'Imprimer étiquette', icon: 'fa-solid fa-tag', action: 'print-label', separatorBefore: true });
    items.push({
      label: 'Tarifs assurance',
      icon: 'fa-solid fa-euro-sign',
      action: 'prix-reference',
      disabled: isDisabled,
      separatorBefore: true,
    });
    items.push({
      label: hasRealRayon ? 'Cloner vers un autre stockage' : 'Assigner un emplacement',
      icon: hasRealRayon ? 'fa-solid fa-copy' : 'fa-solid fa-location-pin',
      action: 'clone-rayon',
      disabled: isDisabled,
      separatorBefore: true,
    });

    if (this.canEdit()) {
      items.push({
        label: 'Saisir un lot',
        icon: 'fa-solid fa-tag',
        action: 'saisir-lots',
        disabled: isDisabled || (produit.totalQuantity ?? 0) <= 0,
        separatorBefore: true,
      });

      if (produit.deconditionnable) {
        items.push({
          label: 'Configurer le détail',
          icon: 'fa-solid fa-sliders',
          action: 'add-detail',
          disabled: isDisabled,
          separatorBefore: true,
        });
        items.push({
          label: 'Déconditionner',
          icon: 'fa-solid fa-box',
          action: 'decondition',
          disabled: isDisabled || (produit.totalQuantity ?? 0) <= 0 || produit.produits.length === 0,
        });
      }

      items.push(
        isDisabled
          ? { label: 'Réactiver', icon: 'fa-solid fa-play', action: 'activate', separatorBefore: true }
          : { label: 'Mettre en veille', icon: 'fa-solid fa-pause', action: 'suspend', separatorBefore: true },
      );
    }

    if (this.canDelete()) {
      items.push({
        label: 'Supprimer',
        icon: 'fa-solid fa-trash',
        action: 'delete',
        danger: true,
        // Le garde-fou sur le stock ne concerne que les produits encore actifs : un produit
        // désactivé (ex. archivé après une fusion) doit rester supprimable même avec un
        // reliquat de stock résiduel — le backend refuse de toute façon la suppression s'il
        // est réellement référencé par des mouvements (ventes, commandes...).
        disabled: !isDisabled && (produit.totalQuantity ?? 0) > 0,
        separatorBefore: true,
      });
    }

    return items;
  }
}
