import { Component, computed, inject, OnInit, signal, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';

import { FactureApiService } from '../../../features/facturation/data-access/services/facture-api.service';
import { PharmaDatePickerComponent } from '../../../shared/date-picker/pharma-date-picker.component';
import { ButtonComponent, KpiItemComponent, KpiStripComponent, ToolbarComponent } from '../../../shared/ui';
import { IFacturationKpi } from '../../../features/facturation/data-access/models';
import { DATE_FORMAT_ISO_DATE } from '../../../shared/util/warehouse-util';
import { formatCurrency, formatDecimal, formatNumber } from 'app/shared/utils/format-utils';

import { DeviseDirective } from 'app/shared/utils/devise';
import { injecterPeriodeDemandee } from 'app/shared/lien-detail/periode-demandee';
@Component({
  selector: 'app-taux-recouvrement-tp',
  imports: [
    DeviseDirective,
    CommonModule,
    FormsModule,
    PharmaDatePickerComponent,
    ButtonComponent,
    ToolbarComponent,
    KpiStripComponent,
    KpiItemComponent,
  ],
  templateUrl: './taux-recouvrement-tp.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./taux-recouvrement-tp.component.scss'],
})
export default class TauxRecouvrementTpComponent implements OnInit {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : ce rapport est parfois atteint depuis deux menus, qui ne le nomment
   * pas de la même façon. Le titre suit celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  protected readonly kpi = signal<IFacturationKpi | null>(null);
  protected readonly isLoading = signal(false);

  protected fromDate = signal<Date | null>(new Date(new Date().getFullYear(), 0, 1));
  protected toDate = signal<Date | null>(new Date());

  // `computed`, pas un appel direct à `dateToStruct()` dans le template : voir
  // date-range-filter (supprimé) pour l'explication de la boucle silencieuse évitée.
  protected readonly fromStruct = computed(() => this.dateToStruct(this.fromDate()));
  protected readonly toStruct = computed(() => this.dateToStruct(this.toDate()));

  protected readonly tauxColor = computed(() => {
    const t = this.kpi()?.tauxRecouvrement ?? 0;
    if (t >= 80) return 'text-success';
    if (t >= 50) return 'text-warning';
    return 'text-danger';
  });

  protected readonly tauxIcon = computed(() => {
    const t = this.kpi()?.tauxRecouvrement ?? 0;
    if (t >= 80) return 'fa-solid fa-circle-check text-success';
    if (t >= 50) return 'fa-solid fa-triangle-exclamation text-warning';
    return 'fa-solid fa-circle-xmark text-danger';
  });

  protected readonly formatCurrency = formatCurrency;
  protected readonly formatDecimal = formatDecimal;
  protected readonly formatNumber = formatNumber;

  private readonly svc = inject(FactureApiService);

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
    this.isLoading.set(true);
    this.svc
      .getKpi({
        fromDate: DATE_FORMAT_ISO_DATE(this.fromDate()) ?? undefined,
        toDate: DATE_FORMAT_ISO_DATE(this.toDate()) ?? undefined,
      })
      .subscribe({
        next: res => {
          this.kpi.set(res.body);
          this.isLoading.set(false);
        },
        error: () => this.isLoading.set(false),
      });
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
