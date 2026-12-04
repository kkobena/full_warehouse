import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NgbModal } from '@ng-bootstrap/ng-bootstrap';
import { SalePaymentFacade } from './sale-payment.facade';
import { SalesStore } from '../store/sales.store';
import { NotificationService } from '../../../../shared/services/notification.service';
import { PrintService } from '../services/print.service';
import { ISales, SaleId } from '../../../../shared/model/sales.model';
import { ISalesLine } from '../../../../shared/model';
import { provideSalesState } from '../sales-providers';

/**
 * Mise en attente (lot 7) : quitter une vente assurance ou carnet pour un autre type la met en
 * attente ; l'écran ne change d'onglet que si elle l'a bien été.
 */
describe('SalePaymentFacade — mise en attente', () => {
  let facade: SalePaymentFacade;
  let store: InstanceType<typeof SalesStore>;
  let httpMock: HttpTestingController;
  const notification = { error: jest.fn(), warning: jest.fn(), success: jest.fn() };

  const saleId = Object.assign(new SaleId(), { id: 7, saleDate: '2026-12-03' });
  const vente = { id: 7, saleId, salesLines: [{ id: 1 } as ISalesLine], natureVente: 'ASSURANCE' } as ISales;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [
        ...provideSalesState(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: NotificationService, useValue: notification },
        { provide: PrintService, useValue: {} },
        { provide: NgbModal, useValue: { open: jest.fn() } },
      ],
    });
    facade = TestBed.inject(SalePaymentFacade);
    store = TestBed.inject(SalesStore);
    httpMock = TestBed.inject(HttpTestingController);
    store.reset();
  });

  afterEach(() => {
    httpMock.verify();
    jest.restoreAllMocks();
  });

  it('met une vente assurance en attente, vide le comptoir et émet true', () => {
    store.setSaleType('ASSURANCE');
    store.setCurrentSale(vente);
    const types: string[] = [];
    const abonnement = store.events$.subscribe(e => types.push(e.type));
    const resultats: boolean[] = [];

    facade.mettreEnAttente().subscribe(r => resultats.push(r));
    httpMock.expectOne(r => r.method === 'PUT' && r.url.endsWith('api/sales/assurance/put-on-hold')).flush({ success: true });

    expect(resultats).toEqual([true]);
    expect(store.currentSale()).toBeNull();
    expect(types).toEqual(['STANDBY_SUCCESS']);
    expect(store.isSaving()).toBe(false);
    abonnement.unsubscribe();
  });

  it('en cas d’échec : message, vente gardée, émet false', () => {
    store.setSaleType('CARNET');
    store.setCurrentSale(vente);
    const resultats: boolean[] = [];

    facade.mettreEnAttente().subscribe(r => resultats.push(r));
    httpMock
      .expectOne(r => r.url.endsWith('api/sales/assurance/put-on-hold'))
      .flush({ message: 'Refusé' }, { status: 400, statusText: 'Erreur' });

    expect(resultats).toEqual([false]);
    expect(notification.error).toHaveBeenCalledWith('Refusé');
    expect(store.currentSale()).toBe(vente);
  });

  it('putOnStandby (F10) garde son comportement : la mise en attente part sans abonné', () => {
    store.setSaleType('COMPTANT');
    store.setCurrentSale({ ...vente, natureVente: 'COMPTANT' } as ISales);

    facade.putOnStandby();
    httpMock.expectOne(r => r.url.endsWith('api/sales/comptant/put-on-hold')).flush({ success: true });

    expect(store.currentSale()).toBeNull();
  });
});
