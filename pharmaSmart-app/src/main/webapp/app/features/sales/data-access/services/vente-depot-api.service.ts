import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';

import { SERVER_API_URL } from '../../../../app.constants';
import { createRequestOptions } from '../../../../shared/util/request-util';
import { FinalyseSale, ISales, SaleId, UpdateSaleInfo } from '../../../../shared/model/sales.model';
import { ISalesLine, SaleLineId } from '../../../../shared/model/sales-line.model';
import { map } from 'rxjs/operators';
import { relireVente } from './sales-api.service';

/**
 * Service HTTP dédié aux ventes dépôt (/api/vente-depot/*)
 * Ne contient aucune logique métier — uniquement des appels HTTP.
 */
@Injectable({ providedIn: 'root' })
export class VenteDepotApiService {
  private readonly resourceUrl = SERVER_API_URL + 'api/vente-depot';
  private readonly stockDpotsUrl = SERVER_API_URL + 'api/stock-depots/sales';
  private readonly http = inject(HttpClient);

  /**
   * Ventes dépôt paginées, **sans les lignes** : le serveur ne renseigne que `itemCount`.
   * Le détail se charge au dépliage, via {@link findSaleLines}.
   */
  query(req?: any): Observable<HttpResponse<ISales[]>> {
    const options = createRequestOptions(req);
    return this.http.get<ISales[]>(this.stockDpotsUrl, { params: options, observe: 'response' });
  }

  /** Lignes d'une vente, chargées à la demande quand l'utilisateur déplie sa ligne. */
  findSaleLines(saleId: SaleId): Observable<ISalesLine[]> {
    return this.http.get<ISalesLine[]>(`${SERVER_API_URL}api/sales-lines/${saleId.id}/${saleId.saleDate}`);
  }

  /**
   * Export tableur d'une vente dépôt.
   *
   * <p>Servi par `StockDepotResource`, pas par `/api/vente-depot` : c'est le même couple
   * d'endpoints que celui de l'écran « Achats dépôts ».
   */
  exportToExcel(saleId: SaleId): Observable<HttpResponse<Blob>> {
    return this.exportSale(saleId, 'excel');
  }

  exportToCsv(saleId: SaleId): Observable<HttpResponse<Blob>> {
    return this.exportSale(saleId, 'csv');
  }

  private exportSale(saleId: SaleId, format: 'excel' | 'csv'): Observable<HttpResponse<Blob>> {
    return this.http.get(`${SERVER_API_URL}api/stock-depots/export/${saleId.id}/${saleId.saleDate}/${format}`, {
      observe: 'response',
      responseType: 'blob',
    });
  }

  create(sales: ISales): Observable<HttpResponse<ISales>> {
    return this.http.post<ISales>(this.resourceUrl, sales, { observe: 'response' });
  }

  // Opérations sur les lignes et la remise : chacune renvoie la vente recalculée, demandée par
  // `relireVente` (lot 5 du plan d'amélioration du module des ventes) — plus de second appel `findSale`.

  addItem(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.post<ISales>(`${this.resourceUrl}/add-item`, salesLine, { params: relireVente(vente) });
  }

  updateItemQtySold(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/update-item/quantity-sold`, salesLine, { params: relireVente(vente) });
  }

  updateItemPrice(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/update-item/price`, salesLine, { params: relireVente(vente) });
  }

  deleteItem(id: SaleLineId, vente: SaleId): Observable<ISales> {
    return this.http.delete<ISales>(`${this.resourceUrl}/delete-item/${id.id}/${id.saleDate}`, { params: relireVente(vente) });
  }

  save(sales: ISales): Observable<HttpResponse<FinalyseSale>> {
    return this.http.put<FinalyseSale>(`${this.resourceUrl}/save`, sales, { observe: 'response' });
  }

  addRemise(key: UpdateSaleInfo): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/add-remise`, key, { params: relireVente(key.id) });
  }

  removeRemise(saleId: SaleId): Observable<ISales> {
    return this.http.delete<ISales>(`${this.resourceUrl}/remove-remise/${saleId.id}/${saleId.saleDate}`, { params: relireVente(saleId) });
  }

  changeDepot(id: SaleId, depotId: number): Observable<HttpResponse<SaleId>> {
    const options = createRequestOptions({ depotId, saleId: id.id, saleDate: id.saleDate });
    return this.http.get<SaleId>(`${this.resourceUrl}/change-depot`, { params: options, observe: 'response' });
  }

  incrementItemQtyRequested(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/increment-item/quantity-requested`, salesLine, { params: relireVente(vente) });
  }

  setItemQtyRequested(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/set-item/quantity-requested`, salesLine, { params: relireVente(vente) });
  }
  /** La vente telle qu'enregistrée, pour revenir sur une saisie que le serveur a refusée. */
  findSale(id: SaleId): Observable<ISales> {
    return this.http.get<ISales>(`${this.resourceUrl}/${id.id}/${id.saleDate}`);
  }

  printInvoice(id: SaleId): Observable<Blob> {
    return this.http.get(`${this.resourceUrl}/print/invoice/${id.id}/${id.saleDate}`, { responseType: 'blob' });
  }

  deletePrevente(saleId: SaleId): Observable<void> {
    return this.http
      .delete<void>(`${this.resourceUrl}/prevente/${saleId.id}/${saleId.saleDate}`, { observe: 'response' })
      .pipe(map((): void => undefined));
  }
}
