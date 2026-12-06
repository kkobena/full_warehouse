import { ExportButtonComponent } from '../../../../shared/ui/export-button/export-button.component';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
  TemplateRef,
  ViewChild,
  input,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { finalize } from 'rxjs/operators';

import {
  NgbDateStruct,
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
  NgbModal,
  NgbTooltip,
} from '@ng-bootstrap/ng-bootstrap';

import { DATE_FORMAT_ISO_DATE, NGB_DATE_TO_ISO, TODAY_NGB_DATE } from '../../../../shared/util/warehouse-util';
import { NotificationService } from '../../../../shared/services/notification.service';
import { TiersPayantService } from '../../../../entities/tiers-payant/tierspayant.service';
import { ITiersPayant } from '../../../../shared/model';
import { IAvoir, IFacture } from '../../data-access/models';
import { AvoirApiService } from '../../data-access/services/avoir-api.service';
import { FactureApiService } from '../../data-access/services/facture-api.service';
import { BlobDownloadService } from '../../../../shared/services/blob-download.service';
import { AvoirFormModalComponent } from '../../ui/avoir-form-modal/avoir-form-modal.component';
import { TranslateService } from '@ngx-translate/core';
import {
  AppSplitButtonItem,
  BadgeComponent,
  ButtonComponent,
  DataTableComponent,
  FloatLabelComponent,
  KpiItemComponent,
  KpiStripComponent,
  MultiSelectComponent,
  SelectComponent,
  SelectSearchComponent,
  ToolbarComponent,
} from '../../../../shared/ui';
import { PharmaDatePickerComponent } from '../../../../shared/date-picker/pharma-date-picker.component';
import { DeviseDirective } from '../../../../shared/utils/devise';
import { CardComponent } from 'app/shared/ui';

type AvoirMenuAction = 'annuler' | 'pdf' | 'nouvel-avoir';

interface IMenuEntry {
  label: string;
  icon: string;
  color: string;
  action: AvoirMenuAction;
  disabled?: boolean;
  danger?: boolean;
  separatorBefore?: boolean;
}

interface IStatutOption {
  label: string;
  value: string;
}

interface IKpiGroup {
  count: number;
  total: number;
}

@Component({
  selector: 'app-avoir',
  imports: [
    ExportButtonComponent,
    CardComponent,
    FormsModule,
    DecimalPipe,
    BadgeComponent,
    ButtonComponent,
    DataTableComponent,
    FloatLabelComponent,
    MultiSelectComponent,
    SelectComponent,
    SelectSearchComponent,
    ToolbarComponent,
    KpiStripComponent,
    KpiItemComponent,
    PharmaDatePickerComponent,
    DeviseDirective,
    NgbTooltip,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
  ],
  templateUrl: './avoir.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './avoir.component.scss',
})
export class AvoirComponent implements OnInit {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : le titre de la barre suit le libellé du menu — ou son `titre_long`
   * quand la barre nomme plus longuement. Un écran atteint depuis deux menus affiche donc le nom
   * de celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  @ViewChild('imputerModal') imputerModalTpl!: TemplateRef<any>;
  @ViewChild('annulerModal') annulerModalTpl!: TemplateRef<any>;

  protected readonly statutOptions: IStatutOption[] = [
    { label: 'Tous', value: '' },
    { label: 'Brouillon', value: 'DRAFT' },
    { label: 'Émis', value: 'EMIS' },
    { label: 'Imputé', value: 'IMPUTE' },
    { label: 'Annulé', value: 'ANNULE' },
  ];

  protected readonly modelStartDate = signal<NgbDateStruct | undefined>(undefined);
  protected modelEndDate: NgbDateStruct = TODAY_NGB_DATE();
  protected selectedStatut = '';
  protected numAvoirSearch = '';
  protected readonly tiersPayantSuggestions = signal<ITiersPayant[]>([]);
  protected selectedTiersPayants: ITiersPayant[] = [];

  protected readonly avoirs = signal<IAvoir[]>([]);
  protected readonly loading = signal(false);

  // Imputation dialog
  protected readonly currentImputerAvoir = signal<IAvoir | null>(null);
  protected readonly selectedTargetFacture = signal<IFacture | null>(null);
  protected readonly factureCibleSuggestions = signal<IFacture[]>([]);

  // Annulation dialog
  protected readonly currentAnnulerAvoir = signal<IAvoir | null>(null);
  protected readonly motifAnnulation = signal('');

  protected readonly kpi = computed<Record<string, IKpiGroup>>(() => {
    const groups: Record<string, IKpiGroup> = {
      DRAFT: { count: 0, total: 0 },
      EMIS: { count: 0, total: 0 },
      IMPUTE: { count: 0, total: 0 },
      ANNULE: { count: 0, total: 0 },
    };
    this.avoirs().forEach(a => {
      const s = a.statut ?? 'DRAFT';
      if (groups[s]) {
        groups[s].count++;
        groups[s].total += a.montantAvoir ?? 0;
      }
    });
    return groups;
  });

  protected exportingExcel = false;
  protected exportingListPdf = false;
  protected exportingPdf = signal<number | null>(null);

  protected readonly exportMenuItems: AppSplitButtonItem[] = [
    {
      label: 'Excel',
      icon: 'fa-solid fa-file-excel',
      command: () => this.onExportExcel(),
    },
    {
      label: 'PDF',
      icon: 'fa-solid fa-file-pdf',
      command: () => this.onExportListPdf(),
    },
  ];

  private readonly api = inject(AvoirApiService);
  private readonly factureApiService = inject(FactureApiService);
  private readonly tiersPayantService = inject(TiersPayantService);
  private readonly notificationService = inject(NotificationService);
  private readonly downloadService = inject(BlobDownloadService);
  private readonly modalService = inject(NgbModal);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const translate = inject(TranslateService);
    translate.use('fr');

    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    this.modelStartDate.set({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() });
  }

  ngOnInit(): void {
    this.onSearch();
  }

  onSearch(): void {
    this.loading.set(true);
    this.api
      .query(this.buildParams())
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: res => this.avoirs.set(res.body ?? []),
        error: () => this.notificationService.error('Erreur lors du chargement des avoirs'),
      });
  }

  /**
   * Ouvre la création d'un avoir, éventuellement pré-remplie avec une facture d'origine.
   *
   * <p>La modal attend un `IFacture` complet — elle contrôle que le montant de l'avoir ne
   * dépasse pas ce que le tiers payant a déjà réglé, et ce montant ne figure pas dans la
   * ligne d'avoir affichée ici. On va donc chercher la facture par sa clé (identifiant +
   * date) avant d'ouvrir. Sans clé, la modal s'ouvre vide et l'utilisateur cherche lui-même
   * sa facture : c'est le chemin d'un premier avoir, quand la liste est encore déserte.
   */
  openNouvelAvoir(factureId?: number, factureDate?: string): void {
    if (factureId && factureDate) {
      this.factureApiService
        .find({ id: factureId, invoiceDate: factureDate })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: res => this.ouvrirModalAvoir(res.body ?? undefined),
          error: () => this.notificationService.error("Facture d'origine introuvable"),
        });
      return;
    }
    this.ouvrirModalAvoir();
  }

  private ouvrirModalAvoir(prefillFacture?: IFacture): void {
    const ref = this.modalService.open(AvoirFormModalComponent, {
      size: 'lg',
      centered: true,
      backdrop: 'static',
    });
    ref.componentInstance.prefillFacture = prefillFacture;
    ref.result.then(
      (avoir: IAvoir) => {
        this.avoirs.set([avoir, ...this.avoirs()]);
        this.notificationService.success('Avoir créé');
      },
      () => {},
    );
  }

  protected menuItemsFor(avoir: IAvoir): IMenuEntry[] {
    const items: IMenuEntry[] = [
      {
        label: 'Télécharger PDF',
        icon: 'fa-solid fa-file-pdf',
        color: 'text-warning',
        action: 'pdf',
        disabled: this.exportingPdf() === avoir.id,
      },
      { label: 'Créer un avoir sur cette facture', icon: 'fa-solid fa-plus', color: 'text-secondary', action: 'nouvel-avoir' },
    ];
    if (avoir.statut === 'DRAFT' || avoir.statut === 'EMIS') {
      items.push({
        label: "Annuler l'avoir",
        icon: 'fa-solid fa-ban',
        color: 'text-danger',
        action: 'annuler',
        danger: true,
        separatorBefore: true,
      });
    }
    return items;
  }

  protected onMenuAction(avoir: IAvoir, action: AvoirMenuAction): void {
    if (action === 'pdf') {
      this.onExportPdf(avoir);
    } else if (action === 'nouvel-avoir') {
      this.openNouvelAvoir(avoir.factureOrigineId, avoir.factureOrigineDate);
    } else {
      this.onOpenAnnuler(avoir);
    }
  }

  onEmettre(avoir: IAvoir): void {
    if (!avoir.id) {
      return;
    }
    this.api
      .emettre(avoir.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.replaceAvoir(res.body!);
          this.notificationService.success('Avoir émis');
        },
        error: () => this.notificationService.error("Erreur lors de l'émission"),
      });
  }

  onOpenImputer(avoir: IAvoir): void {
    this.currentImputerAvoir.set(avoir);
    this.selectedTargetFacture.set(null);
    this.factureCibleSuggestions.set([]);
    const ref = this.modalService.open(this.imputerModalTpl, {
      size: 'md',
      centered: true,
      backdrop: 'static',
    });
    ref.result.then(() => this.doImputer()).catch(() => {});
  }

  onOpenAnnuler(avoir: IAvoir): void {
    this.currentAnnulerAvoir.set(avoir);
    this.motifAnnulation.set('');
    const ref = this.modalService.open(this.annulerModalTpl, { size: 'sm', centered: true });
    ref.result.then((motif: string) => this.doAnnuler(avoir, motif)).catch(() => {});
  }

  searchTiersPayant(query: string): void {
    this.tiersPayantService
      .query({ page: 0, search: query, size: 10 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(res => this.tiersPayantSuggestions.set(res.body ?? []));
  }

  searchFactureCible(query: string): void {
    const tp = this.currentImputerAvoir()?.tiersPayantId;
    const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const today = new Date();
    const twoYearsAgo = new Date(today.getFullYear() - 2, today.getMonth(), today.getDate());
    this.factureApiService
      .query({
        search: query,
        startDate: toIso(twoYearsAgo),
        endDate: toIso(today),
        statuts: ['PARTIALLY_PAID'],
        tiersPayantIds: tp ? [tp] : [],
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(res => this.factureCibleSuggestions.set(res.body ?? []));
  }

  canConfirmImputer(): boolean {
    if (!this.selectedTargetFacture() || !this.currentImputerAvoir()) {
      return false;
    }
    return (this.currentImputerAvoir().montantAvoir ?? 0) <= (this.selectedTargetFacture().montantRestant ?? 0);
  }

  getStatutSeverity(statut?: string): 'secondary' | 'info' | 'success' | 'danger' | 'warn' {
    switch (statut) {
      case 'DRAFT':
        return 'secondary';
      case 'EMIS':
        return 'info';
      case 'IMPUTE':
        return 'success';
      case 'ANNULE':
        return 'danger';
      default:
        return 'secondary';
    }
  }

  getStatutLabel(statut?: string): string {
    switch (statut) {
      case 'DRAFT':
        return 'Brouillon';
      case 'EMIS':
        return 'Émis';
      case 'IMPUTE':
        return 'Imputé';
      case 'ANNULE':
        return 'Annulé';
      default:
        return statut ?? '—';
    }
  }

  onExportExcel(): void {
    this.exportingExcel = true;
    this.api
      .exportExcel(this.buildParams())
      .pipe(
        finalize(() => (this.exportingExcel = false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: blob => this.downloadService.downloadExcel(blob, `avoirs_${DATE_FORMAT_ISO_DATE(new Date())}`),
        error: () => this.notificationService.error("Erreur lors de l'export Excel"),
      });
  }

  onExportListPdf(): void {
    this.exportingListPdf = true;
    this.api
      .exportListPdf(this.buildParams())
      .pipe(
        finalize(() => (this.exportingListPdf = false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: blob => this.downloadService.downloadPdf(blob, `avoirs_${DATE_FORMAT_ISO_DATE(new Date())}`),
        error: () => this.notificationService.error("Erreur lors de l'export PDF"),
      });
  }

  onExportPdf(avoir: IAvoir): void {
    if (!avoir.id) {
      return;
    }
    this.exportingPdf.set(avoir.id);
    this.api
      .exportPdf(avoir.id)
      .pipe(
        finalize(() => this.exportingPdf.set(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: blob => this.downloadService.downloadPdf(blob, `avoir_${avoir.numAvoir ?? avoir.id}`),
        error: () => this.notificationService.error("Erreur lors de l'export PDF"),
      });
  }

  private doImputer(): void {
    const avoir = this.currentImputerAvoir();
    const facture = this.selectedTargetFacture();
    if (!avoir?.id || !facture?.factureItemId) {
      return;
    }
    this.api
      .imputer(avoir.id, facture.factureItemId.id, facture.factureItemId.invoiceDate)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.avoirs.set(this.avoirs().map(a => (a.id === avoir.id ? { ...a, statut: 'IMPUTE' } : a)));
          this.notificationService.success('Avoir imputé');
        },
        error: () => this.notificationService.error("Erreur lors de l'imputation"),
      });
  }

  private doAnnuler(avoir: IAvoir, motif: string): void {
    if (!avoir.id) {
      return;
    }
    this.api
      .annuler(avoir.id, motif)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.avoirs.set(this.avoirs().map(a => (a.id === avoir.id ? { ...a, statut: 'ANNULE' } : a)));
          this.notificationService.success('Avoir annulé');
        },
        error: () => this.notificationService.error("Erreur lors de l'annulation"),
      });
  }

  private buildParams(): any {
    return {
      startDate: NGB_DATE_TO_ISO(this.modelStartDate()),
      endDate: NGB_DATE_TO_ISO(this.modelEndDate),
      tiersPayantIds: this.selectedTiersPayants.map(t => t.id),
      statut: this.selectedStatut || undefined,
      numAvoir: this.numAvoirSearch || undefined,
    };
  }

  private replaceAvoir(updated: IAvoir): void {
    this.avoirs.set(this.avoirs().map(a => (a.id === updated.id ? updated : a)));
  }
}
