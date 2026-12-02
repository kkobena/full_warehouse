import { ChangeDetectionStrategy, Component, inject, input, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';

import { NgbNavModule, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';

import { ITopProduct } from 'app/shared/model/report/top-product.model';
import { TopProductsReportService } from '../services/top-products-report.service';
import { DATE_FORMAT_ISO_DATE, retriveMonthLabel } from '../../../shared/util/warehouse-util';
import { DeviseDirective } from 'app/shared/utils/devise';
import {
  BadgeComponent,
  ButtonComponent,
  DataTableComponent,
  KpiItemComponent,
  KpiStripComponent,
  MonthPickerComponent,
  NavTabsComponent,
  SelectComponent,
  ToolbarComponent,
} from '../../../shared/ui';
import { dansUnSeulMois, injecterPeriodeDemandee } from 'app/shared/lien-detail/periode-demandee';

interface ITopProductRanked extends ITopProduct {
  rankDelta: number | null; // null = produit nouveau ce mois (absent M-1)
}

@Component({
  selector: 'app-top-products',
  templateUrl: './top-products.component.html',
  styleUrls: ['./top-products.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NgbTooltip,
    DeviseDirective,
    CommonModule,
    FormsModule,
    NgbNavModule,
    NavTabsComponent,
    BadgeComponent,
    ButtonComponent,
    DataTableComponent,
    MonthPickerComponent,
    SelectComponent,
    ToolbarComponent,
    KpiStripComponent,
    KpiItemComponent,
  ],
})
export default class TopProductsComponent implements OnInit {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : ce rapport est parfois atteint depuis deux menus, qui ne le nomment
   * pas de la même façon. Le titre suit celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  protected topProductsByRevenue = signal<ITopProductRanked[]>([]);
  protected topProductsByQuantity = signal<ITopProductRanked[]>([]);
  protected isLoading = signal<boolean>(false);
  protected selectedMonth = signal<Date | null>(null);
  protected limit = signal<number>(20);

  protected limitOptions = [
    { label: 'Top 10', value: 10 },
    { label: 'Top 20', value: 20 },
    { label: 'Top 50', value: 50 },
    { label: 'Top 100', value: 100 },
  ];

  private readonly topProductsService = inject(TopProductsReportService);

  /** `?du=&au=` : période d'un lien « Détail » de l'accueil, lue si elle tient dans un mois (rapport mensuel). */
  private readonly periodeDemandee = injecterPeriodeDemandee();

  ngOnInit(): void {
    // Rapport mensuel : une période sur plusieurs mois ne se résume pas à l'un d'eux, le mois courant reste.
    const reference = this.periodeDemandee && dansUnSeulMois(this.periodeDemandee) ? this.periodeDemandee.du : new Date();
    const firstDayOfMonth = new Date(reference.getFullYear(), reference.getMonth(), 1);
    this.selectedMonth.set(firstDayOfMonth);
    this.loadTopProducts();
  }

  getMonthLabel(): string {
    if (!this.selectedMonth()) {
      return '';
    }
    return retriveMonthLabel(this.selectedMonth());
  }

  protected loadTopProducts(): void {
    if (!this.selectedMonth()) {
      return;
    }

    this.isLoading.set(true);
    const monthStr = this.formatDate(this.selectedMonth()!);
    const prevDate = new Date(this.selectedMonth()!);
    prevDate.setMonth(prevDate.getMonth() - 1);
    const prevMonthStr = this.formatDate(prevDate);
    const limit = this.limit();

    forkJoin({
      currRevenue: this.topProductsService.getTopProductsByRevenue(monthStr, limit),
      prevRevenue: this.topProductsService.getTopProductsByRevenue(prevMonthStr, limit),
      currQty: this.topProductsService.getTopProductsByQuantity(monthStr, limit),
      prevQty: this.topProductsService.getTopProductsByQuantity(prevMonthStr, limit),
    }).subscribe({
      next: ({ currRevenue, prevRevenue, currQty, prevQty }) => {
        const prevRevenueRanks = this.buildRankMap(prevRevenue.body ?? []);
        const prevQtyRanks = this.buildRankMap(prevQty.body ?? []);
        this.topProductsByRevenue.set(this.applyRankDeltas(currRevenue.body ?? [], prevRevenueRanks));
        this.topProductsByQuantity.set(this.applyRankDeltas(currQty.body ?? [], prevQtyRanks));
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }

  // Les trois totaux décrivent le MÊME palmarès, celui du chiffre d'affaires : la quantité se

  protected onFilterChange(): void {
    this.loadTopProducts();
  }

  // lisait sur le palmarès par quantité, donc sur d'autres produits que le CA affiché à côté.
  protected getTotalRevenue(): number {
    return this.topProductsByRevenue().reduce((sum, p) => sum + (p.caGenere || 0), 0);
  }

  protected getTotalQuantity(): number {
    return this.topProductsByRevenue().reduce((sum, p) => sum + (p.qteVendue || 0), 0);
  }

  protected getTotalSales(): number {
    return this.topProductsByRevenue().reduce((sum, p) => sum + (p.nbVentes || 0), 0);
  }

  private buildRankMap(products: ITopProduct[]): Map<number, number> {
    const map = new Map<number, number>();
    products.forEach((p, i) => {
      if (p.produitId) {
        map.set(p.produitId, i + 1);
      }
    });
    return map;
  }

  private applyRankDeltas(products: ITopProduct[], prevRanks: Map<number, number>): ITopProductRanked[] {
    return products.map((p, i) => ({
      ...p,
      rankDelta: p.produitId != null && prevRanks.has(p.produitId) ? prevRanks.get(p.produitId)! - (i + 1) : null,
    }));
  }

  private formatDate(date: Date): string {
    return DATE_FORMAT_ISO_DATE(date);
  }
}
