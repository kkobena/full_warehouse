import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { SERVER_API_URL } from 'app/app.constants';
import { MetriquesInstant, ReleveHistorique } from './metriques.model';

@Injectable({ providedIn: 'root' })
export class MetriquesApiService {
  private readonly http = inject(HttpClient);
  private readonly resourceUrl = SERVER_API_URL + 'api/metriques';

  lireInstant(): Observable<MetriquesInstant> {
    return this.http.get<MetriquesInstant>(this.resourceUrl);
  }

  lireHistorique(jours: number): Observable<ReleveHistorique[]> {
    return this.http.get<ReleveHistorique[]>(`${this.resourceUrl}/historique`, { params: { jours } });
  }
}
