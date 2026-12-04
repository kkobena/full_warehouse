import { TestBed } from '@angular/core/testing';
import { ICustomer, ISalesLine } from '../../../../shared/model';
import { ISales, SaleId } from '../../../../shared/model/sales.model';
import { SalesStore } from './sales.store';

/** État central du comptoir : ce que les écrans lisent et ce que le reset doit (ou ne doit pas) effacer. */
describe('SalesStore', () => {
  let store: InstanceType<typeof SalesStore>;

  const ligne = (id: number, quantityRequested: number, quantitySold = quantityRequested): ISalesLine =>
    ({ id, quantityRequested, quantitySold }) as ISalesLine;
  const vente = (salesLines: ISalesLine[] = [], extra: Partial<ISales> = {}): ISales =>
    ({ id: 1, saleId: idVente(1), salesLines, ...extra }) as ISales;
  const client = (id: number): ICustomer => ({ id }) as ICustomer;
  const idVente = (id: number): SaleId => Object.assign(new SaleId(), { id, saleDate: '2026-12-03' });

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SalesStore] });
    store = TestBed.inject(SalesStore);
    store.reset();
  });

  describe('sélecteurs', () => {
    it('totalise les quantités demandées et servies', () => {
      store.setCurrentSale(vente([ligne(1, 2, 2), ligne(2, 3, 1)]));

      expect(store.totalItems()).toBe(5);
      expect(store.totalQuantityRequested()).toBe(5);
      expect(store.totalQuantitySold()).toBe(3);
      expect(store.salesLinesCount()).toBe(2);
      expect(store.isEmpty()).toBe(false);
    });

    it("signale un avoir dès qu'une quantité servie diffère de la demandée", () => {
      store.setCurrentSale(vente([ligne(1, 2, 2)]));
      expect(store.isAvoir()).toBe(false);

      store.setCurrentSale(vente([ligne(1, 2, 2), ligne(2, 3, 1)]));
      expect(store.isAvoir()).toBe(true);
    });

    it('ne voit ni avoir ni ligne sans vente', () => {
      expect(store.isAvoir()).toBe(false);
      expect(store.isEmpty()).toBe(true);
      expect(store.salesLines()).toEqual([]);
      expect(store.remainingAmount()).toBe(0);
    });

    it("n'autorise l'enregistrement qu'avec des lignes, hors chargement et hors sauvegarde", () => {
      expect(store.canSave()).toBeFalsy();

      store.setCurrentSale(vente([ligne(1, 1)]));
      expect(store.canSave()).toBe(true);

      store.setLoading(true);
      expect(store.canSave()).toBe(false);
      store.setLoading(false);

      store.setIsSaving(true);
      expect(store.canSave()).toBe(false);
    });

    it('classe assurance et carnet en ventes avec ordonnance', () => {
      expect(store.isVOSale()).toBe(false);
      store.setSaleType('ASSURANCE');
      expect(store.isVOSale()).toBe(true);
      store.setSaleType('CARNET');
      expect(store.isVOSale()).toBe(true);
    });
  });

  describe('client et ayant droit', () => {
    it("efface l'ayant droit quand l'assuré change", () => {
      store.setSelectedCustomer(client(1));
      store.setSelectedAyantDroit(client(10));

      store.setSelectedCustomer(client(2));

      expect(store.selectedAyantDroit()).toBeNull();
    });

    it("garde l'ayant droit quand on repose le même assuré", () => {
      store.setSelectedCustomer(client(1));
      store.setSelectedAyantDroit(client(10));

      store.setSelectedCustomer({ ...client(1) });

      expect(store.selectedAyantDroit()?.id).toBe(10);
    });
  });

  describe('lignes', () => {
    it('ajoute, modifie et retire une ligne sans toucher aux autres', () => {
      store.setCurrentSale(vente([ligne(1, 1)]));

      store.addSalesLine(ligne(2, 4));
      store.updateSalesLine(1, { quantityRequested: 9 });
      store.removeSalesLine(2);

      expect(store.salesLines()).toEqual([expect.objectContaining({ id: 1, quantityRequested: 9 })]);
    });

    it("n'ajoute rien sans vente en cours", () => {
      store.addSalesLine(ligne(1, 1));

      expect(store.currentSale()).toBeNull();
    });
  });

  describe('ventes en attente', () => {
    it('retire une vente en attente par son identifiant composite', () => {
      store.setPendingSales([vente([], { saleId: idVente(1) }), vente([], { saleId: idVente(2) })]);

      store.removePendingSale(idVente(1));

      expect(store.pendingSales().map(s => s.saleId?.id)).toEqual([2]);
    });
  });

  describe('événements', () => {
    it("numérote chaque événement, même deux fois le même type d'affilée", () => {
      store.emitEvent('PRODUCT_ADDED');
      const premier = store.lastEvent()!.seq;
      store.emitEvent('PRODUCT_ADDED', { x: 1 });

      expect(store.lastEvent()).toEqual({ type: 'PRODUCT_ADDED', payload: { x: 1 }, seq: premier + 1 });
    });

    // Lot 6 : avec `toObservable(lastEvent)`, deux événements du même tick n'en livraient qu'un.
    it('livre chaque événement à ses abonnés, même deux dans le même tick', () => {
      const recus: string[] = [];
      const abonnement = store.events$.subscribe(e => recus.push(e.type));

      store.emitEvent('PRODUCT_ADDED');
      store.emitEvent('LINE_UPDATED');
      TestBed.tick();

      expect(recus).toEqual(['PRODUCT_ADDED', 'LINE_UPDATED']);
      abonnement.unsubscribe();
    });

    it('ne rejoue pas un événement passé à un abonné tardif', () => {
      store.emitEvent('CANCEL_SALE');
      const recus: string[] = [];
      const abonnement = store.events$.subscribe(e => recus.push(e.type));
      TestBed.tick();

      expect(recus).toEqual([]);
      abonnement.unsubscribe();
    });
  });

  describe('resetCurrentSale', () => {
    beforeEach(() => {
      store.setIsPresale(true);
      store.setIsDevis(true);
      store.setCurrentSale(vente([ligne(1, 1)]));
      store.setSelectedCustomer(client(1));
      store.setSaleType('ASSURANCE');
      store.setTypePrescription('DEPOT');
      store.setPlafondIsReached(true, 'Plafond atteint');
      store.setPendingTiersPayants([{ id: 5 } as never]);
      store.setSeller({ id: 3 } as never);
      store.setCashier({ id: 4 } as never);
      store.setPendingSales([vente()]);
      store.emitEvent('PRODUCT_ADDED');
    });

    it('repart d’une vente comptant vide, sans client ni plafond', () => {
      store.resetCurrentSale();

      expect(store.currentSale()).toBeNull();
      expect(store.selectedCustomer()).toBeNull();
      expect(store.saleType()).toBe('COMPTANT');
      expect(store.typePrescription()).toBe('PRESCRIPTION');
      expect(store.plafondIsReached()).toBe(false);
      expect(store.plafondMessage()).toBeNull();
      expect(store.pendingTiersPayants()).toEqual([]);
      expect(store.seller()).toBeNull();
    });

    it('garde le mode prévente / devis de l’écran', () => {
      store.resetCurrentSale();

      expect(store.isPresale()).toBe(true);
      expect(store.isDevis()).toBe(true);
    });

    it('garde le caissier et la liste des ventes en attente', () => {
      store.resetCurrentSale();

      expect(store.cashier()?.id).toBe(4);
      expect(store.pendingSales()).toHaveLength(1);
    });

    it("efface le dernier événement pour qu'il ne soit pas rejoué", () => {
      store.resetCurrentSale();

      expect(store.lastEvent()).toBeNull();
    });
  });
});
