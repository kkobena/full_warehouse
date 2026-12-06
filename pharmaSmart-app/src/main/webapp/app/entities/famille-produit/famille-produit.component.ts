import { Component, inject, OnInit, viewChild, ChangeDetectionStrategy, signal } from '@angular/core';
import { FamilleProduitService } from './famille-produit.service';
import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { FormFamilleComponent } from './form-famille/form-famille.component';
import { IResponseDto } from '../../shared/util/response-dto';
import { IFamilleProduit } from '../../shared/model/famille-produit.model';
import { ITEMS_PER_PAGE } from '../../shared/constants/pagination.constants';
import {
  AppTableLazyLoadEvent,
  ButtonComponent,
  DataTableComponent,
  IconFieldComponent,
  SelectableRowDirective,
  ToolbarComponent,
} from '../../shared/ui';
import { NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { showCommonModal } from '../../shared/dialog/show-common-modal';
import { ErrorService } from '../../shared/error.service';
import { FileUploadDialogComponent } from '../groupe-tiers-payant/file-upload-dialog/file-upload-dialog.component';
import { finalize } from 'rxjs/operators';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { NgbConfirmDialogService } from '../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';
import { NotificationService } from '../../shared/services/notification.service';
import { CardComponent } from 'app/shared/ui';

@Component({
  selector: 'app-famille-produit',
  templateUrl: './famille-produit.component.html',
  styleUrl: './famille-produit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ToolbarComponent,
    CardComponent,
    ButtonComponent,
    DataTableComponent,
    SelectableRowDirective,
    IconFieldComponent,
    NgbTooltip,
    SpinnerComponent,
  ],
})
export class FamilleProduitComponent implements OnInit {
  responsedto!: IResponseDto;
  protected readonly entites = signal<IFamilleProduit[] | undefined>(undefined);
  protected readonly totalItems = signal(0);
  itemsPerPage = ITEMS_PER_PAGE;
  protected readonly page = signal(0);
  protected readonly loading = signal<boolean | undefined>(undefined);
  private readonly entityService = inject(FamilleProduitService);
  private readonly modalService = inject(NgbModal);
  private readonly errorService = inject(ErrorService);
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly notificationService = inject(NotificationService);
  private readonly spinner = viewChild.required<SpinnerComponent>('spinner');

  ngOnInit(): void {
    this.loadPage();
  }

  loadPage(page?: number, search?: string): void {
    const pageToLoad: number = page || this.page();
    const query: string = search || '';
    this.loading.set(true);
    this.entityService
      .query({
        page: pageToLoad,
        size: ITEMS_PER_PAGE,
        search: query,
      })
      .subscribe({
        next: (res: HttpResponse<IFamilleProduit[]>) => this.onSuccess(res.body, res.headers, pageToLoad),
        error: err => this.onError(err),
      });
  }

  lazyLoading(event: AppTableLazyLoadEvent): void {
    this.page.set(event.first / event.rows);
    this.loading.set(true);
    this.entityService
      .query({
        page: this.page(),
        size: event.rows,
        search: '',
      })
      .subscribe({
        next: (res: HttpResponse<IFamilleProduit[]>) => this.onSuccess(res.body, res.headers, this.page()),
        error: err => this.onError(err),
      });
  }

  private onConfirmDelete(id: number): void {
    this.confirmDialog.onConfirm(
      () => {
        // Le refus du serveur — « encore utilisé par N produit(s) » — était perdu : l'appel
        // n'avait aucun gestionnaire d'erreur, la ligne restait à l'écran et l'utilisateur
        // croyait à une suppression silencieuse. C'est pourtant le SEUL moment où l'on
        // apprend qu'un référentiel est encore porté par des fiches.
        this.entityService.delete(id).subscribe({
          next: () => this.loadPage(0),
          error: err => this.onError(err),
        });
      },
      'Suppression',
      'Êtes-vous sûr de vouloir supprimer ?',
    );
  }

  delete(entity: IFamilleProduit): void {
    this.confirmDelete(entity.id);
  }

  confirmDelete(id: number): void {
    this.onConfirmDelete(id);
  }

  search(event: any): void {
    this.loadPage(0, event.target.value);
  }

  showFileDialog(): void {
    showCommonModal(
      this.modalService,
      FileUploadDialogComponent,
      {},
      result => {
        this.spinner().show();
        this.uploadFileResponse(this.entityService.uploadFile(result));
      },
      'xl',
    );
  }

  addNewEntity(): void {
    showCommonModal(
      this.modalService,
      FormFamilleComponent,
      {
        familleProduit: null,
        header: "Ajout d'une nouvelle famille de produit",
      },
      () => {
        this.loadPage(0);
      },
      'xl',
    );
  }

  onEdit(entity: IFamilleProduit): void {
    showCommonModal(
      this.modalService,
      FormFamilleComponent,
      {
        familleProduit: entity,
        header: 'Modification de ' + entity.libelle,
      },
      () => {
        this.loadPage(0);
      },
      'xl',
    );
  }

  protected onSaveError(error: HttpErrorResponse): void {
    this.notificationService.error(this.errorService.getErrorMessage(error));
    this.showFileDialog();
  }

  protected uploadFileResponse(result: Observable<HttpResponse<IResponseDto>>): void {
    result.pipe(finalize(() => this.spinner().hide())).subscribe({
      next: (res: HttpResponse<IResponseDto>) => this.onPocesCsvSuccess(res.body),
      error: err => this.onSaveError(err),
    });
  }

  protected onSuccess(data: IFamilleProduit[] | null, headers: HttpHeaders, page: number): void {
    this.totalItems.set(Number(headers.get('X-Total-Count')));
    this.page.set(page);
    this.entites.set(data || []);
    this.loading.set(false);
  }

  protected onError(error: HttpErrorResponse): void {
    this.loading.set(false);
    this.notificationService.error(this.errorService.getErrorMessage(error));
  }

  private onPocesCsvSuccess(responseDto: IResponseDto | null): void {
    if (responseDto) {
      this.responsedto = responseDto;
      this.loadPage(0);
    }
  }
}
