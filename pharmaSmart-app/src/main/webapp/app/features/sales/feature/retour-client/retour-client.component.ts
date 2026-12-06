import { Component, DestroyRef, inject, OnInit, signal, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgbDateParserFormatter, NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';

import { FrenchDateParserFormatter } from '../../../../config/french-date-parser-formatter';
import { PharmaDatePickerComponent } from '../../../../shared/date-picker/pharma-date-picker.component';
import { ButtonComponent, DataTableComponent, IconFieldComponent, AppTableLazyLoadEvent, ToolbarComponent } from '../../../../shared/ui';
import { ITEMS_PER_PAGE } from '../../../../shared/constants/pagination.constants';
import {
  IRetourClient,
  ModeReglementRetour,
  MotifRetourClient,
  RetourClientApiService,
} from '../../data-access/services/retour-client-api.service';
import { DevisePipe } from 'app/shared/utils/devise';
import { CardComponent } from 'app/shared/ui';

@Component({
  selector: 'app-retour-client',
  templateUrl: './retour-client.component.html',
  styleUrl: './retour-client.component.scss',
  providers: [{ provide: NgbDateParserFormatter, useClass: FrenchDateParserFormatter }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    CommonModule,
    FormsModule,
    ButtonComponent,
    DataTableComponent,
    ToolbarComponent,
    PharmaDatePickerComponent,
    IconFieldComponent,
    DevisePipe,
  ],
})
export class RetourClientComponent implements OnInit {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : le titre de la barre suit le libellé du menu — ou son `titre_long`
   * quand la barre nomme plus longuement. Un écran atteint depuis deux menus affiche donc le nom
   * de celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  private readonly api = inject(RetourClientApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected loading = signal(false);
  protected readonly retours = signal<IRetourClient[]>([]);
  protected readonly totalItems = signal(0);
  protected readonly page = signal(0);
  protected readonly itemsPerPage = signal(ITEMS_PER_PAGE);

  protected search = '';
  protected fromDate: NgbDateStruct = this.todayNgb();
  protected toDate: NgbDateStruct = this.todayNgb();

  protected readonly motifOptions: { label: string; value: MotifRetourClient }[] = [
    { label: 'Erreur de dispensation', value: 'ERREUR_DISPENSATION' },
    { label: 'Produit défectueux', value: 'PRODUIT_DEFECTUEUX' },
    { label: 'Erreur de quantité', value: 'ERREUR_QUANTITE' },
    { label: 'Insatisfaction client', value: 'INSATISFACTION' },
    { label: 'Autre', value: 'AUTRE' },
  ];

  protected readonly modeReglementOptions: { label: string; value: ModeReglementRetour; icon: string }[] = [
    { label: 'Remboursement espèces', value: 'REMBOURSEMENT_ESPECES', icon: 'fa-solid fa-money-bill' },
    { label: 'Remboursement CB', value: 'REMBOURSEMENT_CB', icon: 'fa-solid fa-credit-card' },
    { label: 'Avoir client', value: 'AVOIR_CLIENT', icon: 'fa-solid fa-ticket' },
  ];

  ngOnInit(): void {
    this.loadPage();
  }

  protected loadPage(page?: number): void {
    const p = page ?? this.page();
    this.loading.set(true);
    this.api
      .query({
        page: p,
        size: this.itemsPerPage(),
        search: this.search || null,
        fromDate: this.ngbDateToIso(this.fromDate),
        toDate: this.ngbDateToIso(this.toDate),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.loading.set(false);
          this.totalItems.set(Number(res.headers.get('X-Total-Count')));
          this.page.set(p);
          this.retours.set(res.body ?? []);
        },
        error: () => this.loading.set(false),
      });
  }

  protected lazyLoading(event: AppTableLazyLoadEvent): void {
    if (event.first != null && event.rows != null) {
      this.page.set(event.first / event.rows);
      this.itemsPerPage.set(event.rows);
      this.loadPage(this.page());
    }
  }

  protected onSearch(): void {
    this.loadPage(0);
  }

  protected motifLabelOf(motif?: string): string {
    return this.motifOptions.find(o => o.value === motif)?.label ?? motif ?? '—';
  }

  protected modeLabelOf(mode?: string): string {
    return this.modeReglementOptions.find(o => o.value === mode)?.label ?? mode ?? '—';
  }

  protected modeIconOf(mode?: string): string {
    return this.modeReglementOptions.find(o => o.value === mode)?.icon ?? 'fa-solid fa-arrow-rotate-left';
  }

  private todayNgb(): NgbDateStruct {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
  }

  private ngbDateToIso(date: NgbDateStruct | null): string | null {
    if (!date) return null;
    return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
  }
}
