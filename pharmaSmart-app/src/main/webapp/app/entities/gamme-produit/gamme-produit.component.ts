import { ChangeDetectionStrategy, Component, inject, OnInit, viewChild, signal } from '@angular/core';
import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { GammeProduitService } from './gamme-produit.service';

import { FormGammeComponent } from './form-gamme/form-gamme.component';
import { IGammeProduit } from '../../shared/model/gamme-produit.model';
import { ITEMS_PER_PAGE } from '../../shared/constants/pagination.constants';
import { IResponseDto } from '../../shared/util/response-dto';
import {
  AppTableLazyLoadEvent,
  ButtonComponent,
  DataTableComponent,
  IconFieldComponent,
  SelectableRowDirective,
  ToolbarComponent,
} from '../../shared/ui';
import { showCommonModal } from '../../shared/dialog/show-common-modal';
import { NotificationService } from '../../shared/services/notification.service';
import { ErrorService } from '../../shared/error.service';
import { NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { FileUploadDialogComponent } from '../groupe-tiers-payant/file-upload-dialog/file-upload-dialog.component';
import { finalize } from 'rxjs/operators';
import { SpinnerComponent } from '../../shared/spinner/spinner.component';
import { CardComponent } from 'app/shared/ui';
import { NgbConfirmDialogService } from '../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';

@Component({
  selector: 'app-gamme-produit',
  templateUrl: './gamme-produit.component.html',
  styleUrl: './gamme-produit.component.scss',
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
export class GammeProduitComponent implements OnInit {
  protected responsedto!: IResponseDto;
  protected readonly entites = signal<IGammeProduit[]>([]);
  protected readonly totalItems = signal(0);
  protected itemsPerPage = ITEMS_PER_PAGE;
  protected readonly page = signal(0);
  protected readonly loading = signal(false);
  protected readonly isSaving = signal(false);
  private readonly entityService = inject(GammeProduitService);
  private readonly modalService = inject(NgbModal);
  private readonly spinner = viewChild.required<SpinnerComponent>('spinner');
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly notificationService = inject(NotificationService);
  private readonly errorService = inject(ErrorService);

  ngOnInit(): void {
    this.loadPage();
  }

  protected loadPage(page?: number, search?: string): void {
    const pageToLoad: number = page || this.page();
    const query: string = search || '';
    this.loading.set(true);
    this.entityService
      .query({
        page: pageToLoad,
        size: this.itemsPerPage,
        search: query,
      })
      .subscribe({
        next: (res: HttpResponse<IGammeProduit[]>) => this.onSuccess(res.body, res.headers, pageToLoad),
        error: () => this.onError(),
      });
  }

  protected lazyLoading(event: AppTableLazyLoadEvent): void {
    this.page.set(event.first / event.rows);
    this.loading.set(true);
    this.entityService
      .query({
        page: this.page(),
        size: event.rows,
        search: '',
      })
      .subscribe({
        next: (res: HttpResponse<IGammeProduit[]>) => this.onSuccess(res.body, res.headers, this.page()),
        error: () => this.onError(),
      });
  }

  protected confirm(id: number): void {
    this.confirmDialog.onConfirm(
      () => {
        // Le refus du serveur — « encore utilisé par N produit(s) » — était perdu : l'appel
        // n'avait aucun gestionnaire d'erreur, la ligne restait à l'écran et l'utilisateur
        // croyait à une suppression silencieuse. C'est pourtant le SEUL moment où l'on
        // apprend qu'un référentiel est encore porté par des fiches.
        this.entityService.delete(id).subscribe({
          next: () => this.loadPage(0),
          error: err => this.onErreurSuppression(err),
        });
      },
      'Suppression',
      'Êtes-vous sûr de vouloir supprimer ?',
    );
  }

  protected delete(entity: IGammeProduit): void {
    this.confirmDelete(entity.id);
  }

  protected confirmDelete(id: number): void {
    this.confirm(id);
  }

  protected search(event: any): void {
    this.loadPage(0, event.target.value);
  }

  protected showFileDialog(): void {
    showCommonModal(
      this.modalService,
      FileUploadDialogComponent,
      {},
      result => {
        this.spinner().show();
        this.uploadFileResponse(this.entityService.uploadFile(result));
      },
      'lg',
    );
  }

  protected addNewEntity(): void {
    showCommonModal(
      this.modalService,
      FormGammeComponent,
      {
        gamme: null,
        header: "Ajout d'une nouvelle gamme de produit",
      },
      () => {
        this.loadPage(0);
      },
      'lg',
    );
  }

  protected onEdit(entity: IGammeProduit): void {
    showCommonModal(
      this.modalService,
      FormGammeComponent,
      {
        gamme: entity,
        header: 'Modification de ' + entity.libelle,
      },
      () => {
        this.loadPage(0);
      },
      'lg',
    );
  }

  private onSuccess(data: IGammeProduit[] | null, headers: HttpHeaders, page: number): void {
    this.totalItems.set(Number(headers.get('X-Total-Count')));
    this.page.set(page);
    this.entites.set(data || []);
    this.loading.set(false);
  }

  private onError(): void {
    this.loading.set(false);
  }

  /**
   * Le refus du serveur, tel quel : lui seul dit COMBIEN de produits portent encore cette
   * gamme. `onError()` ne faisait qu'éteindre le voyant de chargement, sans un mot.
   */
  private onErreurSuppression(erreur: HttpErrorResponse): void {
    this.loading.set(false);
    this.notificationService.error(this.errorService.getErrorMessage(erreur));
  }

  private onSaveError(): void {
    this.isSaving.set(false);
  }

  private uploadFileResponse(result: Observable<HttpResponse<IResponseDto>>): void {
    result.pipe(finalize(() => this.spinner().hide())).subscribe({
      next: (res: HttpResponse<IResponseDto>) => this.onPocesCsvSuccess(res.body),
      error: () => this.onSaveError(),
    });
  }

  private onPocesCsvSuccess(responseDto: IResponseDto | null): void {
    if (responseDto) {
      this.responsedto = responseDto;
    }
    this.loadPage(0);
  }
}
