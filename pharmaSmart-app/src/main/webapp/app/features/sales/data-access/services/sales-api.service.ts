import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpHeaders, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import type { IDataMatrixInfo } from '../../../../shared/model/data-matrix-info.model';

import { SERVER_API_URL } from '../../../../app.constants';
import { createRequestOptions } from '../../../../shared/util/request-util';
import { FinalyseSale, ISales, SaleId, UpdateSaleInfo } from '../../../../shared/model/sales.model';
import { ISalesLine, SaleLineId } from '../../../../shared/model/sales-line.model';
import { IClientTiersPayant } from '../../../../shared/model';
import { construireCorpsCloture } from './corps-cloture-vente';

/**
 * Sales API Service
 * Handles all HTTP communication with the backend for sales operations
 */
@Injectable({ providedIn: 'root' })
export class SalesApiService {
  private readonly resourceUrl = SERVER_API_URL + 'api/sales';
  private readonly http = inject(HttpClient);

  /**
   * Create a cash sale (vente comptant)
   */
  createComptantSale(sales: ISales): Observable<ISales> {
    return this.http.post<ISales>(`${this.resourceUrl}/comptant`, sales, { observe: 'response' }).pipe(map(res => res.body!));
  }

  /**
   * Update a cash sale
   */
  updateComptantSale(sales: ISales): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/comptant`, sales, { observe: 'response' }).pipe(map(res => res.body!));
  }

  /**
   * Save a cash sale (finalize)
   */
  saveCashSale(sales: ISales): Observable<FinalyseSale> {
    return this.http
      .put<FinalyseSale>(this.resourceUrl + '/comptant/save', construireCorpsCloture(sales, 'VNO'), { observe: 'response' })
      .pipe(map(res => res.body!));
  }

  /**
   * Create an insurance sale (vente assurance)
   */
  createAssuranceSale(sales: ISales): Observable<ISales> {
    return this.http.post<ISales>(`${this.resourceUrl}/assurance`, sales, { observe: 'response' }).pipe(map(res => res.body!));
  }

  /**
   * Update an insurance sale
   */
  updateAssuranceSale(sales: ISales): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/assurance`, sales, { observe: 'response' }).pipe(map(res => res.body!));
  }

  /**
   * Save an insurance sale (finalize)
   */
  saveAssuranceSale(sales: ISales): Observable<FinalyseSale> {
    return this.http
      .put<FinalyseSale>(this.resourceUrl + '/assurance/save', construireCorpsCloture(sales, 'VO'), { observe: 'response' })
      .pipe(map(res => res.body!));
  }

  /**
   * Finalize a presale (comptant)
   */
  finalizePresaleComptant(sales: ISales, transform = true): Observable<void> {
    if (transform) {
      return this.http
        .put<void>(`${this.resourceUrl}/comptant/finalize-prevente-and-transform`, construireCorpsCloture(sales, 'VNO'), {
          observe: 'response',
        })
        .pipe(map((): void => undefined));
    }
    return this.http
      .put<void>(`${this.resourceUrl}/comptant/finalize-prevente`, construireCorpsCloture(sales, 'VNO'), { observe: 'response' })
      .pipe(map((): void => undefined));
  }

  /**
   * Finalize a presale (assurance/carnet)
   */
  finalizePresaleAssurance(sales: ISales, transform = true): Observable<void> {
    if (transform) {
      return this.http
        .put<void>(`${this.resourceUrl}/assurance/finalize-prevente-and-transform`, construireCorpsCloture(sales, 'VO'), {
          observe: 'response',
        })
        .pipe(map((): void => undefined));
    }
    return this.http
      .put<void>(`${this.resourceUrl}/assurance/finalize-prevente`, construireCorpsCloture(sales, 'VO'), { observe: 'response' })
      .pipe(map((): void => undefined));
  }

  /**
   * Note: CARNET utilise les mêmes endpoints que ASSURANCE
   * La différenciation se fait via sale.type = 'CARNET' ou 'ASSURANCE'
   * Utiliser createAssuranceSale() et updateAssuranceSale() pour CARNET également
   */

  /**
   * Find a sale by ID
   * Find current sale
   */
  findSale(id: SaleId): Observable<ISales> {
    return this.http.get<ISales>(`${this.resourceUrl}/${id.id}/${id.saleDate}`, { observe: 'response' }).pipe(map(res => res.body!));
  }

  querySales(req?: any): Observable<HttpResponse<ISales[]>> {
    const options = createRequestOptions(req);
    return this.http.get<ISales[]>(this.resourceUrl, { params: options, observe: 'response' });
  }

  querySalesTotalAmount(req?: any): Observable<number> {
    const options = createRequestOptions(req);
    return this.http.get<number>(`${this.resourceUrl}/total-amount`, { params: options });
  }

  /**
   * Export filtered journal to Excel
   */
  exportJournal(req?: any): Observable<HttpResponse<Blob>> {
    const options = createRequestOptions(req);
    return this.http.get(`${this.resourceUrl}/export`, { params: options, responseType: 'blob', observe: 'response' });
  }

  /**
   * Delete a sale
   */
  deleteSale(id: SaleId): Observable<void> {
    return this.http.delete<void>(`${this.resourceUrl}/${id.id}/${id.saleDate}`, { observe: 'response' }).pipe(map((): void => undefined));
  }

  /**
   * Cancel a comptant sale
   */
  cancelComptant(id: SaleId, cancelComment: string): Observable<HttpResponse<{}>> {
    return this.http.delete(`${this.resourceUrl}/cancel/comptant/${id.id}/${id.saleDate}`, {
      params: { cancelComment },
      observe: 'response',
    });
  }

  /**
   * Cancel an assurance sale
   */
  cancelAssurance(id: SaleId, cancelComment: string): Observable<HttpResponse<{}>> {
    return this.http.delete(`${this.resourceUrl}/cancel/assurance/${id.id}/${id.saleDate}`, {
      params: { cancelComment },
      observe: 'response',
    });
  }

  /**
   * Update sale date
   */
  updateSaleDate(sales: ISales): Observable<ISales> {
    return this.http.put<ISales>(this.resourceUrl + '/assurance/date', sales, { observe: 'response' }).pipe(map(res => res.body!));
  }

  /**
   * Add complementary third-party payer (tiers payant complémentaire) to an insurance sale
   * @param saleId
   * @param clientTiersPayant
   */
  /** Ajoute un tiers payant complémentaire ; renvoie la vente recalculée. */
  addTiersPayantComplementaire(saleId: SaleId, clientTiersPayant: IClientTiersPayant): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/add-assurance/assurance/${saleId.id}/${saleId.saleDate}`, clientTiersPayant, {
      params: relireVente(saleId),
    });
  }

  /**
   * Print sale invoice
   */
  printInvoice(id: SaleId): Observable<Blob> {
    return this.http.get(`${this.resourceUrl}/print/invoice/${id.id}/${id.saleDate}`, { responseType: 'blob' });
  }

  countPendingSales(req?: any): Observable<HttpResponse<number>> {
    const options = createRequestOptions(req);
    return this.http.get<number>(this.resourceUrl + '/vente-en-attente-count', {
      params: options,
      observe: 'response',
    });
  }

  printReceipt(id: SaleId): Observable<HttpResponse<void>> {
    return this.http.get<void>(`${this.resourceUrl}/print/receipt/${id.id}/${id.saleDate}`, { observe: 'response' });
  }

  /** * Get ESC/POS receipt data for Tauri integration * Returns raw ESC/POS byte array to be sent directly to printer */
  getEscPosReceiptForTauri(id: SaleId, isEdition = false): Observable<ArrayBuffer> {
    return this.http.get(`${this.resourceUrl}/receipt/tauri/${id.id}/${id.saleDate}`, {
      params: { isEdition },
      responseType: 'arraybuffer',
    });
  }

  // ============================================
  // SALES LINE OPERATIONS
  // ============================================
  //
  // Chaque opération renvoie la vente recalculée par le serveur (lot 5 du plan d'amélioration du
  // module) : les paramètres `venteId` / `venteDate` choisissent la variante qui relit la vente dans
  // la même requête, au lieu de renvoyer la ligne et d'obliger à un second appel `findSale`. Sans eux,
  // le serveur répond comme avant — c'est ce qu'attend encore l'application Android.

  /** Ajoute un produit à une vente comptant (ou un devis). */
  addItemComptant(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.post<ISales>(`${this.resourceUrl}/add-item/comptant`, salesLine, { params: relireVente(vente) });
  }

  /** Ajoute un produit à une vente assurance ou carnet. */
  addItemAssurance(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.post<ISales>(`${this.resourceUrl}/add-item/assurance`, salesLine, { params: relireVente(vente) });
  }

  /** Change la quantité servie d'une ligne. */
  updateItemQtySold(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/update-item/quantity-sold`, salesLine, { params: relireVente(vente) });
  }

  /** AJOUTE la quantité à celle de la ligne (produit ajouté de nouveau depuis la recherche, forçage de stock). */
  incrementItemQtyRequested(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/increment-item/quantity-requested`, salesLine, { params: relireVente(vente) });
  }

  /** Variante assurance / carnet de {@link incrementItemQtyRequested}. */
  incrementItemQtyRequestedAssurance(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/increment-item/quantity-requested/assurance`, salesLine, {
      params: relireVente(vente),
    });
  }

  /** REMPLACE la quantité demandée de la ligne (saisie dans le tableau). */
  setItemQtyRequested(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/set-item/quantity-requested`, salesLine, { params: relireVente(vente) });
  }

  /** Variante assurance / carnet de {@link setItemQtyRequested}. */
  setItemQtyRequestedAssurance(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/set-item/quantity-requested/assurance`, salesLine, {
      params: relireVente(vente),
    });
  }

  /** Marque ou démarque une ligne « non remboursée » (ventes assurance et carnet). */
  updateItemNonRembourse(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/update-item/non-rembourse/assurance`, salesLine, {
      params: relireVente(vente),
    });
  }

  /** Change le prix unitaire d'une ligne. */
  updateItemPrice(salesLine: ISalesLine, vente: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/update-item/price`, salesLine, { params: relireVente(vente) });
  }

  /** Supprime une ligne d'une vente comptant. */
  deleteItem(id: SaleLineId, vente: SaleId): Observable<ISales> {
    return this.http.delete<ISales>(`${this.resourceUrl}/delete-item/${id.id}/${id.saleDate}`, { params: relireVente(vente) });
  }

  /** Supprime une ligne d'une vente assurance ou carnet. */
  deleteItemFromAssurance(id: SaleLineId, vente: SaleId): Observable<ISales> {
    return this.http.delete<ISales>(`${this.resourceUrl}/delete-item/assurance/${id.id}/${id.saleDate}`, {
      params: relireVente(vente),
    });
  }

  /** Applique une remise globale à une vente comptant. */
  addRemise(key: UpdateSaleInfo): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/comptant/add-remise`, key, { params: relireVente(key.id) });
  }

  /** Applique une remise globale à une vente assurance ou carnet. */
  addAssuranceRemise(key: UpdateSaleInfo): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/assurance/add-remise`, key, { params: relireVente(key.id) });
  }

  /** Retire la remise d'une vente comptant. */
  removeRemiseFromCashSale(saleId: SaleId): Observable<ISales> {
    return this.http.delete<ISales>(`${this.resourceUrl}/comptant/remove-remise/${saleId.id}/${saleId.saleDate}`, {
      params: relireVente(saleId),
    });
  }

  /** Retire la remise d'une vente assurance ou carnet. */
  removeRemiseFromAssuranceSale(saleId: SaleId): Observable<ISales> {
    return this.http.delete<ISales>(`${this.resourceUrl}/assurance/remove-remise/${saleId.id}/${saleId.saleDate}`, {
      params: relireVente(saleId),
    });
  }

  // ============================================
  // PENDING SALES (MISE EN ATTENTE)
  // ============================================

  /**
   * Put comptant sale on standby (prévente)
   * Sets sale status to STANDBY without finalizing
   */
  putComptantOnStandby(sales: ISales): Observable<FinalyseSale> {
    return this.http
      .put<FinalyseSale>(`${this.resourceUrl}/comptant/put-on-hold`, construireCorpsCloture(sales, 'VNO'), { observe: 'response' })
      .pipe(map(res => res.body!));
  }

  /**
   * Put assurance/carnet sale on standby (prévente)
   * Sets sale status to STANDBY without finalizing
   */
  putAssuranceOnStandby(sales: ISales): Observable<FinalyseSale> {
    return this.http
      .put<FinalyseSale>(`${this.resourceUrl}/assurance/put-on-hold`, construireCorpsCloture(sales, 'VO'), { observe: 'response' })
      .pipe(map(res => res.body!));
  }

  /**
   * Get all pending sales
   * Returns list of sales waiting to be completed
   */
  getPendingSales(req: any): Observable<ISales[]> {
    const params = createRequestOptions(req);
    return this.http
      .get<ISales[]>(`${this.resourceUrl}/prevente`, {
        params,
        observe: 'response',
      })
      .pipe(map(res => res.body || []));
  }

  /**
   * Delete pending sale (prévente) for vno (comptant)
   */
  deletePreventeComptant(saleId: SaleId): Observable<void> {
    return this.http
      .delete<void>(`${this.resourceUrl}/prevente/${saleId.id}/${saleId.saleDate}`, { observe: 'response' })
      .pipe(map((): void => undefined));
  }

  /**
   * Delete pending sale (prévente) for assurance/carnet
   */
  deletePreventeAssurance(saleId: SaleId): Observable<void> {
    return this.http
      .delete<void>(`${this.resourceUrl}/prevente/assurance/${saleId.id}/${saleId.saleDate}`, { observe: 'response' })
      .pipe(map((): void => undefined));
  }

  /**
   * Passe une vente assurance en vente carnet, client et lignes gardés ; renvoie la vente recalculée.
   * Refusé (client sans compte carnet, plafond) : la vente reste inchangée.
   */
  passerAssuranceEnCarnet(saleId: SaleId): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/assurance/${saleId.id}/${saleId.saleDate}/en-carnet`, null);
  }

  /**
   * Transform a comptant sale to VO (ASSURANCE or CARNET)
   * Returns the SaleId of the transformed sale
   */
  transformSale(natureVente: string, saleId: SaleId): Observable<SaleId> {
    const params = { natureVente, saleId: saleId.id, sale_date: saleId.saleDate };
    return this.http
      .get<SaleId>(this.resourceUrl + '/assurance/transform', {
        params: createRequestOptions(params),
        observe: 'response',
      })
      .pipe(map(res => res.body!));
  }

  /** Retire un tiers payant de la vente ; renvoie la vente recalculée. */
  removeThirdPartyFromSales(id: number, saleId: SaleId): Observable<ISales> {
    return this.http.delete<ISales>(`${this.resourceUrl}/remove-tiers-payant/assurance/${id}/${saleId.id}/${saleId.saleDate}`, {
      params: relireVente(saleId),
    });
  }

  /**
   * Add customer to cash sale (comptant)
   * @param keyValue
   */
  /** Pose le client d'une vente comptant ; renvoie la vente recalculée. */
  addCustommerToCashSale(keyValue: UpdateSaleInfo): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/comptant/add-customer`, keyValue, { params: relireVente(keyValue.id) });
  }

  /**
   * Change customer of an insurance/carnet sale
   * @param keyValue
   */
  /** Retire le client d'une vente comptant ; renvoie la vente recalculée. */
  removeCustomerFromCashSale(saleId: SaleId): Observable<ISales> {
    return this.http.delete<ISales>(`${this.resourceUrl}/comptant/remove-customer/${saleId.id}/${saleId.saleDate}`, {
      params: relireVente(saleId),
    });
  }

  /** Change l'assuré d'une vente assurance ou carnet ; renvoie la vente recalculée. */
  changeAssuranceCustomer(keyValue: UpdateSaleInfo): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/assurance/change/customer`, keyValue, { params: relireVente(keyValue.id) });
  }

  /** Change l'ayant droit de la vente ; renvoie la vente recalculée. */
  changeAyantDroit(updateSaleInfo: UpdateSaleInfo): Observable<ISales> {
    return this.http.put<ISales>(`${this.resourceUrl}/assurance/ayant-droit`, updateSaleInfo, { params: relireVente(updateSaleInfo.id) });
  }

  // ============================================
  // MANAGEMENT — Journal, préventes, devis
  // ============================================

  /**
   * Re-print receipt for a comptant sale (VNO)
   */
  reprintReceiptComptant(id: SaleId): Observable<HttpResponse<void>> {
    return this.http.get<void>(`${this.resourceUrl}/re-print/receipt/${id.id}/${id.saleDate}`, { observe: 'response' });
  }

  /**
   * Re-print receipt for an assurance/carnet sale (VO)
   */
  reprintReceiptAssurance(id: SaleId): Observable<HttpResponse<void>> {
    return this.http.get<void>(`${this.resourceUrl}/assurance/re-print/receipt/${id.id}/${id.saleDate}`, { observe: 'response' });
  }

  /**
   * Copy a closed sale to a new editable sale
   */
  copyToEdit(id: SaleId): Observable<HttpResponse<SaleId>> {
    return this.http.put<SaleId>(`${this.resourceUrl}/assurance/copier`, id, { observe: 'response' });
  }

  /**
   * Query sales for management views (préventes, ventes en cours)
   * Filters by statut array (PROCESSING, PENDING, ACTIVE…)
   */
  queryManagement(req?: any): Observable<HttpResponse<ISales[]>> {
    const options = createRequestOptions(req);
    return this.http.get<ISales[]>(`${this.resourceUrl}/prevente`, { params: options, observe: 'response' });
  }

  /**
   * Query devis/proformas
   */
  queryDevis(req?: any): Observable<HttpResponse<ISales[]>> {
    const options = createRequestOptions(req);
    return this.http.get<ISales[]>(`${this.resourceUrl}/devis`, { params: options, observe: 'response' });
  }

  /**
   * Delete a prévente (same endpoint regardless of type VNO/VO)
   */
  deletePreventeById(id: SaleId): Observable<void> {
    return this.http
      .delete<void>(`${this.resourceUrl}/prevente/${id.id}/${id.saleDate}`, { observe: 'response' })
      .pipe(map((): void => undefined));
  }

  /**
   * Transform a prévente to a finalized comptant sale
   */
  transformPreventeToSaleComptant(id: SaleId, version?: number | null): Observable<HttpResponse<SaleId>> {
    return this.http.put<SaleId>(`${this.resourceUrl}/comptant/transform`, id, { params: versionParam(version), observe: 'response' });
  }

  /**
   * Transform a prévente to a finalized assurance/carnet sale
   */
  transformPreventeToSaleAssurance(id: SaleId, version?: number | null): Observable<HttpResponse<SaleId>> {
    return this.http.put<SaleId>(`${this.resourceUrl}/assurance/transform`, id, { params: versionParam(version), observe: 'response' });
  }

  /**
   * Clone a comptant devis
   */
  cloneDevisComptant(id: SaleId): Observable<HttpResponse<void>> {
    return this.http.put<void>(`${this.resourceUrl}/comptant/clone-devis`, id, { observe: 'response' });
  }

  /**
   * Clone an assurance/carnet devis
   */
  cloneDevisAssurance(id: SaleId): Observable<HttpResponse<void>> {
    return this.http.put<void>(`${this.resourceUrl}/assurance/clone-devis`, id, { observe: 'response' });
  }

  // ============================================
  // SCAN / DATAMATRIX
  // ============================================

  /**
   * Envoie le code brut scanné au backend (DataMatrixParserService) et retourne
   * les informations parsées : CIP/EAN, numéro de lot, date d'expiration, n° de série FMD…
   *
   * Retourne `null` si le code est invalide (HTTP 204) ou si le serveur est injoignable.
   */
  parseScan(rawScan: string): Observable<IDataMatrixInfo | null> {
    return this.http
      .post<IDataMatrixInfo>(`${this.resourceUrl}/parse-scan`, rawScan, {
        headers: new HttpHeaders({ 'Content-Type': 'text/plain' }),
        observe: 'response',
      })
      .pipe(
        map(res => (res.status === 204 ? null : res.body)),
        catchError(() => of(null)),
      );
  }
}

/** Version lue par le client, pour le contrôle de verrou optimiste ; absente = pas de contrôle. */
function versionParam(version?: number | null): Record<string, number> {
  return version != null ? { version } : {};
}

/**
 * Paramètres qui demandent au serveur de répondre par la vente recalculée au lieu de la ligne ou
 * d'une réponse vide (lot 5 du plan d'amélioration du module des ventes). Partagé avec la vente dépôt.
 */
export function relireVente(vente: SaleId): HttpParams {
  return new HttpParams().set('venteId', vente.id).set('venteDate', vente.saleDate);
}
