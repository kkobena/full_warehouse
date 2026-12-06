import { ExportButtonComponent } from '../../../shared/ui/export-button/export-button.component';
import { ChangeDetectionStrategy, Component, ElementRef, inject, input, OnDestroy, OnInit, signal, ViewChild } from '@angular/core';
import { HttpResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';

import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';

import {
  AppSplitButtonItem,
  ButtonComponent,
  KpiItemComponent,
  KpiStripComponent,
  SelectComponent,
  ToolbarComponent,
} from '../../../shared/ui';
import { PharmaDatePickerComponent } from '../../../shared/date-picker/pharma-date-picker.component';
import { NGB_DATE_TO_ISO } from '../../../shared/util/warehouse-util';

import {
  IBasketEvolution,
  IDashboardCAEvolution,
  IDashboardCASummary,
  IPaymentMethodCA,
  IPaymentMethodSummary,
  IProductFamilyCA,
  IProductFamilySummary,
} from 'app/shared/model/report';
import { ITopProduct } from 'app/shared/model/report/top-product.model';
import { DashboardCAService } from '../services/dashboard-ca.service';
import { SalesSummaryReportService } from '../services/sales-summary-report.service';
import { IDailySalesSummary } from 'app/shared/model/report/daily-sales-summary.model';
import { libelleTypeVente, TYPE_VENTE_DEPOT } from 'app/shared/constants/type-vente.constants';
import { FinancesDashboardApiService } from '../../../features/finances/data-access/services/finances-dashboard-api.service';
import { IFinancesSummary } from '../../../features/finances/data-access/models';
import { currencySymbol, formatCurrency, formatDate, formatPercent } from 'app/shared/utils/format-utils';

import { Chart, ChartConfiguration, ChartData, registerables } from 'chart.js';
import { BlobDownloadService } from '../../../shared/services/blob-download.service';

import { DeviseDirective } from 'app/shared/utils/devise';
import { resolvePeriod } from '../../../features/dashboard/models/period';
import { PeriodPreset } from '../../../features/dashboard/models/dashboard.model';

Chart.register(...registerables);

interface PeriodOption {
  label: string;
  value: PeriodPreset | 'custom';
}

@Component({
  selector: 'app-dashboard-ca',
  templateUrl: './dashboard-ca.component.html',
  styleUrl: './dashboard-ca.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ExportButtonComponent,
    DeviseDirective,
    CommonModule,
    FormsModule,
    ButtonComponent,
    SelectComponent,
    ToolbarComponent,
    PharmaDatePickerComponent,
    RouterModule,
    KpiStripComponent,
    KpiItemComponent,
  ],
})
export default class DashboardCAComponent implements OnInit, OnDestroy {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : ce rapport est parfois atteint depuis deux menus, qui ne le nomment
   * pas de la même façon. Le titre suit celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  @ViewChild('evolutionChartCanvas') evolutionChartCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('paymentChartCanvas') paymentChartCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('familyChartCanvas') familyChartCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('basketChartCanvas') basketChartCanvas?: ElementRef<HTMLCanvasElement>;

  selectedPeriod = signal<PeriodPreset | 'custom'>('LAST_7_DAYS');
  startDate = signal<NgbDateStruct>(this.getDefaultStartDate());
  endDate = signal<NgbDateStruct>(this.dateToNgbStruct(new Date()));
  summary = signal<IDashboardCASummary | null>(null);
  topProducts = signal<ITopProduct[]>([]);
  paymentMethodData = signal<IPaymentMethodSummary[]>([]);
  productFamilyData = signal<IProductFamilySummary[]>([]);
  basketEvolution = signal<IBasketEvolution | null>(null);
  isLoading = signal<boolean>(false);
  summaryFinances = signal<IFinancesSummary | null>(null);
  periodOptions: PeriodOption[] = [
    // Mêmes bornes que le tableau de bord (`resolvePeriod`) : 7 derniers jours = J−6 → J, pas 8 jours
    { label: "Aujourd'hui", value: 'TODAY' },
    { label: 'Hier', value: 'YESTERDAY' },
    { label: '7 derniers jours', value: 'LAST_7_DAYS' },
    { label: '30 derniers jours', value: 'LAST_30_DAYS' },
    { label: 'Ce mois-ci', value: 'THIS_MONTH' },
    { label: 'Cette année', value: 'THIS_YEAR' },
    { label: 'Période personnalisée', value: 'custom' },
  ];
  // Format methods using shared utilities
  formatCurrency = formatCurrency;
  formatPercent = formatPercent;
  /**
   * Ventilation par type de vente : comptant, tiers payant, dépôt. Elle vient de la synthèse
   * quotidienne (`mv_daily_sales_summary`), agrégée sur la période affichée.
   */
  /** Formats de données du menu « PDF ▾ » : une seule entrée d'export dans la barre. */
  protected readonly exportMenuItems: AppSplitButtonItem[] = [
    { label: 'PDF', icon: 'fa-solid fa-file-pdf', command: () => this.exportToPdf() },
    { label: 'Excel', icon: 'fa-solid fa-file-excel', command: () => this.exportDailySummaryToExcel() },
    { label: 'CSV', icon: 'fa-solid fa-file', command: () => this.exportDailySummaryToCsv() },
  ];
  protected readonly typeVenteData = signal<{ typeVente: string; libelle: string; nbVentes: number; caNet: number; part: number }[]>([]);
  // Charts
  private evolutionChart?: Chart;
  private paymentChart?: Chart;
  private familyChart?: Chart;
  private basketChart?: Chart;
  private dashboardCAService = inject(DashboardCAService);
  private readonly salesSummaryService = inject(SalesSummaryReportService);
  private readonly financesDashboardApi = inject(FinancesDashboardApiService);
  private readonly blobDownloadService = inject(BlobDownloadService);
  private readonly route = inject(ActivatedRoute);

  ngOnInit(): void {
    this.appliquerPeriodeDemandee();
    this.loadDashboard();
    this.financesDashboardApi.getSummaryFinances().subscribe({
      next: res => this.summaryFinances.set(res.body),
    });
  }

  ngOnDestroy(): void {
    this.destroyCharts();
  }

  loadDashboard(): void {
    this.isLoading.set(true);

    // Load summary KPIs
    this.dashboardCAService.getOverallSummary().subscribe({
      next: (res: HttpResponse<IDashboardCASummary>) => {
        this.summary.set(res.body);
      },
      error() {
        console.error('Error loading summary');
      },
    });

    // Calculate date range based on selected period
    const { start, end } = this.getDateRange();

    this.dashboardCAService.getEvolutionData('daily', start, end).subscribe({
      next: (res: HttpResponse<IDashboardCAEvolution>) => {
        if (res.body) {
          this.createEvolutionChart(res.body);
        }
      },
      error() {
        console.error('Error loading evolution data');
      },
    });

    this.dashboardCAService.getPaymentMethodDistribution(start, end).subscribe({
      next: (res: HttpResponse<IPaymentMethodCA[]>) => {
        const data = this.aggregatePaymentMethodData(res.body ?? []);
        this.paymentMethodData.set(data);
        this.createPaymentChart(data);
      },
      error() {
        console.error('Error loading payment method data');
      },
    });

    this.salesSummaryService.getDailySalesSummary(start, end).subscribe({
      next: (res: HttpResponse<IDailySalesSummary[]>) => {
        this.typeVenteData.set(this.agregerParTypeVente(res.body ?? []));
      },
      error() {
        console.error('Error loading sales type data');
      },
    });

    this.dashboardCAService.getProductFamilyDistribution(start, end).subscribe({
      next: (res: HttpResponse<IProductFamilyCA[]>) => {
        const data = this.aggregateProductFamilyData(res.body ?? []);
        this.productFamilyData.set(data);
        this.createFamilyChart(data);
      },
      error() {
        console.error('Error loading product family data');
      },
    });

    // Load top products
    this.dashboardCAService.getTopProducts(start, end, 10).subscribe({
      next: (res: HttpResponse<ITopProduct[]>) => {
        this.topProducts.set(res.body ?? []);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        console.error('Error loading top products');
      },
    });

    // Load basket evolution (GAP-C2) — always 12 months, independent of period filter
    this.dashboardCAService.getBasketEvolution().subscribe({
      next: res => {
        this.basketEvolution.set(res.body);
        if (res.body) {
          this.createBasketChart(res.body);
        }
      },
    });
  }

  onPeriodChange(): void {
    const period = this.selectedPeriod();
    if (period !== 'custom') {
      const { start, end } = this.getDateRange();
      // `new Date('YYYY-MM-DD')` lit une date UTC : la veille à l'ouest de Greenwich
      this.startDate.set(isoVersNgb(start));
      this.endDate.set(isoVersNgb(end));
    }
    this.loadDashboard();
  }

  // Chart creation methods

  onRefresh(): void {
    this.dashboardCAService.refreshViews().subscribe({
      next: () => {
        this.loadDashboard();
      },
      error() {
        console.error('Error refreshing views');
      },
    });
  }

  exportToPdf(): void {
    const { start, end } = this.getDateRange();
    this.dashboardCAService
      .exportDashboardToPdf(start, end)

      .subscribe(resp => {
        this.blobDownloadService.downloadPdf(resp.body, 'dashboard-ca');
      });
  }

  exportDailySummaryToExcel(): void {
    const startDate = NGB_DATE_TO_ISO(this.startDate())!;
    const endDate = NGB_DATE_TO_ISO(this.endDate())!;

    this.dashboardCAService
      .exportDailySummaryToExcel(startDate, endDate)

      .subscribe(resp => {
        this.blobDownloadService.downloadExcel(resp.body, 'dashboard-ca');
      });
  }

  exportDailySummaryToCsv(): void {
    const startDate = NGB_DATE_TO_ISO(this.startDate())!;
    const endDate = NGB_DATE_TO_ISO(this.endDate())!;

    this.dashboardCAService
      .exportDailySummaryToCsv(startDate, endDate)

      .subscribe(resp => {
        this.blobDownloadService.downloadCsv(resp.body, 'dashboard-ca');
      });
  }

  private createEvolutionChart(data: IDashboardCAEvolution): void {
    if (this.evolutionChart) {
      this.evolutionChart.destroy();
    }

    if (!this.evolutionChartCanvas) {
      setTimeout(() => this.createEvolutionChart(data), 100);
      return;
    }

    const ctx = this.evolutionChartCanvas.nativeElement.getContext('2d');
    if (!ctx) {
      return;
    }

    const chartData: ChartData<'line'> = {
      labels: data.labels ?? [],
      datasets: [
        {
          label: `CA (${currencySymbol()})`,
          data: data.caValues ?? [],
          borderColor: '#2196F3',
          backgroundColor: 'rgba(33, 150, 243, 0.1)',
          tension: 0.4,
          fill: true,
        },
        {
          label: 'Nb Transactions',
          data: data.transactionCounts ?? [],
          borderColor: '#4CAF50',
          backgroundColor: 'rgba(76, 175, 80, 0.1)',
          tension: 0.4,
          yAxisID: 'y1',
        },
      ],
    };

    const config: ChartConfiguration<'line'> = {
      type: 'line',
      data: chartData,
      options: {
        responsive: true,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'top',
          },
          title: {
            display: true,
            text: "Évolution du Chiffre d'Affaires",
          },
        },
        scales: {
          y: {
            type: 'linear',
            display: true,
            position: 'left',
          },
          y1: {
            type: 'linear',
            display: true,
            position: 'right',
            grid: {
              drawOnChartArea: false,
            },
          },
        },
      },
    };

    this.evolutionChart = new Chart(ctx, config);
  }

  private createPaymentChart(data: IPaymentMethodSummary[]): void {
    if (this.paymentChart) {
      this.paymentChart.destroy();
    }

    if (!this.paymentChartCanvas) {
      setTimeout(() => this.createPaymentChart(data), 100);
      return;
    }

    const ctx = this.paymentChartCanvas.nativeElement.getContext('2d');
    if (!ctx) {
      return;
    }

    const chartData: ChartData<'pie'> = {
      labels: data.map(d => d.paymentMethod),
      datasets: [
        {
          data: data.map(d => d.montantTotal),
          backgroundColor: ['#2196F3', '#4CAF50', '#FF9800', '#F44336', '#9C27B0', '#00BCD4'],
        },
      ],
    };

    const config: ChartConfiguration<'pie'> = {
      type: 'pie',
      data: chartData,
      options: {
        responsive: true,
        plugins: {
          legend: {
            position: 'right',
          },
          title: {
            display: true,
            text: 'Répartition CA par Mode de Paiement',
          },
        },
      },
    };

    this.paymentChart = new Chart(ctx, config);
  }

  private createFamilyChart(data: IProductFamilySummary[]): void {
    if (this.familyChart) {
      this.familyChart.destroy();
    }

    if (!this.familyChartCanvas) {
      setTimeout(() => this.createFamilyChart(data), 100);
      return;
    }

    const ctx = this.familyChartCanvas.nativeElement.getContext('2d');
    if (!ctx) {
      return;
    }

    const chartData: ChartData<'bar'> = {
      labels: data.map(d => d.famille),
      datasets: [
        {
          label: `CA (${currencySymbol()})`,
          data: data.map(d => d.caTotal),
          backgroundColor: '#2196F3',
        },
        {
          label: `Marge Brute (${currencySymbol()})`,
          data: data.map(d => d.margeBrute),
          backgroundColor: '#4CAF50',
        },
      ],
    };

    const config: ChartConfiguration<'bar'> = {
      type: 'bar',
      data: chartData,
      options: {
        responsive: true,
        plugins: {
          legend: {
            position: 'top',
          },
          title: {
            display: true,
            text: 'CA par Famille de Produits',
          },
        },
      },
    };

    this.familyChart = new Chart(ctx, config);
  }

  private createBasketChart(data: IBasketEvolution): void {
    if (this.basketChart) {
      this.basketChart.destroy();
    }

    if (!this.basketChartCanvas) {
      setTimeout(() => this.createBasketChart(data), 100);
      return;
    }

    const ctx = this.basketChartCanvas.nativeElement.getContext('2d');
    if (!ctx) {
      return;
    }

    const config: ChartConfiguration<'line'> = {
      type: 'line',
      data: {
        labels: data.labels ?? [],
        datasets: [
          {
            label: `Panier moyen (${currencySymbol()})`,
            data: data.values ?? [],
            borderColor: '#2196F3',
            backgroundColor: 'rgba(33, 150, 243, 0.08)',
            tension: 0.4,
            fill: true,
            pointRadius: 3,
            pointHoverRadius: 5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: false, ticks: { font: { size: 10 } } },
          x: { ticks: { font: { size: 10 } } },
        },
      },
    };

    this.basketChart = new Chart(ctx, config);
  }

  private destroyCharts(): void {
    if (this.evolutionChart) {
      this.evolutionChart.destroy();
    }
    if (this.paymentChart) {
      this.paymentChart.destroy();
    }
    if (this.familyChart) {
      this.familyChart.destroy();
    }
    if (this.basketChart) {
      this.basketChart.destroy();
    }
  }

  /** `?du=&au=` (YYYY-MM-DD) : la période d'un lien « Détail » de l'accueil, ouverte en période personnalisée. */
  private appliquerPeriodeDemandee(): void {
    const params = this.route.snapshot.queryParamMap;
    const du = lireDateIso(params.get('du'));
    const au = lireDateIso(params.get('au'));
    if (du && au) {
      this.selectedPeriod.set('custom');
      this.startDate.set(du);
      this.endDate.set(au);
    }
  }

  /** Début des « 7 derniers jours », la période par défaut. */
  private getDefaultStartDate(): NgbDateStruct {
    return isoVersNgb(resolvePeriod('LAST_7_DAYS').start);
  }

  private dateToNgbStruct(date: Date): NgbDateStruct {
    return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
  }

  private ngbStructToDate(struct: NgbDateStruct): Date {
    return new Date(struct.year, struct.month - 1, struct.day);
  }

  private getDateRange(): { start: string; end: string } {
    const period = this.selectedPeriod();
    if (period === 'custom') {
      return { start: formatDate(this.ngbStructToDate(this.startDate())), end: formatDate(this.ngbStructToDate(this.endDate())) };
    }
    return resolvePeriod(period);
  }

  private agregerParTypeVente(
    lignes: IDailySalesSummary[],
  ): { typeVente: string; libelle: string; nbVentes: number; caNet: number; part: number | null }[] {
    const cumul = new Map<string, { nbVentes: number; caNet: number }>();
    for (const ligne of lignes) {
      const type = ligne.typeVente ?? 'Inconnu';
      const courant = cumul.get(type) ?? { nbVentes: 0, caNet: 0 };
      courant.nbVentes += ligne.nbVentes ?? 0;
      courant.caNet += ligne.caNet ?? 0;
      cumul.set(type, courant);
    }
    // Le dépôt (sorties vers le dépôt) est hors CA : la part se rapporte au CA de l'officine et le dépôt vient en dernier.
    const total = Array.from(cumul.entries())
      .filter(([typeVente]) => typeVente !== TYPE_VENTE_DEPOT)
      .reduce((somme, [, item]) => somme + item.caNet, 0);
    return Array.from(cumul.entries())
      .map(([typeVente, item]) => ({
        typeVente,
        libelle: libelleTypeVente(typeVente),
        nbVentes: item.nbVentes,
        caNet: item.caNet,
        part: typeVente === TYPE_VENTE_DEPOT ? null : total > 0 ? (item.caNet * 100) / total : 0,
      }))
      .sort((a, b) => Number(a.typeVente === TYPE_VENTE_DEPOT) - Number(b.typeVente === TYPE_VENTE_DEPOT) || b.caNet - a.caNet);
  }

  private aggregatePaymentMethodData(data: IPaymentMethodCA[]): IPaymentMethodSummary[] {
    const map = new Map<string, { total: number; count: number; code: string }>();

    data.forEach(item => {
      const key = item.paymentMethod ?? 'Unknown';
      const existing = map.get(key) || { total: 0, count: 0, code: item.paymentCode ?? '' };
      existing.total += item.montantTotal ?? 0;
      existing.count += item.nbPayments ?? 0;
      map.set(key, existing);
    });

    const totalCA = Array.from(map.values()).reduce((sum, item) => sum + item.total, 0);

    return Array.from(map.entries())
      .map(([method, data]) => ({
        paymentMethod: method,
        paymentCode: data.code,
        montantTotal: data.total,
        nbPayments: data.count,
        percentage: totalCA > 0 ? (data.total * 100) / totalCA : 0,
      }))
      .sort((a, b) => b.montantTotal - a.montantTotal);
  }

  private aggregateProductFamilyData(data: IProductFamilyCA[]): IProductFamilySummary[] {
    const map = new Map<string, { ca: number; marge: number; tauxMarge: number; count: number }>();

    data.forEach(item => {
      const key = item.famille ?? 'Non classé';
      const existing = map.get(key) || { ca: 0, marge: 0, tauxMarge: 0, count: 0 };
      existing.ca += item.caTotal ?? 0;
      existing.marge += item.margeBrute ?? 0;
      existing.count++;
      map.set(key, existing);
    });

    const totalCA = Array.from(map.values()).reduce((sum, item) => sum + item.ca, 0);

    return Array.from(map.entries())
      .map(([famille, data]) => ({
        famille,
        caTotal: data.ca,
        margeBrute: data.marge,
        tauxMargePct: data.ca > 0 ? (data.marge * 100) / data.ca : 0,
        percentage: totalCA > 0 ? (data.ca * 100) / totalCA : 0,
      }))
      .sort((a, b) => b.caTotal - a.caTotal)
      .slice(0, 10); // Top 10
  }
}

/** Date `YYYY-MM-DD` lue champ par champ : `new Date('…')` la prendrait en UTC et pourrait reculer d'un jour. */
function lireDateIso(valeur: string | null): NgbDateStruct | null {
  const correspondance = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur ?? '');
  return correspondance ? { year: +correspondance[1], month: +correspondance[2], day: +correspondance[3] } : null;
}

function isoVersNgb(iso: string): NgbDateStruct {
  const [year, month, day] = iso.split('-').map(Number);
  return { year, month, day };
}
