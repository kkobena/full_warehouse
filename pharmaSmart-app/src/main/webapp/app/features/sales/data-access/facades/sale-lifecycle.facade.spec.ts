import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { SaleLifecycleFacade } from './sale-lifecycle.facade';
import { SalesStore } from '../store/sales.store';
import { NotificationService } from '../../../../shared/services/notification.service';
import { ISales, SaleId } from '../../../../shared/model/sales.model';
import { ICustomer, ISalesLine, SalesStatut } from '../../../../shared/model';
import { provideSalesState } from '../sales-providers';

/** Cycle de vie d'une vente : création sur la première ligne, rechargement, reprise, annulation, transformation. */
describe('SaleLifecycleFacade', () => {
  let facade: SaleLifecycleFacade;
  let store: InstanceType<typeof SalesStore>;
  let httpMock: HttpTestingController;
  const notification = { error: jest.fn(), warning: jest.fn(), success: jest.fn() };

  const idVente = (id: number, saleDate = '2026-12-03'): SaleId => Object.assign(new SaleId(), { id, saleDate });
  const saleId = idVente(7);
  const premiereLigne = { produitId: 200, quantityRequested: 1 } as ISalesLine;
  const venteCreee = { id: 7, saleId, salesLines: [premiereLigne], natureVente: 'COMPTANT' } as ISales;
  const client = (id: number): ICustomer => ({ id }) as ICustomer;

  const attendre = (methode: string, fin: string): TestRequest => httpMock.expectOne(r => r.method === methode && r.url.endsWith(fin));
  const relire = (vente: ISales, id = saleId): void => attendre('GET', `api/sales/${id.id}/${id.saleDate}`).flush(vente);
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
    facade = TestBed.inject(SaleLifecycleFacade);
    store = TestBed.inject(SalesStore);
    httpMock = TestBed.inject(HttpTestingController);
    store.reset();
    store.setCashier({ id: 4 } as never);
    store.setSeller({ id: 3 } as never);
  });

  afterEach(() => {
    httpMock.verify();
    jest.restoreAllMocks();
  });

  describe('création', () => {
    it('crée une vente comptant active avec la première ligne, le caissier et le vendeur', () => {
      facade.initializeComptantSale(premiereLigne);

      const req = attendre('POST', 'api/sales/comptant');
      expect(req.request.body).toEqual(
        expect.objectContaining({
          statut: SalesStatut.ACTIVE,
          salesLines: [premiereLigne],
          natureVente: 'COMPTANT',
          cassierId: 4,
          sellerId: 3,
          type: 'VNO',
        }),
      );
      req.flush(venteCreee);

      expect(store.currentSale()).toEqual(venteCreee);
      expect(store.saleType()).toBe('COMPTANT');
      expect(store.lastEvent()?.type).toBe('PRODUCT_ADDED');
      expect(store.loading()).toBe(false);
    });

    it('crée en statut PROCESSING en prévente', () => {
      store.setIsPresale(true);

      facade.createComptantSale(premiereLigne);

      const req = attendre('POST', 'api/sales/comptant');
      expect(req.request.body.statut).toBe(SalesStatut.PROCESSING);
      req.flush(venteCreee);
    });

    it('crée un devis en statut DEVIS', () => {
      facade.createDevisSale(premiereLigne);

      const req = attendre('POST', 'api/sales/comptant');
      expect(req.request.body.statut).toBe(SalesStatut.DEVIS);
      req.flush(venteCreee);
    });

    it("crée une vente assurance avec l'assuré, l'ayant droit et les tiers payants en attente", () => {
      store.setSelectedCustomer(client(1));
      store.setSelectedAyantDroit(client(10));
      store.setPendingTiersPayants([{ id: 5 } as never]);
      store.setTypePrescription('DEPOT');

      facade.createAssuranceSale(premiereLigne);

      const req = attendre('POST', 'api/sales/assurance');
      expect(req.request.body).toEqual(
        expect.objectContaining({
          natureVente: 'ASSURANCE',
          customerId: 1,
          ayantDroitId: 10,
          tiersPayants: [{ id: 5 }],
          typePrescription: 'DEPOT',
          type: 'VO',
        }),
      );
      req.flush({ ...venteCreee, natureVente: 'ASSURANCE' });
      expect(store.saleType()).toBe('ASSURANCE');
    });

    it("n'envoie pas d'ayant droit pour un carnet", () => {
      store.setSelectedCustomer(client(1));
      store.setSelectedAyantDroit(client(10));

      facade.createCarnetSale(premiereLigne);

      const req = attendre('POST', 'api/sales/assurance');
      expect(req.request.body.ayantDroitId).toBeUndefined();
      expect(req.request.body.natureVente).toBe('CARNET');
      req.flush(venteCreee);
    });

    it.each(['stock', 'stockChInsufisant', 'stock.reserve.available'])(
      'prépare le forçage sur %s dès la première ligne, sans notification',
      errorKey => {
        facade.createComptantSale(premiereLigne);

        attendre('POST', 'api/sales/comptant').flush(...erreur({ errorKey, payload: { rayonStock: 0, reserveStock: 4 } }));

        expect(notification.error).not.toHaveBeenCalled();
        expect(store.currentSale()).toBeNull();
        expect(store.errorDetails()).toEqual(expect.objectContaining({ errorKey, attemptedLine: premiereLigne }));
        expect(store.loading()).toBe(false);
      },
    );

    it('relit la vente créée malgré le plafond atteint, et avertit', () => {
      facade.createAssuranceSale(premiereLigne);

      attendre('POST', 'api/sales/assurance').flush(
        ...erreur({ errorKey: 'customerInsuranceCreditLimit', message: 'Plafond atteint', payload: { saleId } }),
      );
      relire(venteCreee);

      expect(notification.warning).toHaveBeenCalledWith('Plafond atteint');
      expect(store.currentSale()).toEqual(venteCreee);
      expect(store.lastEvent()?.type).toBe('PRODUCT_ADDED');
    });

    it('prévient sur une autre erreur et reste utilisable pour la tentative suivante', () => {
      facade.createComptantSale(premiereLigne);
      attendre('POST', 'api/sales/comptant').flush(...erreur({ message: 'Caisse fermée' }));

      expect(notification.error).toHaveBeenCalledWith('Caisse fermée');
      expect(store.error()).toBe('Caisse fermée');

      facade.createComptantSale(premiereLigne);
      attendre('POST', 'api/sales/comptant').flush(venteCreee);
      expect(store.currentSale()).toEqual(venteCreee);
    });
  });

  describe('chargement et reprise', () => {
    const venteAssurance = {
      ...venteCreee,
      natureVente: 'ASSURANCE',
      statut: SalesStatut.ACTIVE,
      customer: client(1),
      cassier: { id: 40 },
      seller: { id: 30 },
    } as ISales;

    it('hydrate le store depuis la vente rechargée pour édition', () => {
      facade.loadSale(saleId);
      relire(venteAssurance);

      expect(store.currentSale()).toEqual(venteAssurance);
      expect(store.saleType()).toBe('ASSURANCE');
      expect(store.selectedCustomer()?.id).toBe(1);
      expect(store.cashier()?.id).toBe(40);
      expect(store.seller()?.id).toBe(30);
      expect(store.lastEvent()?.type).toBe('SALE_RELOADED_TO_EDIT');
      expect(store.loading()).toBe(false);
    });

    it('annonce SALE_RELOADED après un rechargement simple', () => {
      facade.loadSaleForEdit(saleId);
      relire({ ...venteCreee, natureVente: 'CARNET' } as ISales);

      expect(store.saleType()).toBe('CARNET');
      expect(store.lastEvent()?.type).toBe('SALE_RELOADED');
    });

    it('note l’erreur de chargement et reste utilisable', () => {
      facade.loadSale(saleId);
      attendre('GET', `api/sales/${saleId.id}/${saleId.saleDate}`).flush(...erreur({}, 404));

      expect(store.error()).toBe('Erreur lors du chargement de la vente');
      expect(store.loading()).toBe(false);

      facade.loadSale(saleId);
      relire(venteCreee);
      expect(store.currentSale()).toEqual(venteCreee);
    });

    it('reprend une vente en attente et la retire de la liste', () => {
      store.setPendingSales([venteAssurance]);

      facade.resumePendingSale(saleId);
      relire(venteAssurance);

      expect(store.currentSale()).toEqual(venteAssurance);
      expect(store.lastEvent()?.type).toBe('RESUME_PENDING_SALE');
      expect(store.pendingSales()).toEqual([]);
    });

    it('ne reprend pas une vente déjà clôturée entre-temps', () => {
      store.setCurrentSale(venteCreee);
      store.setPendingSales([venteAssurance]);

      facade.resumePendingSale(saleId);
      relire({ ...venteAssurance, statut: SalesStatut.CLOSED });

      expect(store.currentSale()).toBeNull();
      expect(store.lastEvent()?.type).not.toBe('RESUME_PENDING_SALE');
      expect(store.pendingSales()).toEqual([]);
    });
  });

  describe('annulation', () => {
    it('supprime la prévente comptant et repart d’une vente vide', () => {
      store.setCurrentSale(venteCreee);

      facade.cancelSale();
      attendre('DELETE', `api/sales/prevente/${saleId.id}/${saleId.saleDate}`).flush(null);

      expect(store.currentSale()).toBeNull();
      expect(store.lastEvent()?.type).toBe('CANCEL_SALE');
    });

    it('passe par le point d’entrée assurance hors comptant', () => {
      store.setCurrentSale(venteCreee);
      store.setSaleType('CARNET');

      facade.cancelSale();
      attendre('DELETE', `api/sales/prevente/assurance/${saleId.id}/${saleId.saleDate}`).flush(null);

      expect(store.currentSale()).toBeNull();
    });

    it("note l'échec et garde la vente affichée", () => {
      store.setCurrentSale(venteCreee);

      facade.cancelSale();
      attendre('DELETE', `api/sales/prevente/${saleId.id}/${saleId.saleDate}`).flush(...erreur({ message: 'Refusé' }));

      expect(store.error()).toBe('Refusé');
      expect(store.currentSale()).toEqual(venteCreee);
      expect(store.loading()).toBe(false);
    });

    /**
     * Le rxMethod est un flux unique pour toute la vie de l'application (façade singleton) : une erreur
     * qui le terminerait rendrait l'annulation inopérante jusqu'au rechargement. C'était le cas quand le
     * `catchError` était posé sur ce flux plutôt que dans le `switchMap`.
     */
    it('reste utilisable après une annulation en échec', () => {
      store.setCurrentSale(venteCreee);
      facade.cancelSale();
      attendre('DELETE', `api/sales/prevente/${saleId.id}/${saleId.saleDate}`).flush(...erreur({ message: 'Refusé' }));

      facade.cancelSale();
      attendre('DELETE', `api/sales/prevente/${saleId.id}/${saleId.saleDate}`).flush(null);

      expect(store.currentSale()).toBeNull();
      expect(store.lastEvent()?.type).toBe('CANCEL_SALE');
    });

    it('refuse sans vente en cours, sans appel, et reste utilisable ensuite', () => {
      facade.cancelSale();

      httpMock.expectNone(() => true);
      expect(store.error()).toBe('Aucune vente en cours');
      expect(store.loading()).toBe(false);

      store.setCurrentSale(venteCreee);
      facade.cancelSale();
      attendre('DELETE', `api/sales/prevente/${saleId.id}/${saleId.saleDate}`).flush(null);

      expect(store.currentSale()).toBeNull();
    });
  });

  describe('transformation comptant → ordonnance', () => {
    const nouvelId = idVente(8);

    it("bascule sur la nouvelle vente, en vide l'ancien client puis reprend celui de la vente relue", () => {
      store.setCurrentSale(venteCreee);
      store.setSelectedCustomer(client(1));

      facade.transformCashSaleToCarnet();

      expect(store.selectedCustomer()).toBeNull();
      const req = attendre('GET', 'api/sales/assurance/transform');
      expect(req.request.params.get('natureVente')).toBe('CARNET');
      expect(req.request.params.get('saleId')).toBe('7');
      req.flush(nouvelId);
      expect(store.currentSale()?.saleId).toEqual(nouvelId);

      relire({ ...venteCreee, saleId: nouvelId, natureVente: 'CARNET', customer: client(2) } as ISales, nouvelId);

      expect(store.saleType()).toBe('CARNET');
      expect(store.voFromCashSale()).toBe(true);
      expect(store.selectedCustomer()?.id).toBe(2);
      expect(store.loading()).toBe(false);
    });

    it('prévient en cas d’échec', () => {
      store.setCurrentSale(venteCreee);

      facade.transformCashSaleToAssurance();
      attendre('GET', 'api/sales/assurance/transform').flush(...erreur({ message: 'Impossible' }));

      expect(notification.error).toHaveBeenCalledWith('Impossible');
      expect(store.loading()).toBe(false);
    });

    it('ne fait rien sans vente', () => {
      facade.transformCashSaleToAssurance();

      httpMock.expectNone(() => true);
    });
  });

  describe('assurance → carnet (lot 7)', () => {
    const venteAssurance = { ...venteCreee, natureVente: 'ASSURANCE', customer: client(9) } as ISales;

    it('passe la vente en carnet en gardant client et produits, puis émet true', () => {
      store.setSaleType('ASSURANCE');
      store.setCurrentSale(venteAssurance);
      const resultats: boolean[] = [];

      facade.passerAssuranceEnCarnet().subscribe(r => resultats.push(r));
      attendre('PUT', 'api/sales/assurance/7/2026-12-03/en-carnet').flush({ ...venteAssurance, natureVente: 'CARNET' });

      expect(resultats).toEqual([true]);
      expect(store.saleType()).toBe('CARNET');
      expect(store.currentSale()?.salesLines).toEqual([premiereLigne]);
      expect(store.selectedCustomer()?.id).toBe(9);
      expect(store.loading()).toBe(false);
      // La vente revient dans la réponse : pas de relecture.
      httpMock.expectNone(r => r.method === 'GET');
    });

    it('refusé (client sans compte carnet) : message, vente assurance intacte, émet false', () => {
      store.setSaleType('ASSURANCE');
      store.setCurrentSale(venteAssurance);
      const resultats: boolean[] = [];

      facade.passerAssuranceEnCarnet().subscribe(r => resultats.push(r));
      attendre('PUT', 'en-carnet').flush(...erreur({ message: "Ce client n'a pas de compte carnet" }));

      expect(resultats).toEqual([false]);
      expect(notification.error).toHaveBeenCalledWith("Ce client n'a pas de compte carnet");
      expect(store.saleType()).toBe('ASSURANCE');
      expect(store.currentSale()).toBe(venteAssurance);
      expect(store.loading()).toBe(false);
    });

    it('sans vente, émet false sans appel', () => {
      const resultats: boolean[] = [];

      facade.passerAssuranceEnCarnet().subscribe(r => resultats.push(r));

      expect(resultats).toEqual([false]);
      httpMock.expectNone(() => true);
    });
  });
});
