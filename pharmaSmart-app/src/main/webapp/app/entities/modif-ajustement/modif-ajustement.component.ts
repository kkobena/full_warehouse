import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { ModifAjustementService } from './motif-ajustement.service';
import { ITEMS_PER_PAGE } from '../../shared/constants/pagination.constants';
import { IMotifAjustement } from '../../shared/model/motif-ajustement.model';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { FormMotifAjustementComponent } from './form-motif-ajustement/form-motif-ajustement.component';
import { FormsModule } from '@angular/forms';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { showCommonModal } from '../../shared/dialog/show-common-modal';
import { CardComponent, ToolbarComponent } from 'app/shared/ui';
import { AppTableLazyLoadEvent, ButtonComponent, DataTableComponent, IconFieldComponent } from '../../shared/ui';
import { NgbConfirmDialogService } from '../../shared/dialog/ngb-confirm-dialog/ngb-confirm-dialog.directive';

@Component({
  selector: 'app-modif-ajustement',
  templateUrl: './modif-ajustement.component.html',
  styleUrl: './modif-ajustement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ToolbarComponent, CardComponent, RouterModule, FormsModule, ButtonComponent, DataTableComponent, IconFieldComponent],
})
export class ModifAjustementComponent implements OnInit {
  protected readonly entites = signal<IMotifAjustement[] | undefined>(undefined);
  protected readonly totalItems = signal(0);
  protected itemsPerPage = ITEMS_PER_PAGE;
  protected readonly page = signal(0);
  protected readonly loading = signal<boolean | undefined>(undefined);
  private readonly confirmDialog = inject(NgbConfirmDialogService);
  private readonly modalService = inject(NgbModal);
  private readonly entityService = inject(ModifAjustementService);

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
        size: ITEMS_PER_PAGE,
        search: query,
      })
      .subscribe({
        next: (res: HttpResponse<IMotifAjustement[]>) => this.onSuccess(res.body, res.headers, pageToLoad),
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
        next: (res: HttpResponse<IMotifAjustement[]>) => this.onSuccess(res.body, res.headers, this.page()),
        error: () => this.onError(),
      });
  }

  protected delete(entity: IMotifAjustement): void {
    this.confirm(entity.id);
  }

  protected search(event: any): void {
    this.loadPage(0, event.target.value);
  }

  protected addNewEntity(): void {
    showCommonModal(
      this.modalService,
      FormMotifAjustementComponent,
      {
        entity: null,
        header: "Ajout d'un nouveau motif d'ajustement",
      },
      () => {
        this.loadPage(0);
      },
      'lg',
    );
  }

  protected onEdit(entity: IMotifAjustement): void {
    showCommonModal(
      this.modalService,
      FormMotifAjustementComponent,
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

  private confirm(id: number): void {
    this.confirmDialog.onConfirm(
      () => {
        this.entityService.delete(id).subscribe(() => {
          this.loadPage(0);
        });
      },
      'Suppression',
      'Êtes-vous sûr de vouloir supprimer ?',
    );
  }

  private onSuccess(data: IMotifAjustement[] | null, headers: HttpHeaders, page: number): void {
    this.totalItems.set(Number(headers.get('X-Total-Count')));
    this.page.set(page);

    this.entites.set(data || []);
    this.loading.set(false);
  }

  private onError(): void {
    this.loading.set(false);
  }
}
