import { Component, inject, OnDestroy, OnInit, ChangeDetectionStrategy, signal } from '@angular/core';
import { ICustomer, ISales } from '../../../../shared/model/index';
import { CustomerService } from '../../../../entities/customer/customer.service';
import { FormsModule } from '@angular/forms';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { ITEMS_PER_PAGE } from '../../../../shared/constants/pagination.constants';
import { CurrentSaleService } from '../../data-access/services/current-sale.service';
import { NgbActiveModal, NgbTooltip } from '@ng-bootstrap/ng-bootstrap';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import {
  AppTableLazyLoadEvent,
  ButtonComponent,
  CardComponent,
  ChampRechercheTableauDirective,
  DataTableComponent,
  LigneNavigableDirective,
  IconFieldComponent,
} from '../../../../shared/ui/index';

@Component({
  selector: 'app-assured-customer-list',
  templateUrl: './assured-customer-list.component.html',
  styleUrls: ['./assured-customer-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    ButtonComponent,
    ChampRechercheTableauDirective,
    DataTableComponent,
    LigneNavigableDirective,
    IconFieldComponent,
    CardComponent,
    NgbTooltip,
  ],
})
export class AssuredCustomerListComponent implements OnInit, OnDestroy {
  protected readonly customers = signal<ICustomer[]>([]);
  searchString?: string | null = '';
  headerLibelle: string;
  protected itemsPerPage = ITEMS_PER_PAGE;
  protected readonly page = signal<number | undefined>(undefined);
  protected readonly ngbPaginationPage = signal(1);
  protected readonly totalItems = signal(0);
  protected readonly loading = signal<boolean | undefined>(undefined);
  protected readonly selectedCustomer = signal<ICustomer | null>(null);
  private readonly currentSaleService = inject(CurrentSaleService);
  private readonly customerService = inject(CustomerService);
  private readonly activeModal = inject(NgbActiveModal);
  private searchSubject$ = new Subject<string>();
  private destroy$ = new Subject<void>();

  ngOnInit(): void {
    // Debounce search input
    this.searchSubject$.pipe(debounceTime(400), distinctUntilChanged(), takeUntil(this.destroy$)).subscribe(() => {
      this.loadPage(1);
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  protected onSearchInput(): void {
    this.searchSubject$.next(this.searchString || '');
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.cancel();
    } else if (event.key === 'Enter' && this.selectedCustomer()) {
      this.onSelect(this.selectedCustomer());
    }
  }

  protected onRowSelect(customer: ICustomer): void {
    this.selectedCustomer.set(customer);
  }

  protected onDbleClick(customer: ICustomer): void {
    this.onSelect(customer);
  }

  protected onSelect(customer: ICustomer): void {
    this.activeModal.close(customer);
  }

  protected cancel(): void {
    this.activeModal.dismiss();
  }

  protected loadPage(page?: number): void {
    const pageToLoad: number = page || this.page() || 1;
    this.customerService
      .queryAssuredCustomer({
        page: pageToLoad - 1,
        size: this.itemsPerPage,
        search: this.searchString,
        typeTiersPayant: this.currentSaleService.typeVo(),
      })
      .subscribe({
        next: (res: HttpResponse<ICustomer[]>) => this.onSuccess(res.body, res.headers, pageToLoad),
        error: () => this.onError(),
      });
  }

  protected lazyLoading(event: AppTableLazyLoadEvent): void {
    if (event) {
      this.page.set(event.first / event.rows);
      this.loading.set(true);
      this.customerService
        .queryAssuredCustomer({
          page: this.page(),
          size: event.rows,
          search: this.searchString,
          typeTiersPayant: this.currentSaleService.typeVo(),
        })
        .subscribe({
          next: (res: HttpResponse<ISales[]>) => this.onSuccess(res.body, res.headers, this.page()),
          error: () => this.onError(),
        });
    }
  }

  private onSuccess(data: ICustomer[] | null, headers: HttpHeaders, page: number): void {
    this.totalItems.set(Number(headers.get('X-Total-Count')));

    this.page.set(page);
    this.customers.set(data || []);
    this.ngbPaginationPage.set(this.page());
    this.loading.set(false);
  }

  private onError(): void {
    this.ngbPaginationPage.set(this.page() ?? 1);
    this.loading.set(false);
  }
}
