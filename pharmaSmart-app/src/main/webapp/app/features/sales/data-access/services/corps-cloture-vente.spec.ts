import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ISales, SaleId } from '../../../../shared/model/sales.model';
import { IClientTiersPayant } from '../../../../shared/model';
import { Payment } from '../../../../shared/model/payment.model';
import { construireCorpsCloture } from './corps-cloture-vente';
import { SalesApiService } from './sales-api.service';

/**
 * Encaissement, mise en attente et finalisation de prévente : le serveur recharge la vente depuis
 * la base, il ne lit du corps qu'une douzaine de champs. Le poste n'envoie que ceux-là — ni les
 * lignes, ni le client et l'historique des taux de ses tiers payants, ni le prix d'achat, ni le
 * montant dû (le serveur prend le sien).
 */
describe('Corps de clôture de vente', () => {
  const saleId = Object.assign(new SaleId(), { id: 7, saleDate: '2026-12-04' });
  const tiersPayant = {
    id: 3,
    numBon: 'B-12',
    taux: 70,
    tiersPayantFullName: 'MUGEF-CI',
    tauxHistorique: [{ taux: 60 }],
  } as unknown as IClientTiersPayant;
  // Prix d'achat et marge ne font plus partie du modèle (le serveur ne les envoie plus) : présents quand même,
  // ils ne doivent pas repartir.
  const vente = {
    id: 7,
    saleId,
    version: 4,
    type: 'VO',
    customerId: 15,
    differe: false,
    commentaire: 'rappeler demain',
    amountToBePaid: 2500,
    payrollAmount: 2500,
    montantVerse: 3000,
    montantRendu: 500,
    caisseNum: 'POSTE-1',
    caisseEndNum: '192.168.1.10',
    costAmount: 1400,
    marge: 1100,
    avoir: false,
    salesLines: [{ id: 1, produitLibelle: 'DOLIPRANE 500 mg', costAmount: 700 }],
    customer: { id: 15, firstName: 'Awa' },
    tiersPayants: [tiersPayant],
    payments: [
      Object.assign(new Payment(), {
        id: 99,
        paidAmount: 2500,
        netAmount: 2500,
        montantVerse: 3000,
        paymentMode: { code: 'CASH', libelle: 'Espèces', ordre: 1 },
        createdAt: '2026-12-04T10:00:00',
      }),
    ],
  } as unknown as ISales;

  it('ne garde que ce que le serveur lit', () => {
    expect(construireCorpsCloture(vente, 'VO')).toEqual({
      type: 'VO',
      id: 7,
      saleId,
      version: 4,
      customerId: 15,
      differe: false,
      commentaire: 'rappeler demain',
      payrollAmount: 2500,
      montantRendu: 500,
      caisseNum: 'POSTE-1',
      caisseEndNum: '192.168.1.10',
      payments: [{ paymentMode: { code: 'CASH' }, paidAmount: 2500, netAmount: 2500, montantVerse: 3000 }],
      tiersPayants: [{ id: 3, numBon: 'B-12' }],
    });
  });

  it("n'envoie pas de tiers payants au comptant, et pose le sous-type attendu par le serveur", () => {
    const corps = construireCorpsCloture({ ...vente, type: 'VO' }, 'VNO');
    expect(corps.type).toBe('VNO');
    expect(corps).not.toHaveProperty('tiersPayants');
  });

  it('supporte une vente sans règlement ni mode de paiement (mise en attente)', () => {
    const corps = construireCorpsCloture({ id: 7, saleId, payments: [Object.assign(new Payment(), { paidAmount: 0 })] }, 'VNO');
    expect(corps.payments).toEqual([{ paymentMode: undefined, paidAmount: 0, netAmount: undefined, montantVerse: undefined }]);
  });

  describe('envoyé par SalesApiService', () => {
    let api: SalesApiService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
      api = TestBed.inject(SalesApiService);
      httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    const casParAppel: [string, (a: SalesApiService) => unknown, string, 'VNO' | 'VO'][] = [
      ['encaissement comptant', a => a.saveCashSale(vente), 'api/sales/comptant/save', 'VNO'],
      ['encaissement assurance', a => a.saveAssuranceSale(vente), 'api/sales/assurance/save', 'VO'],
      ['mise en attente comptant', a => a.putComptantOnStandby(vente), 'api/sales/comptant/put-on-hold', 'VNO'],
      ['mise en attente assurance', a => a.putAssuranceOnStandby(vente), 'api/sales/assurance/put-on-hold', 'VO'],
      ['prévente comptant', a => a.finalizePresaleComptant(vente), 'api/sales/comptant/finalize-prevente-and-transform', 'VNO'],
      ['prévente assurance', a => a.finalizePresaleAssurance(vente, false), 'api/sales/assurance/finalize-prevente', 'VO'],
    ];

    it.each(casParAppel)('%s : corps réduit', (_cas, appeler, fin, type) => {
      (appeler(api) as { subscribe: () => void }).subscribe();

      const req = httpMock.expectOne(r => r.method === 'PUT' && r.url.endsWith(fin));
      expect(req.request.body).toEqual(construireCorpsCloture(vente, type));
      for (const absent of ['salesLines', 'customer', 'costAmount', 'marge', 'amountToBePaid', 'avoir']) {
        expect(req.request.body).not.toHaveProperty(absent);
      }
      req.flush({});
    });
  });
});
