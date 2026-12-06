import { Component, DestroyRef, effect, inject, OnInit, signal, ChangeDetectionStrategy, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgbDateParserFormatter, NgbDateStruct, NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';

import { FrenchDateParserFormatter } from '../../../../config/french-date-parser-formatter';
import { PharmaDatePickerComponent } from '../../../../shared/date-picker/pharma-date-picker.component';
import { ITEMS_PER_PAGE } from '../../../../shared/constants/pagination.constants';
import {
  BadgeComponent,
  ButtonComponent,
  DataTableComponent,
  IconFieldComponent,
  AppTableLazyLoadEvent,
  SelectComponent,
  ToolbarComponent,
} from '../../../../shared/ui';
import {
  AvoirClientApiService,
  AvoirClientStatut,
  IAvoirClientDocument,
  ModeClotureAvoir,
} from '../../data-access/services/avoir-client-api.service';
import { SaleToolbarService } from '../../data-access/services/sale-toolbar.service';
import { CloturerAvoirModalComponent } from '../../ui/cloturer-avoir-modal/cloturer-avoir-modal.component';

import { DeviseDirective } from 'app/shared/utils/devise';
import { CardComponent } from 'app/shared/ui';
@Component({
  selector: 'app-avoirs-client-list',
  templateUrl: './avoirs-client-list.component.html',
  styleUrl: './avoirs-client-list.component.scss',
  providers: [{ provide: NgbDateParserFormatter, useClass: FrenchDateParserFormatter }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CardComponent,
    DeviseDirective,
    CommonModule,
    FormsModule,
    ButtonComponent,
    DataTableComponent,
    ToolbarComponent,
    PharmaDatePickerComponent,
    IconFieldComponent,
    SelectComponent,
    BadgeComponent,
    NgbTooltip,
  ],
})
export class AvoirsClientListComponent implements OnInit {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : le titre de la barre suit le libellé du menu — ou son `titre_long`
   * quand la barre nomme plus longuement. Un écran atteint depuis deux menus affiche donc le nom
   * de celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  private readonly api = inject(AvoirClientApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modalService = inject(NgbModal);
  private readonly toolbarService = inject(SaleToolbarService);

  protected loading = signal(false);
  protected statut = signal<AvoirClientStatut | null>('OUVERT');

  protected documents = signal<IAvoirClientDocument[]>([]);
  protected readonly documentsTotal = signal(0);
  protected readonly documentsPage = signal(0);
  protected readonly itemsPerPage = signal(ITEMS_PER_PAGE);

  protected readonly search = signal('');
  protected fromDate: NgbDateStruct = this.todayNgb();
  protected toDate: NgbDateStruct = this.todayNgb();

  protected readonly statutOptions: { label: string; value: AvoirClientStatut | null }[] = [
    { label: 'Tout', value: null },
    { label: 'Ouverts', value: 'OUVERT' },
    { label: 'Clôturés', value: 'CLOTURE' },
    { label: 'Expirés', value: 'EXPIRE' },
  ];

  protected readonly modeClotureOptions: { label: string; value: ModeClotureAvoir; icon: string }[] = [
    { label: 'Remboursement espèces', value: 'REMBOURSEMENT_ESPECES', icon: 'fa-solid fa-money-bill' },
    { label: 'Remboursement CB', value: 'REMBOURSEMENT_CB', icon: 'fa-solid fa-credit-card' },
    { label: "Bon d'avoir", value: 'BON_AVOIR', icon: 'fa-solid fa-ticket' },
    { label: 'Retour produit', value: 'RETOUR_PRODUIT', icon: 'fa-solid fa-rotate-left' },
    { label: 'Compensation vente', value: 'COMPENSATION_VENTE', icon: 'fa-solid fa-arrow-right-arrow-left' },
  ];

  get totalMontantDocuments(): number {
    return this.documents().reduce((s, d) => {
      const montant = d.statut === 'OUVERT' ? (d.montantRestant ?? d.montant ?? 0) : (d.montant ?? 0);
      return s + montant;
    }, 0);
  }

  constructor() {
    effect(() => {
      const ref = this.toolbarService.avoirSaleRef();
      if (ref) {
        this.search.set(ref);
        this.statut.set('OUVERT');
        this.loadDocuments(0, 'OUVERT');
        this.toolbarService.clearAvoirSaleRef();
      }
    });
  }

  ngOnInit(): void {
    this.loadDocuments(0, 'OUVERT');
  }

  protected onStatutChange(statut: AvoirClientStatut | null): void {
    this.statut.set(statut);
    this.loadDocuments(0, statut);
  }

  protected loadDocuments(page?: number, statut?: AvoirClientStatut | null): void {
    const pageToLoad = page ?? this.documentsPage();
    const statutFilter = statut !== undefined ? statut : this.statut();
    this.loading.set(true);
    this.api
      .queryDocuments({
        page: pageToLoad,
        size: this.itemsPerPage(),
        search: this.search() || null,
        fromDate: this.ngbDateToIso(this.fromDate),
        toDate: this.ngbDateToIso(this.toDate),
        statut: statutFilter,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.loading.set(false);
          this.documentsTotal.set(Number(res.headers.get('X-Total-Count')));
          this.documentsPage.set(pageToLoad);
          this.documents.set(res.body ?? []);
        },
        error: () => this.loading.set(false),
      });
  }

  protected lazyLoadingDocuments(event: AppTableLazyLoadEvent): void {
    if (event.first != null && event.rows != null) {
      this.documentsPage.set(event.first / event.rows);
      this.itemsPerPage.set(event.rows);
      this.loadDocuments(this.documentsPage());
    }
  }

  protected onSearch(): void {
    this.loadDocuments(0);
  }

  protected openCloturerDialog(doc: IAvoirClientDocument): void {
    const ref = this.modalService.open(CloturerAvoirModalComponent, { centered: true, size: 'lg', backdrop: 'static' });
    ref.componentInstance.document = doc;
    ref.closed.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadDocuments(0));
  }

  protected modeClotureLabelOf(mode?: string): string {
    return this.modeClotureOptions.find(o => o.value === mode)?.label ?? mode ?? '—';
  }

  protected modeClotureIconOf(mode?: string): string {
    return this.modeClotureOptions.find(o => o.value === mode)?.icon ?? 'fa-solid fa-check';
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
