import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent, DataTableComponent, KpiItemComponent, KpiStripComponent, ToolbarComponent } from '../../../shared/ui';
import { ChartComponent } from 'app/shared/chart/chart.component';
import { forkJoin } from 'rxjs';

import { DashboardCAService } from '../services/dashboard-ca.service';
import { PharmaDatePickerComponent } from '../../../shared/date-picker/pharma-date-picker.component';
import { IRemisesAnalysisKpi, ITopRemiseProduit } from '../../../shared/model/report';
import { DATE_FORMAT_ISO_DATE } from '../../../shared/util/warehouse-util';
import { ChartBuilderService, ChartConfig } from '../../../shared/util/chart-builder.service';
import { formatCurrency, formatDecimal, formatNumber } from 'app/shared/utils/format-utils';

import { DeviseDirective } from 'app/shared/utils/devise';
import { injecterPeriodeDemandee } from 'app/shared/lien-detail/periode-demandee';
@Component({
  selector: 'app-remises-analysis',
  imports: [
    DeviseDirective,
    CommonModule,
    FormsModule,
    DataTableComponent,
    ChartComponent,
    PharmaDatePickerComponent,
    ButtonComponent,
    ToolbarComponent,
    KpiStripComponent,
    KpiItemComponent,
  ],
  templateUrl: './remises-analysis.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./remises-analysis.component.scss'],
})
export default class RemisesAnalysisComponent implements OnInit {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : ce rapport est parfois atteint depuis deux menus, qui ne le nomment
   * pas de la même façon. Le titre suit celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  protected readonly kpi = signal<IRemisesAnalysisKpi | null>(null);
  protected readonly topProducts = signal<ITopRemiseProduit[]>([]);
  protected readonly isLoading = signal(false);

  protected fromDate = signal<Date | null>(new Date(new Date().getFullYear(), 0, 1));
  protected toDate = signal<Date | null>(new Date());

  // `computed`, pas un appel direct à `dateToStruct()` dans le template : voir
  // date-range-filter (supprimé) pour l'explication de la boucle silencieuse évitée.
  protected readonly fromStruct = computed(() => this.dateToStruct(this.fromDate()));
  protected readonly toStruct = computed(() => this.dateToStruct(this.toDate()));

  protected chartConfig = signal<ChartConfig | null>(null);

  protected readonly tauxParticipation = computed(() => {
    const k = this.kpi();
    if (!k?.nbVentesTotal) return 0;
    return Math.round(((k.nbVentesAvecRemise ?? 0) / k.nbVentesTotal) * 100);
  });

  protected readonly formatCurrency = formatCurrency;
  protected readonly formatDecimal = formatDecimal;
  protected readonly formatNumber = formatNumber;

  private readonly svc = inject(DashboardCAService);
  private readonly chartBuilder = inject(ChartBuilderService);

  /** `?du=&au=` : période d'un lien « Détail » de l'accueil, qui remplace la période par défaut. */
  private readonly periodeDemandee = injecterPeriodeDemandee();

  ngOnInit(): void {
    if (this.periodeDemandee) {
      this.fromDate.set(this.periodeDemandee.du);
      this.toDate.set(this.periodeDemandee.au);
    }
    this.load();
  }

  protected load(): void {
    const startDate = DATE_FORMAT_ISO_DATE(this.fromDate()) ?? undefined;
    const endDate = DATE_FORMAT_ISO_DATE(this.toDate()) ?? undefined;
    if (!startDate || !endDate) return;

    this.isLoading.set(true);
    forkJoin({
      kpi: this.svc.getRemisesKpi(startDate, endDate),
      topProds: this.svc.getRemisesTopProducts(startDate, endDate, 10),
    }).subscribe({
      next: ({ kpi, topProds }) => {
        this.kpi.set(kpi.body);
        const prods = topProds.body ?? [];
        this.topProducts.set(prods);
        this.buildChart(prods);
        this.isLoading.set(false);
      },
      error: () => this.isLoading.set(false),
    });
  }

  private buildChart(data: ITopRemiseProduit[]): void {
    if (!data.length) {
      this.chartConfig.set(null);
      return;
    }
    const top5 = data.slice(0, 5);
    this.chartConfig.set(
      this.chartBuilder.barConfig(
        top5.map(p => p.libelle ?? ''),
        top5.map(p => p.montantRemise ?? 0),
        'Montant remisé',
      ),
    );
  }

  protected sharePercent(montant: number | undefined): number {
    const total = this.kpi()?.totalRemise;
    if (!total || !montant) return 0;
    return Math.round((montant / total) * 100);
  }

  protected dateToStruct(d: Date | null): NgbDateStruct | null {
    if (!d) return null;
    return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
  }

  protected structToDate(s: NgbDateStruct | null): Date | null {
    if (!s) return null;
    return new Date(s.year, s.month - 1, s.day);
  }
}
