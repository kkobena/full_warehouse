import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { HttpErrorResponse, HttpHeaders, HttpResponse } from '@angular/common/http';
import { FormeProduitService } from './forme-produit.service';
import { ITEMS_PER_PAGE } from '../../shared/constants/pagination.constants';
import { IFormProduit } from '../../shared/model/form-produit.model';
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
import { FormFormeProduitComponent } from './form-forme-produit/form-forme-produit.component';
import { NgbModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { CardComponent } from 'app/shared/ui';
import { NgbConfirmDialogService } from '../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';

@Component({
  selector: 'app-forme-produit',
  templateUrl: './forme-produit.component.html',
  styleUrl: './forme-produit.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ToolbarComponent, CardComponent, ButtonComponent, DataTableComponent, SelectableRowDirective, IconFieldComponent, NgbTooltip],
})
export class FormeProduitComponent implements OnInit {
  protected readonly entites = signal<IFormProduit[] | undefined>(undefined);
  protected readonly totalItems = signal(0);
  protected itemsPerPage = ITEMS_PER_PAGE;
  protected readonly page = signal(0);
  protected readonly loading = signal<boolean | undefined>(undefined);

  private readonly modalService = inject(NgbModal);
  private readonly entityService = inject(FormeProduitService);
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly notificationService = inject(NotificationService);
  private readonly errorService = inject(ErrorService);

  ngOnInit(): void {
    this.loadPage();
  }

  protected search(event: any): void {
    this.loadPage(0, event.target.value);
  }

  protected loadPage(page?: number, search?: string): void {
    const pageToLoad: number = page || this.page();
    this.loading.set(true);
    this.entityService
      .query({
        page: pageToLoad,
        size: this.itemsPerPage,
        search: search || null,
      })
      .subscribe({
        next: (res: HttpResponse<IFormProduit[]>) => this.onSuccess(res.body, res.headers, pageToLoad),
        error: () => this.onError(),
      });
  }

  protected lazyLoading(event: AppTableLazyLoadEvent): void {
    if (event) {
      this.page.set(event.first / event.rows);
      this.loading.set(true);
      this.entityService
        .query({
          page: this.page(),
          size: event.rows,
        })
        .subscribe({
          next: (res: HttpResponse<IFormProduit[]>) => this.onSuccess(res.body, res.headers, this.page()),
          error: () => this.onError(),
        });
    }
  }

  protected addNewEntity(): void {
    showCommonModal(
      this.modalService,
      FormFormeProduitComponent,
      {
        entity: null,
        header: "Ajout d'une nouvelle forme de produit",
      },
      () => {
        this.loadPage(0);
      },
      'lg',
    );
  }

  protected onEdit(entity: IFormProduit): void {
    showCommonModal(
      this.modalService,
      FormFormeProduitComponent,
      {
        entity,
        header: 'Modification de ' + entity.libelle,
      },
      () => {
        this.loadPage(0);
      },
      'lg',
    );
  }

  protected delete(entity: IFormProduit): void {
    if (entity) {
      this.confirmDelete(entity.id);
    }
  }

  protected confirmDelete(id: number): void {
    this.confirm(id);
  }

  private confirm(id: number): void {
    this.confirmDialog.onConfirm(
      () => {
        this.entityService.delete(id).subscribe({
          next: () => this.loadPage(0),
          error: err => this.onErreurSuppression(err),
        });
      },
      'Suppression',
      'Êtes-vous sûr de vouloir supprimer ?',
    );
  }

  private onSuccess(data: IFormProduit[] | null, headers: HttpHeaders, page: number): void {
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
   * forme. `onError()` ne faisait qu'éteindre le voyant de chargement, sans un mot — la
   * suppression paraissait silencieusement aboutie alors que rien n'avait bougé.
   */
  private onErreurSuppression(erreur: HttpErrorResponse): void {
    this.loading.set(false);
    this.notificationService.error(this.errorService.getErrorMessage(erreur));
  }
}
