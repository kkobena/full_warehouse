import { ExportButtonComponent } from '../../../../shared/ui/export-button/export-button.component';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpHeaders } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  NgbDateParserFormatter,
  NgbDateStruct,
  NgbDropdown,
  NgbDropdownItem,
  NgbDropdownMenu,
  NgbDropdownToggle,
  NgbModal,
  NgbTooltip,
} from '@ng-bootstrap/ng-bootstrap';
import { finalize, Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

import { FrenchDateParserFormatter } from '../../../../config/french-date-parser-formatter';
import { PharmaDatePickerComponent } from '../../../../shared/date-picker/pharma-date-picker.component';
import {
  AppTableLazyLoadEvent,
  ButtonComponent,
  CheckboxComponent,
  DataTableComponent,
  MultiSelectComponent,
  SelectComponent,
  ToolbarComponent,
} from '../../../../shared/ui';
import { ITEMS_PER_PAGE } from '../../../../shared/constants/pagination.constants';
import { ISales, SalesStatut } from '../../../../shared/model';
import { IUser } from '../../../../core/user/user.model';
import { UserService } from '../../../../core/user/user.service';
import { SalesApiService } from '../../data-access/services/sales-api.service';
import { SaleToolbarService } from '../../data-access/services/sale-toolbar.service';
import { NotificationService } from '../../../../shared/services/notification.service';
import { TauriPrinterService } from '../../../../shared/services/tauri-printer.service';
import { ErrorService } from '../../../../shared/error.service';
import { handleBlobForTauri } from '../../../../shared/util/tauri-util';
import { BlobDownloadService } from '../../../../shared/services/blob-download.service';
import { NgxSpinnerComponent } from 'ngx-spinner';
import { showCommonModal } from '../../../../shared/dialog/show-common-modal';
import { CustomerEditModalComponent } from '../../ui/customer-edit-modal/customer-edit-modal.component';
import { SaleUpdateDateModalComponent } from '../../ui/sale-update-date-modal/sale-update-date-modal.component';
import { TIMES } from '../../../../shared/util/times';
import { NgbConfirmDialogService } from '../../../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import { AnnulationVenteMessageComponent } from '../../ui/annulation-vente-message/annulation-vente-message.component';
import { AbilityService } from '../../../../core/auth/ability.service';
import { RetourClientModalComponent } from '../../ui/retour-client-modal/retour-client-modal.component';
import { CloturerAvoirModalComponent } from '../../ui/cloturer-avoir-modal/cloturer-avoir-modal.component';
import { AvoirClientApiService } from '../../data-access/services/avoir-client-api.service';

import { DeviseDirective } from 'app/shared/utils/devise';
import { CardComponent } from 'app/shared/ui';

interface SaleMenuEntry {
  label?: string;
  icon?: string;
  danger?: boolean;
  separator?: boolean;
  command?: () => void;
}

@Component({
  selector: 'app-sales-journal',
  templateUrl: './sales-journal.component.html',
  styleUrl: './sales-journal.component.scss',
  providers: [DatePipe, { provide: NgbDateParserFormatter, useClass: FrenchDateParserFormatter }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ExportButtonComponent,
    CardComponent,
    DeviseDirective,
    CommonModule,
    FormsModule,
    ButtonComponent,
    DataTableComponent,
    ToolbarComponent,
    SelectComponent,
    MultiSelectComponent,
    PharmaDatePickerComponent,
    CheckboxComponent,
    NgbTooltip,
    NgxSpinnerComponent,
    RouterLink,
    NgbDropdown,
    NgbDropdownToggle,
    NgbDropdownMenu,
    NgbDropdownItem,
  ],
})
export class SalesJournalComponent implements OnInit {
  /**
   * Code de l'entrée de navigation dont cet écran est le contenu.
   *
   * <p>Fourni par le layout : le titre de la barre suit le libellé du menu — ou son `titre_long`
   * quand la barre nomme plus longuement. Un écran atteint depuis deux menus affiche donc le nom
   * de celui par lequel on est entré.
   */
  readonly navCode = input<string>('');

  // ── État ──────────────────────────────────────────────
  protected loading = signal(false);
  protected exportLoading = signal(false);
  protected readonly sales = signal<ISales[]>([]);
  protected readonly users = signal<IUser[]>([]);
  protected readonly totalItems = signal(0);
  protected readonly page = signal(0);
  protected readonly itemsPerPage = signal(ITEMS_PER_PAGE);
  protected useSimpleSale = false;
  // ── Filtres ───────────────────────────────────────────
  protected readonly typeVentes = [
    { label: 'Comptant', value: 'COMPTANT' },
    { label: 'Assurance', value: 'ASSURANCE' },
    { label: 'Carnet', value: 'CARNET' },
  ];
  protected readonly typeVenteSelected = signal<string[]>([]);
  protected readonly search = signal('');
  protected readonly global = signal(true);
  protected readonly selectedUserId = signal<number | null>(null);
  protected selectedCassierId: number | null = null;
  protected readonly fromDate = signal<NgbDateStruct>(this.todayNgb());
  protected readonly toDate = signal<NgbDateStruct>(this.todayNgb());
  protected readonly fromHour = signal('01:00');
  protected readonly toHour = signal('23:59');
  protected hours = TIMES;
  // ── Permissions ───────────────────────────────────────
  protected readonly SalesStatut = SalesStatut;
  protected readonly totalSalesAmount = signal(0);
  private readonly api = inject(SalesApiService);
  private readonly userService = inject(UserService);
  private readonly toolbarService = inject(SaleToolbarService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly tauriPrinter = inject(TauriPrinterService);
  private readonly notificationService = inject(NotificationService);
  private readonly errorService = inject(ErrorService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modalService = inject(NgbModal);
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly ability = inject(AbilityService);
  // ── Abilities ─────────────────────────────────────────
  protected readonly canCancelVente = this.ability.canSignal('execute', 'ventes.journal.cancel');
  protected readonly canEditVente = this.ability.canSignal('execute', 'pr-modifier-vente');
  protected readonly canRetourClient = this.ability.canSignal('execute', 'ventes.retours-client.create');
  protected readonly canCloturerAvoir = this.ability.canSignal('execute', 'ventes.avoirs.cloturer');
  protected readonly canCreateVente = this.ability.canSignal('execute', 'nouvelle-vente');
  private readonly blobDownload = inject(BlobDownloadService);
  private readonly avoirApi = inject(AvoirClientApiService);
  private readonly searchSubject = new Subject<void>();

  ngOnInit(): void {
    this.loadAllUsers();
    this.restoreParams();
    this.appliquerRechercheDemandee();
    this.loadPage();

    this.searchSubject.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.loadPage());
  }

  editSaleUpdatedDate(sale: ISales): void {
    if (sale) {
      showCommonModal(
        this.modalService,
        SaleUpdateDateModalComponent,
        { sale },
        (updatedSale: ISales) => {
          if (updatedSale) {
            this.loadPage();
          }
        },
        '45%',
      );
    }
  }

  // ── Menu contextuel ───────────────────────────────────
  /**
   * Menu de chaque vente de la page, construit une fois quand la page ou les droits changent : le gabarit
   * l'appelait pour chaque ligne à chaque détection de changements (le menu est rendu même fermé).
   */
  protected readonly menus = computed(() => new Map(this.sales().map(sale => [sale, this.buildMenuItems(sale)])));

  private buildMenuItems(sale: ISales): SaleMenuEntry[] {
    const canceled = sale.canceled || sale.statut === SalesStatut.CANCELED;
    const isAssuranceOrCarnet = sale.natureVente === 'ASSURANCE' || sale.natureVente === 'CARNET';
    const items: SaleMenuEntry[] = [];

    if (!canceled) {
      items.push({
        label: 'Imprimer ticket',
        icon: 'fa-solid fa-print',
        command: () => this.reprintReceipt(sale),
      });
      if (sale.customer) {
        items.push({
          label: 'Imprimer facture',
          icon: 'fa-solid fa-receipt',
          command: () => this.printInvoice(sale),
        });
      }
      if (this.canRetourClient() || this.canCloturerAvoir()) {
        items.push({ separator: true });
      }
      if (this.canRetourClient()) {
        items.push({
          label: 'Retour client',
          icon: 'fa-solid fa-arrow-rotate-left',
          command: () => this.openRetourFromSale(sale),
        });
      }
      if (this.canCloturerAvoir()) {
        items.push({
          label: 'Clôturer avoir',
          icon: 'fa-solid fa-ticket',
          command: () => this.openAvoirsForSale(sale),
        });
      }
    }

    if (this.canEditVente() && !canceled) {
      items.push({ separator: true });
      if (isAssuranceOrCarnet) {
        items.push({
          label: 'Éditer la vente',
          icon: 'fa-solid fa-file-pen',
          command: () => this.confirmEdit(sale),
        });
      }
      if (isAssuranceOrCarnet) {
        items.push({
          label: 'Modifier le client',
          icon: 'fa-solid fa-user-pen',
          command: () => this.onEditCustomer(sale),
        });
      }
      items.push({
        label: 'Modifier la date',
        icon: 'fa-solid fa-calendar-plus',
        command: () => this.editSaleUpdatedDate(sale),
      });
    }

    if (this.canCancelVente() && !canceled) {
      items.push({ separator: true });
      items.push({
        label: 'Annuler la vente',
        icon: 'fa-solid fa-trash',
        danger: true,
        command: () => this.confirmCancel(sale),
      });
    }

    return items;
  }

  protected openRetourFromSale(sale: ISales): void {
    const ref = this.modalService.open(RetourClientModalComponent, {
      centered: true,
      size: 'xl',
      backdrop: 'static',
    });
    ref.componentInstance.sale = sale;
  }

  protected openAvoirsForSale(sale: ISales): void {
    this.avoirApi
      .queryDocuments({
        search: sale.numberTransaction,
        statut: 'OUVERT',
        size: 1,
        page: 0,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          const docs = res.body ?? [];
          if (docs.length === 0) {
            this.notificationService.warning('Aucun avoir ouvert pour cette vente', 'Avoirs client');
            return;
          }
          const modalRef = this.modalService.open(CloturerAvoirModalComponent, {
            centered: true,
            size: 'lg',
            backdrop: 'static',
          });
          modalRef.componentInstance.document = docs[0];
        },
      });
  }

  protected onTypeVenteChange(): void {
    this.searchSubject.next();
  }

  protected openNewSalesHome(): void {
    this.router.navigate(['/sales-home']);
  }

  protected loadPage(page?: number): void {
    const pageToLoad = page ?? this.page();
    this.fetchSales(pageToLoad, this.itemsPerPage());
    this.saveParams();
  }

  protected lazyLoading(event: AppTableLazyLoadEvent): void {
    if (event.first != null && event.rows != null) {
      this.page.set(event.first / event.rows);
      this.itemsPerPage.set(event.rows);
      this.fetchSales(this.page(), this.itemsPerPage());
    }
  }

  protected onRowToggle(sale: ISales, table: DataTableComponent<ISales>): void {
    table.toggleRow(sale);
    if (sale.saleId && !(sale as ISales & { _loaded?: boolean })._loaded) {
      this.api
        .findSale(sale.saleId)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(detail => {
          const chargee = { ...sale, ...detail, _loaded: true };
          this.sales.update(lignes => lignes.map(l => (l === sale ? chargee : l)));
        });
    }
  }

  protected onSearch(): void {
    this.searchSubject.next();
  }

  protected confirmCancel(sale: ISales): void {
    this.confirmDialog.onConfirm(() => this.cancelSale(sale), 'Annulation de vente', 'Voulez-vous vraiment annuler cette vente ?');
  }

  protected printInvoice(sale: ISales): void {
    if (!sale.saleId) {
      return;
    }
    this.api
      .printInvoice(sale.saleId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(blob => {
        if (this.tauriPrinter.isRunningInTauri()) {
          handleBlobForTauri(blob, `facture-${sale.numberTransaction}`);
        } else {
          window.open(URL.createObjectURL(blob));
        }
      });
  }

  protected reprintReceipt(sale: ISales): void {
    if (!sale.saleId) {
      return;
    }
    if (this.tauriPrinter.isRunningInTauri()) {
      this.api
        .getEscPosReceiptForTauri(sale.saleId, true)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: async escpos => {
            try {
              await this.tauriPrinter.printEscPosFromBuffer(escpos);
            } catch {
              /* ignore */
            }
          },
        });
    } else {
      const reprint$ =
        sale.categorie === 'VNO' ? this.api.reprintReceiptComptant(sale.saleId) : this.api.reprintReceiptAssurance(sale.saleId);
      reprint$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
    }
  }

  protected confirmEdit(sale: ISales): void {
    this.confirmDialog.onConfirm(
      () => this.editSale(sale),
      'Modification de vente',
      'La vente sera annulée puis recréée. Voulez-vous continuer ?',
    );
  }

  protected onEditCustomer(currSale: ISales): void {
    showCommonModal(
      this.modalService,
      CustomerEditModalComponent,
      {
        sale: currSale,
      },
      () => {
        this.loadPage();
      },
      'xl',
    );
  }

  protected exportJournal(): void {
    const fileName = `journal-ventes-${this.compactNgbDate(this.fromDate())}-${this.compactNgbDate(this.toDate())}`;
    this.blobDownload.downloadFromObservable(
      this.api.exportJournal({
        search: this.search() || null,
        types: this.typeVenteSelected(),
        fromDate: this.ngbDateToIso(this.fromDate()),
        toDate: this.ngbDateToIso(this.toDate()),
        fromHour: this.fromHour(),
        toHour: this.toHour(),
        global: this.global(),
        userId: this.selectedUserId(),
        caissierUserId: this.selectedCassierId,
      }),
      fileName,
      'excel',
      () => this.exportLoading.set(true),
      () => this.exportLoading.set(false),
      () => this.notificationService.error("Erreur lors de l'export", 'Export journal'),
    );
  }

  // ── Actions ───────────────────────────────────────────

  /**
   * `?recherche=` : une vente précise, ouverte depuis un autre écran (le tableau du caissier). Elle est du jour : la
   * plage horaire couvre toute la journée, quels que soient les filtres gardés de la visite précédente.
   */
  private appliquerRechercheDemandee(): void {
    const recherche = this.route.snapshot.queryParamMap.get('recherche');
    if (!recherche) {
      return;
    }
    this.search.set(recherche);
    this.typeVenteSelected.set([]);
    this.fromDate.set(this.todayNgb());
    this.toDate.set(this.todayNgb());
    this.fromHour.set('00:00');
    this.toHour.set('23:59');
  }

  private restoreParams(): void {
    const p = this.toolbarService.params();
    this.typeVenteSelected.set(p.typeVente ?? []);
    this.search.set(p.search || '');
    this.global.set(p.global ?? true);
    this.selectedUserId.set(p.selectedUserId);
    this.selectedCassierId = p.selectedCassierId;
    this.fromDate.set(p.fromDate || this.todayNgb());
    this.toDate.set(p.toDate || this.todayNgb());
    this.fromHour.set(p.fromHour || '01:00');
    this.toHour.set(p.toHour || '23:59');
  }

  private loadAllUsers(): void {
    this.userService
      .query()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(res => {
        this.users.set(res.body || []);
      });
  }

  private buildParams(): any {
    return {
      search: this.search() || null,
      types: this.typeVenteSelected(),
      fromDate: this.ngbDateToIso(this.fromDate()),
      toDate: this.ngbDateToIso(this.toDate()),
      fromHour: this.fromHour(),
      toHour: this.toHour(),
      global: this.global(),
      userId: this.selectedUserId(),
    };
  }

  private fetchSales(page: number, size: number): void {
    this.loading.set(true);
    const params = this.buildParams();
    this.api
      .querySales({ page, size, ...params })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: res => {
          this.loading.set(false);
          this.onSuccess(res.body, res.headers, page);
        },
        error: () => this.loading.set(false),
      });
    this.api
      .querySalesTotalAmount(params)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: total => this.totalSalesAmount.set(total),
        error() {},
      });
  }

  private onSuccess(data: ISales[] | null, headers: HttpHeaders, page: number): void {
    this.totalItems.set(Number(headers.get('X-Total-Count')));
    this.page.set(page);
    this.sales.set(data || []);
    this.loading.set(false);
  }

  private saveParams(): void {
    this.toolbarService.update({
      typeVente: this.typeVenteSelected(),
      search: this.search() || null,
      global: this.global(),
      selectedUserId: this.selectedUserId(),
      selectedCassierId: this.selectedCassierId,
      fromDate: this.fromDate(),
      toDate: this.toDate(),
      fromHour: this.fromHour(),
      toHour: this.toHour(),
    });
  }

  private cancelSale(sale: ISales): void {
    if (!sale.saleId) {
      return;
    }
    showCommonModal(
      this.modalService,
      AnnulationVenteMessageComponent,
      {
        sale,
      },
      () => {
        this.loadPage();
      },
      'xl',
    );
  }

  private editSale(sale: ISales): void {
    this.loading.set(true);
    this.api
      .copyToEdit(sale.saleId!)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: res => {
          const saleId = res.body;
          this.router.navigate(['/sales-home'], { state: { saleInfo: { saleId, isEdit: true } } });
        },
        error: err => {
          this.notificationService.error(this.errorService.getErrorMessage(err), 'Modification de vente');
        },
      });
  }

  private todayNgb(): NgbDateStruct {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() };
  }

  private ngbDateToIso(date: NgbDateStruct | null): string | null {
    if (!date) {
      return null;
    }
    return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
  }

  private compactNgbDate(date: NgbDateStruct): string {
    return `${date.year}${String(date.month).padStart(2, '0')}${String(date.day).padStart(2, '0')}`;
  }
}
