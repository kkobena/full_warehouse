import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { SaleCustomerFacade } from './sale-customer.facade';
import { SalesStore } from '../store/sales.store';
import { NotificationService } from '../../../../shared/services/notification.service';
import { ISales, SaleId } from '../../../../shared/model/sales.model';
import { IClientTiersPayant, ICustomer } from '../../../../shared/model';
import { provideSalesState } from '../sales-providers';

/**
 * Client, ayant droit et tiers payants d'une vente enregistrée : le serveur renvoie la vente
 * recalculée (paramètres `venteId` / `venteDate`), posée sans relecture (lot 5). `httpMock.verify()`
 * garantit qu'aucun `GET` ne part en plus.
 */
describe('SaleCustomerFacade', () => {
  let facade: SaleCustomerFacade;
  let store: InstanceType<typeof SalesStore>;
  let httpMock: HttpTestingController;
  const notification = { error: jest.fn(), warning: jest.fn(), success: jest.fn() };

  const saleId = Object.assign(new SaleId(), { id: 7, saleDate: '2026-12-03' });
  const tiersPayant = { id: 3 } as IClientTiersPayant;
  const venteAffichee = { id: 7, saleId, type: 'VO', differe: true, avoir: false, tiersPayants: [tiersPayant] } as ISales;
  const venteRecue = { id: 7, saleId, type: 'VO', customerId: 15, tiersPayants: [] } as unknown as ISales;
  const client = { id: 15 } as ICustomer;

  const attendre = (methode: string, fin: string): TestRequest => {
    const req = httpMock.expectOne(r => r.method === methode && r.url.endsWith(fin));
    expect(req.request.params.get('venteId')).toBe('7');
    expect(req.request.params.get('venteDate')).toBe('2026-12-03');
    return req;
  };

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
    facade = TestBed.inject(SaleCustomerFacade);
    store = TestBed.inject(SalesStore);
    httpMock = TestBed.inject(HttpTestingController);
    store.reset();
    store.setCurrentSale({ ...venteAffichee });
  });

  afterEach(() => {
    httpMock.verify();
    jest.restoreAllMocks();
  });

  it("change l'assuré d'une vente assurance, en gardant différé et avoir de l'écran", () => {
    facade.setCustomer(client);

    attendre('PUT', 'api/sales/assurance/change/customer').flush(venteRecue);

    expect(store.currentSale()).toEqual({ ...venteRecue, differe: true, avoir: false });
    expect(store.lastEvent()?.type).toBe('CUSTOMER_SET');
    expect(store.loading()).toBe(false);
  });

  it("pose le client d'une vente comptant par son point d'entrée", () => {
    store.setCurrentSale({ ...venteAffichee, type: 'VNO' });

    facade.setCustomer(client);

    attendre('PUT', 'api/sales/comptant/add-customer').flush(venteRecue);
    expect(store.lastEvent()?.type).toBe('CUSTOMER_SET');
  });

  it("change l'ayant droit", () => {
    facade.setAyantDroit({ id: 20 } as ICustomer);

    const req = attendre('PUT', 'api/sales/assurance/ayant-droit');
    expect(req.request.body).toEqual({ id: saleId, value: 20 });
    req.flush(venteRecue);

    expect(store.currentSale()).toEqual(venteRecue);
  });

  it('ajoute un tiers payant complémentaire et annonce TIERS_PAYANT_ADDED', () => {
    facade.addTiersPayantToSale(tiersPayant);

    attendre('PUT', `api/sales/add-assurance/assurance/7/2026-12-03`).flush(venteRecue);

    expect(store.currentSale()).toEqual(venteRecue);
    expect(store.lastEvent()).toEqual(expect.objectContaining({ type: 'TIERS_PAYANT_ADDED', payload: tiersPayant }));
  });

  it('retire un tiers payant puis prévient l’appelant', () => {
    const fait = jest.fn();

    facade.removeTiersPayantFromSale(tiersPayant, fait);

    attendre('DELETE', `api/sales/remove-tiers-payant/assurance/3/7/2026-12-03`).flush(venteRecue);
    expect(store.currentSale()).toEqual(venteRecue);
    expect(fait).toHaveBeenCalled();
  });

  it('garde la vente affichée et prévient si le retrait échoue', () => {
    const fait = jest.fn();

    facade.removeTiersPayantFromSale(tiersPayant, fait);

    attendre('DELETE', `api/sales/remove-tiers-payant/assurance/3/7/2026-12-03`).flush({}, { status: 500, statusText: 'Erreur' });
    expect(store.currentSale()).toEqual(venteAffichee);
    expect(notification.error).toHaveBeenCalledWith('Erreur lors de la suppression du tiers payant');
    expect(fait).not.toHaveBeenCalled();
    expect(store.loading()).toBe(false);
  });

  describe('retrait du client', () => {
    it('vente comptant : passe par la route dédiée et pose la vente reçue', () => {
      store.setSaleType('COMPTANT');
      store.setSelectedCustomer(client);

      facade.removeCustomer();

      attendre('DELETE', 'api/sales/comptant/remove-customer/7/2026-12-03').flush(venteRecue);
      httpMock.expectNone(r => r.url.includes('api/sales/assurance'));
      expect(store.selectedCustomer()).toBeNull();
      expect(store.currentSale()).toEqual(venteRecue);
      expect(store.lastEvent()?.type).toBe('CUSTOMER_REMOVED');
      expect(store.loading()).toBe(false);
    });

    it('vente assurance : garde le réenregistrement de la vente, puis la relit', () => {
      store.setSaleType('ASSURANCE');

      facade.removeCustomer();

      const maj = httpMock.expectOne(r => r.method === 'PUT' && r.url.endsWith('api/sales/assurance'));
      expect(maj.request.body.customerId).toBeUndefined();
      maj.flush({});
      httpMock.expectOne(r => r.method === 'GET' && r.url.endsWith('api/sales/7/2026-12-03')).flush(venteRecue);

      expect(store.lastEvent()?.type).toBe('CUSTOMER_REMOVED');
    });
  });

  it("n'appelle rien sur une vente pas encore enregistrée", () => {
    store.setCurrentSale({ id: undefined, tiersPayants: [] } as unknown as ISales);

    facade.addTiersPayantToSale(tiersPayant);
    facade.setAyantDroit({ id: 20 } as ICustomer);

    expect(store.currentSale()?.tiersPayants).toEqual([tiersPayant]);
    httpMock.expectNone(() => true);
  });
});
