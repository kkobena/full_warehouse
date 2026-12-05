import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ProductSearchService } from './product-search.service';
import { ProduitSearch } from '../../../../shared/model';

/**
 * La fiche client re-délivre un produit qu'elle connaît par son identifiant : il est relu par cet
 * identifiant, pas retrouvé par son libellé (la recherche texte ne ramenait pas « …, comprimé… »).
 */
describe('ProductSearchService', () => {
  let service: ProductSearchService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ProductSearchService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    jest.restoreAllMocks();
  });

  const produit = (id: number): ProduitSearch => Object.assign(new ProduitSearch(), { id, libelle: `PRODUIT ${id}, comprimé` });

  it('relit le produit par son identifiant', () => {
    let resultat: ProduitSearch | null | undefined;
    service.trouverParIdentifiant(281).subscribe(p => (resultat = p));

    const req = httpMock.expectOne(r => r.url.endsWith('/search-by-ids'));
    expect(req.request.params.get('ids')).toBe('281');
    req.flush([produit(281)]);

    expect(resultat?.id).toBe(281);
  });

  it('rend null pour un produit qui n’est plus vendable, ou sur erreur', () => {
    const resultats: (ProduitSearch | null)[] = [];
    service.trouverParIdentifiant(281).subscribe(p => resultats.push(p));
    httpMock.expectOne(r => r.url.endsWith('/search-by-ids')).flush([]);

    service.trouverParIdentifiant(282).subscribe(p => resultats.push(p));
    httpMock.expectOne(r => r.url.endsWith('/search-by-ids')).flush('boom', { status: 500, statusText: 'Erreur' });

    expect(resultats).toEqual([null, null]);
  });
});
