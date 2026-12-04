import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';

import { SERVER_API_URL } from 'app/app.constants';
import { UtilisationCleSecurite } from '../../../../entities/action-autorisation/utilisation-cle-securite.model';

/**
 * Autorisation d'une action protégée sur une vente assurance ou carnet (clé de sécurité).
 *
 * Seul reste d'un ancien service de vente assurance : les autres opérations passent par
 * `SalesApiService` et les façades de `features/sales`.
 */
@Injectable({ providedIn: 'root' })
export class VoSalesService {
  public resourceUrl = SERVER_API_URL + 'api/sales';
  protected http = inject(HttpClient);

  authorizeAction(utilisationCleSecurite: UtilisationCleSecurite): Observable<HttpResponse<{}>> {
    return this.http.post(this.resourceUrl + '/assurance/authorize-action', utilisationCleSecurite, { observe: 'response' });
  }
}
