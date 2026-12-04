import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { VenteDepotFacade } from './vente-depot.facade';
import { VenteDepotStore } from '../store/vente-depot.store';
import { MagasinService } from 'app/features/magasin/data-access/services/magasin.service';
import { ConfigurationService } from '../../../../shared/configuration.service';
import { TauriPrinterService } from '../../../../shared/services/tauri-printer.service';
import { ISales, SaleId } from '../../../../shared/model/sales.model';
import { IRemise, ISalesLine } from '../../../../shared/model';
import { SaleLineId } from '../../../../shared/model/sales-line.model';
import { provideVenteDepotState } from '../sales-providers';

/**
 * Vente dépôt : chaque opération sur une ligne ou la remise reçoit la vente recalculée dans la
 * réponse (`venteId` / `venteDate`), sans second appel `findSale` (lot 5).
 */
describe('VenteDepotFacade', () => {
  let facade: VenteDepotFacade;
  let store: InstanceType<typeof VenteDepotStore>;
  let httpMock: HttpTestingController;

  const saleId = Object.assign(new SaleId(), { id: 7, saleDate: '2026-12-03' });
  const ligne = { id: 1, produitId: 100, quantityRequested: 1, quantitySold: 1, regularUnitPrice: 500 } as ISalesLine;
  const venteAffichee = { id: 7, saleId, salesLines: [ligne] } as ISales;
  const venteRecue = { ...venteAffichee, salesLines: [ligne, { ...ligne, id: 2, produitId: 200 }] } as ISales;

  const attendre = (methode: string, fin: string): TestRequest => {
    const req = httpMock.expectOne(r => r.method === methode && r.url.endsWith(fin));
    expect(req.request.params.get('venteId')).toBe('7');
    expect(req.request.params.get('venteDate')).toBe('2026-12-03');
    return req;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ...provideVenteDepotState(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: MagasinService, useValue: {} },
        { provide: ConfigurationService, useValue: {} },
        { provide: TauriPrinterService, useValue: {} },
      ],
    });
    facade = TestBed.inject(VenteDepotFacade);
    store = TestBed.inject(VenteDepotStore);
    httpMock = TestBed.inject(HttpTestingController);
    store.reset();
    store.setCurrentSale({ ...venteAffichee });
  });

  afterEach(() => httpMock.verify());

  it('ajoute un produit et pose la vente reçue', () => {
    facade.addItemToSale({ produitId: 200, quantityRequested: 1 } as ISalesLine);

    const req = attendre('POST', 'api/vente-depot/add-item');
    expect(req.request.body.saleCompositeId).toEqual(saleId);
    req.flush(venteRecue);

    expect(store.currentSale()).toEqual(venteRecue);
    expect(store.lastEvent()?.payload).toEqual({ success: true });
    expect(store.loading()).toBe(false);
  });

  it('incrémente la quantité d’un produit déjà présent', () => {
    facade.addOrIncrementProduct({ produitId: 100, quantityRequested: 2 } as ISalesLine);

    const req = attendre('PUT', 'api/vente-depot/increment-item/quantity-requested');
    expect(req.request.body).toEqual(expect.objectContaining({ id: 1, quantityRequested: 2 }));
    req.flush(venteRecue);
    expect(store.currentSale()).toEqual(venteRecue);
  });

  it('modifie la quantité demandée depuis le tableau et annonce LINE_UPDATED', () => {
    facade.updateLineQuantityRequested(1, 4);

    attendre('PUT', 'api/vente-depot/set-item/quantity-requested').flush(venteRecue);

    expect(store.currentSale()).toEqual(venteRecue);
    expect(store.lastEvent()?.type).toBe('LINE_UPDATED');
  });

  it('modifie la quantité servie et le prix', () => {
    facade.updateLineQuantitySold(1, 0);
    attendre('PUT', 'api/vente-depot/update-item/quantity-sold').flush(venteRecue);

    store.setCurrentSale({ ...venteAffichee });
    facade.updateLinePrice(1, 750);
    attendre('PUT', 'api/vente-depot/update-item/price').flush(venteRecue);

    expect(store.currentSale()).toEqual(venteRecue);
  });

  it('supprime une ligne', () => {
    facade.removeItemFromSale(Object.assign(new SaleLineId(), { id: 1, saleDate: saleId.saleDate }));

    attendre('DELETE', `api/vente-depot/delete-item/1/2026-12-03`).flush(venteRecue);
    expect(store.currentSale()).toEqual(venteRecue);
  });

  it('pose puis retire la remise', () => {
    facade.updateRemise({ id: 12 } as IRemise);
    attendre('PUT', 'api/vente-depot/add-remise').flush(venteRecue);

    facade.updateRemise();
    attendre('DELETE', 'api/vente-depot/remove-remise/7/2026-12-03').flush(venteAffichee);

    expect(store.currentSale()).toEqual(venteAffichee);
  });

  it('garde la vente affichée et note la ligne refusée sur une erreur de stock', () => {
    const tentee = { produitId: 200, quantityRequested: 50 } as ISalesLine;

    facade.addItemToSale(tentee);
    attendre('POST', 'api/vente-depot/add-item').flush({ errorKey: 'stock' }, { status: 400, statusText: 'Erreur' });

    expect(store.currentSale()).toEqual(venteAffichee);
    expect(store.errorDetails()).toEqual(expect.objectContaining({ errorKey: 'stock', attemptedLine: tentee }));
    expect(store.lastEvent()?.payload).toEqual(expect.objectContaining({ success: false }));
  });
});
