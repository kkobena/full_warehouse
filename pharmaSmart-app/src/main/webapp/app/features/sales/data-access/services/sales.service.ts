import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';

import { SERVER_API_URL } from 'app/app.constants';
import { ISales, SaleId } from 'app/shared/model/sales.model';
import { UtilisationCleSecurite } from '../../../../entities/action-autorisation/utilisation-cle-securite.model';

type EntityResponseType = HttpResponse<ISales>;

@Injectable({ providedIn: 'root' })
export class SalesService {
  private readonly resourceUrl = SERVER_API_URL + 'api/sales';
  private readonly http = inject(HttpClient);

  authorizeAction(utilisationCleSecurite: UtilisationCleSecurite): Observable<HttpResponse<{}>> {
    return this.http.post(this.resourceUrl + '/comptant/authorize-action', utilisationCleSecurite, { observe: 'response' });
  }

  updateDate(sales: ISales): Observable<EntityResponseType> {
    return this.http.put<ISales>(this.resourceUrl + '/assurance/date', sales, { observe: 'response' });
  }

  find(id: SaleId): Observable<EntityResponseType> {
    return this.http.get<ISales>(`${this.resourceUrl}/${id.id}/${id.saleDate}`, { observe: 'response' });
  }

  print(id: SaleId): Observable<Blob> {
    return this.http.get(`${this.resourceUrl}/print/invoice/${id.id}/${id.saleDate}`, { responseType: 'blob' });
  }

  printReceipt(id: SaleId): Observable<{}> {
    return this.http.get(`${this.resourceUrl}/print/receipt/${id.id}/${id.saleDate}`, { observe: 'response' });
  }

  rePrintReceipt(id: SaleId): Observable<{}> {
    return this.http.get(`${this.resourceUrl}/re-print/receipt/${id.id}/${id.saleDate}`, { observe: 'response' });
  }

  getEscPosReceiptForTauri(id: SaleId, isEdition = false): Observable<ArrayBuffer> {
    return this.http.get(`${this.resourceUrl}/receipt/tauri/${id.id}/${id.saleDate}`, {
      params: { isEdition },
      responseType: 'arraybuffer',
    });
  }

  printInvoice(id: SaleId): Observable<Blob> {
    return this.http.get(`${this.resourceUrl}/print/invoice/${id.id}/${id.saleDate}`, { responseType: 'blob' });
  }
}
