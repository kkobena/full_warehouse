import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { CustomerService } from '../../../../entities/customer/customer.service';
import { ICustomer } from '../../../../shared/model';

/**
 * Service de recherche de clients pour les ventes
 * Encapsule la logique de recherche et la gestion d'erreurs
 */
@Injectable({ providedIn: 'root' })
export class CustomerSearchService {
  private readonly customerService = inject(CustomerService);

  /**
   * Recherche de clients par terme de recherche
   * @param query Terme de recherche (nom, prénom, téléphone, etc.)
   * @param size Nombre maximum de résultats
   */
  search(query: string, size = 10): Observable<ICustomer[]> {
    if (!query || query.trim().length === 0) {
      return of([]);
    }

    return this.customerService.queryUninsuredCustomers({ search: query.trim(), size }).pipe(
      map(response => response.body || []),
      catchError(error => {
        console.error('Error searching customers:', error);
        return of([]);
      }),
    );
  }
}
