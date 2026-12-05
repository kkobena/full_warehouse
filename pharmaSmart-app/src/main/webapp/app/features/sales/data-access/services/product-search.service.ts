import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { ProduitService } from '../../../../entities/produit/produit.service';
import { ProduitSearch } from '../../../../shared/model';

/**
 * Service de recherche de produits pour les ventes
 * Encapsule la logique de recherche et la gestion d'erreurs
 */
@Injectable({ providedIn: 'root' })
export class ProductSearchService {
  private readonly produitService = inject(ProduitService);

  /**
   * Recherche de produits par terme de recherche
   * @param query Terme de recherche (libellé, code-barres, référence)
   * @param size Nombre maximum de résultats
   * @param searchByStorage Si true, recherche uniquement dans le magasin actuel
   */
  search(query: string, size = 10, searchByStorage = false): Observable<ProduitSearch[]> {
    if (!query || query.trim().length === 0) {
      return of([]);
    }

    return this.produitService.rechercherAuComptoir({ search: query.trim(), size }, searchByStorage).pipe(
      map(response => response.body || []),
      catchError(error => {
        console.error('Error searching products:', error);
        return of([]);
      }),
    );
  }

  /** Un produit déjà connu par son identifiant, avec son prix et son stock du jour ; `null` s'il n'est plus vendable. */
  trouverParIdentifiant(id: number): Observable<ProduitSearch | null> {
    return this.produitService.rechercherParIdentifiants([id]).pipe(
      map(response => response.body?.find(p => p.id === id) ?? null),
      catchError(error => {
        console.error('Error loading product:', error);
        return of(null);
      }),
    );
  }
}
