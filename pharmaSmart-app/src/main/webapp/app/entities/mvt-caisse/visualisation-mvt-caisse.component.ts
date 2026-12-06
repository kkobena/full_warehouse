import { ExportButtonComponent } from '../../shared/ui/export-button/export-button.component';
import { ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MvtCaisse, MvtCaisseWrapper, TypeFinancialTransaction } from '../cash-register/model/cash-register.model';
import { MvtCaisseServiceService } from './mvt-caisse-service.service';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { IPaymentMode } from '../../shared/model/payment-mode.model';
import { IUser } from '../../core/user/user.model';
import { ModePaymentService } from '../mode-payments/mode-payment.service';
import { FormTransactionComponent } from './form-transaction/form-transaction.component';
import { NgbDateStruct, NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { NGB_DATE_TO_ISO } from '../../shared/util/warehouse-util';
import { ActivatedRoute } from '@angular/router';
import { getTypeName, MvtCaisseParams } from './mvt-caisse-util';
import { UserService } from '../../core/user/user.service';
import { MvtParamServiceService } from './mvt-param-service.service';
import { showCommonModal } from '../../shared/dialog/show-common-modal';
import { TauriPrinterService } from '../../shared/services/tauri-printer.service';
import { PaymentId } from '../reglement/model/reglement.model';
import { takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { BlobDownloadService } from '../../shared/services/blob-download.service';
import { CommonModule } from '@angular/common';
import { NotificationService } from '../../shared/services/notification.service';
import { NgbConfirmDialogService } from '../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import {
  AppTableLazyLoadEvent,
  ButtonComponent,
  DataTableComponent,
  MultiSelectComponent,
  SelectComponent,
  ToolbarComponent,
} from '../../shared/ui';
import { PharmaDatePickerComponent } from '../../shared/date-picker/pharma-date-picker.component';

@Component({
  selector: 'app-visualisation-mvt-caisse',
  imports: [
    ExportButtonComponent,
    CommonModule,
    FormsModule,
    ButtonComponent,
    ToolbarComponent,
    DataTableComponent,
    MultiSelectComponent,
    SelectComponent,
    PharmaDatePickerComponent,
    NgbTooltip,
  ],
  templateUrl: './visualisation-mvt-caisse.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./visualisation-mvt-caisse.scss'],
})
export class VisualisationMvtCaisseComponent implements OnInit, OnDestroy {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : le titre de la barre suit le libellé du menu — ou son `titre_long`
   * quand la barre nomme plus longuement. Un écran atteint depuis deux menus affiche donc le nom
   * de celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  protected readonly mvtCaisses = signal<MvtCaisse[]>([]);
  protected readonly mvtCaisseSum = signal<MvtCaisseWrapper | null>(null);
  protected readonly totalItems = signal(0);
  protected readonly loading = signal<boolean | undefined>(undefined);
  protected readonly btnLoading = signal(false);
  protected readonly page = signal(0);
  protected readonly ngbPaginationPage = signal(1);
  protected readonly itemsPerPage = 10;
  protected readonly fromDate = signal<NgbDateStruct | null>(null);
  protected readonly toDate = signal<NgbDateStruct | null>(null);
  protected fromTime: Date | undefined;
  protected toTime: Date | undefined;
  protected order = 'ASC';
  protected readonly selectedUser = signal<IUser | null>(null);
  protected readonly selectedModes = signal<IPaymentMode[]>([]);
  protected readonly users = signal<IUser[] | undefined>(undefined);
  protected types: TypeFinancialTransaction[] = [
    TypeFinancialTransaction.ENTREE_CAISSE,
    TypeFinancialTransaction.SORTIE_CAISSE,
    TypeFinancialTransaction.REGLEMENT_DIFFERE,
    TypeFinancialTransaction.REGLEMENT_TIERS_PAYANT,
    TypeFinancialTransaction.CASH_SALE,
    TypeFinancialTransaction.CREDIT_SALE,
  ];
  protected typeOptions = this.types.map(type => ({ label: type, value: type }));
  protected readonly selectedTypes = signal<TypeFinancialTransaction[]>([]);
  protected readonly paymentModes = signal<IPaymentMode[]>([]);

  private readonly userService = inject(UserService);
  private readonly mvtCaisseService = inject(MvtCaisseServiceService);
  private readonly modeService = inject(ModePaymentService);
  private readonly mvtParamServiceService = inject(MvtParamServiceService);
  private readonly modalService = inject(NgbModal);
  private readonly tauriPrinterService = inject(TauriPrinterService);
  private destroy$ = new Subject<void>();
  private readonly blobDownloadService = inject(BlobDownloadService);
  private readonly notificationService = inject(NotificationService);
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly route = inject(ActivatedRoute);
  /** Opérateur demandé par le lien (`?operateur=`), sélectionné dès que la liste des utilisateurs est chargée. */
  private operateurDemande: number | null = null;

  ngOnInit(): void {
    if (this.mvtParamServiceService.mvtCaisseParam()) {
      this.fromDate.set(this.mvtParamServiceService.mvtCaisseParam().fromDate);
      this.toDate.set(this.mvtParamServiceService.mvtCaisseParam().toDate);
      this.selectedTypes.set(this.mvtParamServiceService.mvtCaisseParam().selectedTypes);
      this.selectedModes.set(this.mvtParamServiceService.mvtCaisseParam().paymentModes);
      this.selectedUser.set(this.mvtParamServiceService.mvtCaisseParam().selectedUser);
    }
    this.appliquerFiltresDemandes();
    this.loadModes();
    this.loadUsers();
    this.onSearch();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onSearch(): void {
    this.btnLoading.set(true);
    this.loadPage();
    this.loadSum();
    this.updateParam();
  }

  loadPage(page?: number): void {
    const pageToLoad: number = page || this.page();
    this.loading.set(true);
    this.mvtCaisseService
      .findAllMvts({
        page: pageToLoad,
        size: this.itemsPerPage,
        ...this.buildParams(),
      })
      .subscribe({
        next: (res: HttpResponse<MvtCaisse[]>) => this.onSuccess(res.body, res.headers, pageToLoad),
        error: () => this.onError(),
        complete: () => {
          this.btnLoading.set(false);
        },
      });
  }

  printReceiptForTauri(paymentId: PaymentId): void {
    this.mvtCaisseService.getEscPosReceiptForTauri(paymentId).subscribe({
      next: async (escposData: ArrayBuffer) => {
        try {
          await this.tauriPrinterService.printEscPosFromBuffer(escposData);
        } catch (error) {}
      },
      error() {},
    });
  }

  protected lazyLoading(event: AppTableLazyLoadEvent): void {
    if (event) {
      this.page.set(event.first / event.rows);
      this.loading.set(true);
      this.mvtCaisseService
        .findAllMvts({
          page: this.page(),
          size: event.rows,
          ...this.buildParams(),
        })
        .subscribe({
          next: (res: HttpResponse<MvtCaisse[]>) => this.onSuccess(res.body, res.headers, this.page()),
          error: () => this.onError(),
        });
    }
  }

  protected onError(): void {
    this.ngbPaginationPage.set(this.page() ?? 1);
    this.btnLoading.set(false);
  }

  protected onPrint(): void {
    this.btnLoading.set(true);
    this.updateParam();
    this.mvtCaisseService.exportToPdf(this.buildParams()).subscribe({
      next: blob => {
        this.btnLoading.set(false);
        this.blobDownloadService.downloadPdf(blob, 'visualisation-mouvements-caisse');
      },
      error: () => {
        this.btnLoading.set(false);
        this.notificationService.error('Erreur', "Une erreur est survenue lors de l'exportation");
      },
      complete: () => {
        this.btnLoading.set(false);
      },
    });
  }

  protected addNew(): void {
    showCommonModal(
      this.modalService,
      FormTransactionComponent,
      { header: 'Mouvement de Caisse' },
      (paymentId: PaymentId) => {
        if (paymentId) {
          this.onPrintReceipt(paymentId);
          this.onSearch();
        }
      },
      'lg',
    );
  }

  private onSuccess(data: MvtCaisse[] | null, headers: HttpHeaders, page: number): void {
    this.totalItems.set(Number(headers.get('X-Total-Count')));
    this.page.set(page);

    this.mvtCaisses.set(data || []);
    this.loading.set(false);
  }

  private buildParams(): any {
    return {
      fromDate: this.fromDate() ? NGB_DATE_TO_ISO(this.fromDate()) : null,
      toDate: this.toDate() ? NGB_DATE_TO_ISO(this.toDate()) : null,
      fromTime: this.fromTime,
      toTime: this.toTime,
      typeFinancialTransactions: this.selectedTypes()?.map(type => getTypeName(type)),
      paymentModes: this.selectedModes()?.map(mode => mode.code),
      userId: this.selectedUser()?.id,
      order: this.order,
    };
  }

  private loadModes(): void {
    this.modeService.query().subscribe((res: HttpResponse<IPaymentMode[]>) => {
      this.paymentModes.set(res.body || []);
    });
  }

  private loadUsers(): void {
    this.userService.query().subscribe((res: HttpResponse<IUser[]>) => {
      this.users.set(res.body || []);
      // La liste affiche l'objet de la liste ; la recherche, lancée avant, ne lisait que son id
      if (this.operateurDemande != null) {
        const operateur = this.users()?.find(u => u.id === this.operateurDemande);
        if (operateur) {
          this.selectedUser.set(operateur);
        }
        this.operateurDemande = null;
      }
    });
  }

  /**
   * Période et opérateur demandés par un lien (ligne « Caisses et encaissements » du tableau de bord :
   * `?du=&au=&operateur=`). Ils priment sur les derniers filtres retenus ; les autres filtres sont remis à zéro, pour
   * que la liste montre tous les mouvements de cette caisse.
   */
  private appliquerFiltresDemandes(): void {
    const params = this.route.snapshot.queryParamMap;
    const du = versDateNgb(params.get('du'));
    const operateur = Number(params.get('operateur'));
    if (!du && !Number.isInteger(operateur)) {
      return;
    }
    if (du) {
      this.fromDate.set(du);
      this.toDate.set(versDateNgb(params.get('au')) ?? du);
      this.selectedTypes.set([]);
      this.selectedModes.set([]);
    }
    if (params.has('operateur') && Number.isInteger(operateur) && operateur > 0) {
      this.operateurDemande = operateur;
      this.selectedUser.set({ id: operateur } as IUser);
    }
  }

  private loadSum(): void {
    this.mvtCaisseService.findAllMvtsSum(this.buildParams()).subscribe((res: HttpResponse<MvtCaisseWrapper>) => {
      this.mvtCaisseSum.set(res.body || null);
      this.loading.set(false);
    });
  }

  private setParam(): void {
    const param: MvtCaisseParams = {
      fromDate: this.fromDate(),
      toDate: this.toDate(),
      selectedTypes: this.selectedTypes(),
      paymentModes: this.selectedModes(),
      selectedUser: this.selectedUser(),
    };
    this.mvtParamServiceService.setMvtCaisseParam(param);
  }

  private updateParam(): void {
    const params = this.mvtParamServiceService.mvtCaisseParam();
    if (params) {
      params.fromDate = this.fromDate();
      params.toDate = this.toDate();
      params.selectedTypes = this.selectedTypes();
      params.paymentModes = this.selectedModes();
      params.selectedUser = this.selectedUser();
      this.mvtParamServiceService.setMvtCaisseParam(params);
    } else {
      this.setParam();
    }
  }

  private onPrintReceipt(paymentId: PaymentId): void {
    this.confirmDialog.onConfirm(
      () => {
        if (this.tauriPrinterService.isRunningInTauri()) {
          this.printReceiptForTauri(paymentId);
        } else {
          this.mvtCaisseService.printReceipt(paymentId).pipe(takeUntil(this.destroy$)).subscribe();
        }
      },
      'TICKET REGLEMENT',
      'Voulez-vous imprimer le ticket ?',
    );
  }
}

/** `YYYY-MM-DD` en date du sélecteur ; null si absente ou invalide. */
function versDateNgb(iso: string | null): NgbDateStruct | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  return m ? { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) } : null;
}
