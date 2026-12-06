import { ExportButtonComponent } from '../../../shared/ui/export-button/export-button.component';
import { ChangeDetectionStrategy, Component, computed, inject, signal, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActivitySummaryService } from './activity-summary.service';
import { ChiffreAffaire } from './model/chiffre-affaire.model';
import { GroupeFournisseurAchat } from './model/groupe-fournisseur-achat.model';
import { ReglementTiersPayant } from './model/reglement-tiers-payant.model';
import { AchatTiersPayant } from './model/achat-tiers-payant.model';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NGB_DATE_TO_ISO, TODAY_NGB_DATE } from '../../../shared/util/warehouse-util';
import { BlobDownloadService } from '../../../shared/services/blob-download.service';
import { finalize } from 'rxjs/operators';
import { NotificationService } from '../../../shared/services/notification.service';
import { NgbDateStruct } from '@ng-bootstrap/ng-bootstrap';
import { ButtonComponent, DataTableComponent, IconFieldComponent, ToolbarComponent } from '../../../shared/ui';
import { PharmaDatePickerComponent } from '../../../shared/date-picker/pharma-date-picker.component';

import { DeviseDirective } from 'app/shared/utils/devise';

import { ChampRechercheTableauDirective, LigneNavigableDirective } from 'app/shared/ui/data-table/navigation-clavier-tableau';
@Component({
  selector: 'app-activity-summary',
  imports: [
    ExportButtonComponent,
    DeviseDirective,
    CommonModule,
    FormsModule,
    RouterLink,
    ButtonComponent,
    ChampRechercheTableauDirective,
    DataTableComponent,
    LigneNavigableDirective,
    IconFieldComponent,
    ToolbarComponent,
    PharmaDatePickerComponent,
  ],
  templateUrl: './activity-summary.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './activity-summary.component.scss',
})
export class ActivitySummaryComponent {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu, ex. `comptabilite.balance`.
   *
   * <p>Fourni par l'appelant et non écrit en dur : cet écran est ouvert depuis deux menus — la
   * Comptabilité et le Retraitement du CA — qui le nomment différemment. Le titre suit donc le
   * menu par lequel on y est entré.
   */
  readonly navCode = input<string>('');

  protected readonly loadingPdf = signal(false);
  protected readonly chiffreAffaire = signal<ChiffreAffaire | null>(null);
  protected readonly groupeFournisseurAchats = signal<GroupeFournisseurAchat[] | null>([]);
  protected readonly reglementTiersPayants = signal<ReglementTiersPayant[] | null>([]);
  protected readonly achatTiersPayant = signal<AchatTiersPayant[] | null>([]);
  protected fromDate: NgbDateStruct | null = TODAY_NGB_DATE();
  protected toDate: NgbDateStruct | null = TODAY_NGB_DATE();
  protected searchAchat: string | null = null;
  protected searchReglement: string | null = null;
  // protected scrollHeight = 'calc(100vh - 350px)';
  protected loadingCa = signal(false);
  protected loadingAchat = signal(false);
  protected loadingReglement = signal(false);
  protected loadingAchatTp = signal(false);
  protected loadingBtn = computed(() => this.loadingCa() || this.loadingAchat() || this.loadingReglement() || this.loadingAchatTp());
  private readonly activitySummaryService = inject(ActivitySummaryService);
  private readonly blobDownloadService = inject(BlobDownloadService);
  private readonly notificationService = inject(NotificationService);

  constructor() {
    this.loadAll();
  }

  protected loadAll(): void {
    const query = this.buildRequest();
    this.queryCa(query);
    this.getGroupeFournisseurAchat(query);
    this.getReglementTiersPayants(query);
    this.getAchatTiersPayant(query);
  }

  protected printAll(): void {
    this.loadingPdf.set(true);
    this.activitySummaryService
      .onPrintPdf(this.buildRequest())
      .pipe(finalize(() => this.loadingPdf.set(false)))
      .subscribe({
        next: blob => this.blobDownloadService.downloadPdf(blob, 'rapport-activite'),
        error: () => this.notificationService.error("Une erreur est survenue lors de l'export PDF"),
      });
  }

  protected getRecetteTotal(): number {
    return this.chiffreAffaire()?.recettes?.reduce((acc, val) => acc + val.montantReel, 0) || 0;
  }

  protected getTotalMouvementCaisse(): number {
    return this.chiffreAffaire()?.mouvementCaisses?.reduce((acc, val) => acc + val.montant, 0) || 0;
  }

  private queryCa(query: any): void {
    this.loadingCa.set(true);
    this.activitySummaryService.queryCa(query).subscribe({
      next: res => {
        this.chiffreAffaire.set(res.body);
        this.loadingCa.set(false);
      },
      error: err => this.loadingCa.set(false),
    });
  }

  private getGroupeFournisseurAchat(query: any): void {
    this.loadingAchat.set(true);
    this.activitySummaryService.getGroupeFournisseurAchat(query).subscribe({
      next: res => {
        this.groupeFournisseurAchats.set(res.body);
        this.loadingAchat.set(false);
      },
      error: err => this.loadingAchat.set(false),
    });
  }

  private getReglementTiersPayants(query: any): void {
    this.loadingReglement.set(true);
    this.activitySummaryService.getReglementTiersPayants(query).subscribe({
      next: res => {
        this.reglementTiersPayants.set(res.body);
        this.loadingReglement.set(false);
      },
      error: err => this.loadingReglement.set(false),
    });
  }

  private getAchatTiersPayant(query: any): void {
    this.loadingAchatTp.set(true);
    this.activitySummaryService.getAchatTiersPayant(query).subscribe({
      next: res => {
        this.achatTiersPayant.set(res.body);
        this.loadingAchatTp.set(false);
      },
      error: err => this.loadingAchatTp.set(false),
    });
  }

  private buildRequest(): any {
    return {
      fromDate: NGB_DATE_TO_ISO(this.fromDate),
      toDate: NGB_DATE_TO_ISO(this.toDate),
      searchAchat: this.searchAchat,
      searchReglement: this.searchReglement,
      page: 0,
      size: 99999,
    };
  }
}
