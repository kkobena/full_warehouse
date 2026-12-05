import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { SaleProductFacade } from './sale-product.facade';
import { SalesStore } from '../store/sales.store';
import { NotificationService } from '../../../../shared/services/notification.service';
import { ISales, SaleId } from '../../../../shared/model/sales.model';
import { IRemise, ISalesLine, ProduitSearch } from '../../../../shared/model';
import { provideSalesState } from '../sales-providers';

/**
 * Lignes de vente : chaque modification part au serveur avec `venteId` / `venteDate`, et la réponse
 * est la vente recalculée, qui remplace celle de l'écran — sans second appel (lot 5 du plan
 * d'amélioration). `httpMock.verify()` garantit qu'aucune relecture ne part en plus. Seuls le stock
 * insuffisant et le plafond atteint relisent encore la vente (`GET api/sales/{id}/{date}`).
 */
describe('SaleProductFacade', () => {
  let facade: SaleProductFacade;
  let store: InstanceType<typeof SalesStore>;
  let httpMock: HttpTestingController;
  const notification = { error: jest.fn(), warning: jest.fn(), success: jest.fn() };

  const saleId = Object.assign(new SaleId(), { id: 7, saleDate: '2026-12-03' });
  const ligne = (id: number, produitId: number, quantityRequested = 1): ISalesLine =>
    ({ id, produitId, quantityRequested, quantitySold: quantityRequested, regularUnitPrice: 500 }) as ISalesLine;
  const venteAffichee: ISales = { id: 7, saleId, salesLines: [ligne(1, 100)], salesAmount: 500 } as ISales;
  const venteRelue: ISales = { ...venteAffichee, salesLines: [ligne(1, 100), ligne(2, 200)], salesAmount: 1500 } as ISales;
  const produit = Object.assign(new ProduitSearch(), { id: 200, libelle: 'DOLIPRANE 500MG', regularUnitPrice: 1000, itemQty: 1 });

  const urlVente = `api/sales/${saleId.id}/${saleId.saleDate}`;
  const attendre = (methode: string, fin: string): TestRequest => httpMock.expectOne(r => r.method === methode && r.url.endsWith(fin));
  const relire = (vente: ISales = venteRelue): void => attendre('GET', urlVente).flush(vente);
  const erreur = (corps: object, status = 400): [object, { status: number; statusText: string }] => [
    corps,
    { status, statusText: 'Erreur' },
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        ...provideSalesState(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: notification },
      ],
    });
    facade = TestBed.inject(SaleProductFacade);
    store = TestBed.inject(SalesStore);
    httpMock = TestBed.inject(HttpTestingController);
    store.reset();
    store.setSaleType('COMPTANT');
    store.setCurrentSale({ ...venteAffichee });
  });

  afterEach(() => {
    httpMock.verify();
    jest.restoreAllMocks();
  });

  describe('ajout de produit', () => {
    it('ajoute au comptant, pose la vente reçue et annonce PRODUCT_ADDED', () => {
      facade.addProductToSale(produit, 2);

      const req = attendre('POST', 'api/sales/add-item/comptant');
      expect(req.request.body).toEqual(expect.objectContaining({ produitId: 200, quantityRequested: 2, saleCompositeId: saleId }));
      expect(store.loading()).toBe(true);
      req.flush(venteRelue);

      expect(store.currentSale()).toEqual(venteRelue);
      expect(store.lastEvent()?.type).toBe('PRODUCT_ADDED');
      expect(store.loading()).toBe(false);
    });

    it('demande la vente recalculée dans la réponse, sans la relire ensuite', () => {
      facade.addProductToSale(produit, 1);

      const req = attendre('POST', 'api/sales/add-item/comptant');
      expect(req.request.params.get('venteId')).toBe('7');
      expect(req.request.params.get('venteDate')).toBe('2026-12-03');
      req.flush(venteRelue);

      httpMock.expectNone(r => r.method === 'GET');
    });

    it("n'appelle rien sans vente créée", () => {
      store.setCurrentSale(null);

      facade.addProductToSale(produit, 1);
      facade.onAddProduit(ligne(0, 200));

      httpMock.expectNone(() => true);
    });

    it('passe par le point d’entrée assurance pour le carnet', () => {
      facade.onAddProduitCarnet(ligne(0, 200));

      attendre('POST', 'api/sales/add-item/assurance').flush(venteRelue);

      expect(store.lastEvent()?.type).toBe('PRODUCT_ADDED');
    });

    it('note la ligne refusée et prévient le caissier sur une erreur ordinaire', () => {
      const tentee = ligne(0, 200, 3);
      facade.onAddProduit(tentee);

      attendre('POST', 'api/sales/add-item/comptant').flush(...erreur({ message: 'Produit bloqué' }));

      expect(notification.error).toHaveBeenCalledWith('Produit bloqué');
      expect(store.error()).toBe('Produit bloqué');
      expect(store.errorDetails()).toEqual(expect.objectContaining({ attemptedLine: tentee, isFromTableCellEdit: false }));
      expect(store.currentSale()).toEqual(venteAffichee);
      expect(store.loading()).toBe(false);
    });

    it('relit la vente sur un stock insuffisant et prépare le forçage sur la ligne existante, sans notification', () => {
      facade.onAddProduit(ligne(0, 200, 3));

      attendre('POST', 'api/sales/add-item/comptant').flush(
        ...erreur({ errorKey: 'stock', message: 'Stock insuffisant', payload: { rayonStock: 1 } }),
      );
      relire();

      expect(notification.error).not.toHaveBeenCalled();
      expect(store.currentSale()).toEqual(venteRelue);
      expect(store.errorDetails()).toEqual(
        expect.objectContaining({
          errorKey: 'stock',
          attemptedLine: expect.objectContaining({ id: 2, produitId: 200, quantityRequested: 3, saleCompositeId: saleId }),
          reserveInfo: { rayonStock: 1 },
        }),
      );
      expect(store.lastEvent()?.type).not.toBe('PRODUCT_ADDED');
      expect(store.loading()).toBe(false);
    });

    it('ne notifie pas un déconditionnement nécessaire : la fenêtre dédiée prend le relais', () => {
      facade.onAddProduit(ligne(0, 200));

      attendre('POST', 'api/sales/add-item/comptant').flush(...erreur({ errorKey: 'stockChInsufisant' }));

      expect(notification.error).not.toHaveBeenCalled();
      expect(store.errorDetails()?.errorKey).toBe('stockChInsufisant');
    });

    it("avertit une seule fois du plafond atteint et garde l'ajout", () => {
      for (let i = 0; i < 2; i++) {
        facade.onAddProduitCarnet(ligne(0, 200));
        attendre('POST', 'api/sales/add-item/assurance').flush(
          ...erreur({ errorKey: 'customerInsuranceCreditLimit', message: 'Plafond atteint' }),
        );
        relire();
      }

      expect(notification.warning).toHaveBeenCalledTimes(1);
      expect(store.plafondIsReached()).toBe(true);
      expect(store.plafondMessage()).toBe('Plafond atteint');
      expect(store.currentSale()).toEqual(venteRelue);
      expect(store.lastEvent()?.type).toBe('PRODUCT_ADDED');
    });
  });

  describe('quantités', () => {
    it('incrémente au comptant et annonce un ajout', () => {
      facade.updateItemQtyRequested(ligne(1, 100, 1));

      attendre('PUT', 'api/sales/increment-item/quantity-requested').flush(venteRelue);

      expect(store.lastEvent()?.type).toBe('PRODUCT_ADDED');
    });

    it('remplace la quantité en assurance et annonce une mise à jour', () => {
      store.setSaleType('ASSURANCE');

      facade.updateItemQtyRequestedWithSet(ligne(1, 100, 4));

      attendre('PUT', 'api/sales/set-item/quantity-requested/assurance').flush(venteRelue);

      expect(store.lastEvent()?.type).toBe('LINE_UPDATED');
    });

    it('modifie la quantité demandée depuis le tableau', () => {
      facade.updateLineQuantityRequested(1, 5);

      const req = attendre('PUT', 'api/sales/set-item/quantity-requested');
      expect(req.request.body).toEqual(expect.objectContaining({ id: 1, quantityRequested: 5, saleCompositeId: saleId }));
      req.flush(venteRelue);

      expect(store.lastEvent()?.type).toBe('LINE_UPDATED');
      expect(store.error()).toBeNull();
    });

    it('prépare le forçage depuis le tableau sur un stock insuffisant, sans notification', () => {
      facade.updateLineQuantityRequested(1, 50);

      attendre('PUT', 'api/sales/set-item/quantity-requested').flush(...erreur({ errorKey: 'stock', message: 'Stock insuffisant' }));

      expect(notification.error).not.toHaveBeenCalled();
      expect(store.errorDetails()).toEqual(
        expect.objectContaining({
          errorKey: 'stock',
          isFromTableCellEdit: true,
          attemptedLine: expect.objectContaining({ quantityRequested: 50 }),
        }),
      );
    });

    it('signale la ligne en cours jusqu’à la réponse, succès comme échec (plan 3.5)', () => {
      facade.updateLineQuantityRequested(1, 5);
      expect(store.lignesEnCours()).toEqual([1]);
      attendre('PUT', 'api/sales/set-item/quantity-requested').flush(venteRelue);
      expect(store.lignesEnCours()).toEqual([]);

      facade.updateLineQuantitySold(1, 1);
      expect(store.lignesEnCours()).toEqual([1]);
      attendre('PUT', 'api/sales/update-item/quantity-sold').flush(...erreur({ message: 'refus' }));
      expect(store.lignesEnCours()).toEqual([]);
    });

    it('signale par son id la ligne supprimée, désignée par son identifiant composite', () => {
      facade.removeLine({ id: 1, saleDate: saleId.saleDate });
      expect(store.lignesEnCours()).toEqual([1]);
      httpMock.expectOne(r => r.method === 'DELETE').flush(venteAffichee);
      expect(store.lignesEnCours()).toEqual([]);
    });

    it("n'appelle rien pour une ligne inconnue", () => {
      facade.updateLineQuantityRequested(99, 5);
      facade.updateLineQuantitySold(99, 5);
      facade.updateLinePrice(99, 5);
      facade.updateLineNonRembourse(99, true);

      httpMock.expectNone(() => true);
    });

    it('modifie la quantité servie', () => {
      facade.updateLineQuantitySold(1, 0);

      const req = attendre('PUT', 'api/sales/update-item/quantity-sold');
      expect(req.request.body.quantitySold).toBe(0);
      req.flush(venteRelue);

      expect(store.lastEvent()?.type).toBe('LINE_UPDATED');
    });
  });

  describe('prix, remboursement, suppression', () => {
    it('modifie le prix sans annoncer d’événement', () => {
      store.emitEvent('PRODUCT_ADDED');
      const avant = store.lastEvent();

      facade.updateLinePrice(1, 750);

      const req = attendre('PUT', 'api/sales/update-item/price');
      expect(req.request.body.regularUnitPrice).toBe(750);
      req.flush(venteRelue);

      expect(store.currentSale()).toEqual(venteRelue);
      expect(store.lastEvent()).toBe(avant);
    });

    it('pose la vente reçue après le marquage « non remboursé »', () => {
      facade.updateLineNonRembourse(1, true);

      const req = attendre('PUT', 'api/sales/update-item/non-rembourse/assurance');
      expect(req.request.body.nonRembourse).toBe(true);
      req.flush(venteRelue);

      expect(store.currentSale()).toEqual(venteRelue);
    });

    it('supprime une ligne au comptant et une ligne assurance par leurs points d’entrée', () => {
      facade.removeLine({ id: 1, saleDate: saleId.saleDate });
      attendre('DELETE', `api/sales/delete-item/1/${saleId.saleDate}`).flush(venteRelue);
      expect(store.lastEvent()?.type).toBe('LINE_REMOVED');

      store.setSaleType('CARNET');
      facade.removeLine({ id: 2, saleDate: saleId.saleDate });
      attendre('DELETE', `api/sales/delete-item/assurance/2/${saleId.saleDate}`).flush(venteRelue);
    });

    it('garde la vente affichée et prévient en cas d’échec', () => {
      facade.removeLine({ id: 1, saleDate: saleId.saleDate });

      attendre('DELETE', `api/sales/delete-item/1/${saleId.saleDate}`).flush(...erreur({}, 500));

      expect(notification.error).toHaveBeenCalledWith('Erreur lors de la suppression de la ligne');
      expect(store.currentSale()).toEqual(venteAffichee);
      expect(store.loading()).toBe(false);
    });
  });

  describe('remise', () => {
    const remise = { id: 12 } as IRemise;

    it('pose une remise au comptant', () => {
      facade.updateRemise(remise);

      const req = attendre('PUT', 'api/sales/comptant/add-remise');
      expect(req.request.body).toEqual({ id: saleId, value: 12 });
      req.flush(venteRelue);

      expect(store.lastEvent()?.type).toBe('REMISE_UPDATED');
    });

    it('retire la remise d’une vente assurance et annonce REMISE_UPDATED', () => {
      store.setSaleType('ASSURANCE');

      facade.updateRemise();

      attendre('DELETE', `api/sales/assurance/remove-remise/${saleId.id}/${saleId.saleDate}`).flush(venteRelue);
      expect(store.lastEvent()?.type).toBe('REMISE_UPDATED');
    });

    it('refuse sans vente en cours', () => {
      store.setCurrentSale(null);

      facade.updateRemise(remise);

      expect(notification.error).toHaveBeenCalledWith('Aucune vente en cours');
      httpMock.expectNone(() => true);
    });
  });
});
