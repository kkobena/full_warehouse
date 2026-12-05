import { signal, WritableSignal } from '@angular/core';
import { of } from 'rxjs';
import {
  createPaymentHandling,
  PaymentHandling,
  PaymentHandlingConfig,
  PaymentHandlingContext,
  PaymentModeHost,
} from './payment-handling.mixin';
import { ISales } from '../../../../shared/model';
import { Payment } from '../../../../shared/model/payment.model';
import { IPaymentMode } from '../../../../shared/model/payment-mode.model';
import { PaymentCompleteEvent } from '../../ui/payment-mode/payment-mode.component';

/**
 * Encaissement au comptoir : ce qui part à l'enregistrement, quand on propose le différé, et quand
 * on ouvre d'abord la caisse. Le seuil de tolérance (5 par défaut) absorbe les écarts d'arrondi.
 */
describe('createPaymentHandling', () => {
  const especes = { code: 'CASH', libelle: 'Espèces' } as IPaymentMode;
  const carte = { code: 'CB', libelle: 'Carte' } as IPaymentMode;

  let vente: WritableSignal<ISales | null>;
  let peutEnregistrer: WritableSignal<boolean>;
  let caisseOuverte: WritableSignal<boolean>;
  let pavé: jest.Mocked<PaymentModeHost>;
  let ctx: jest.Mocked<
    Pick<PaymentHandlingContext, 'openCashRegister' | 'resetForNewSale' | 'onDiffereConfirmed' | 'onPaymentSuccess' | 'showConfirmDialog'>
  >;
  const facade = { saveSale: jest.fn() };
  const notificationService = { error: jest.fn(), warning: jest.fn() };
  const customerDisplay = { clear: jest.fn() };

  function creer(config: Partial<PaymentHandlingConfig> = {}, extra: Partial<PaymentHandlingContext> = {}): PaymentHandling {
    return createPaymentHandling({
      paymentFacade: facade as never,
      notificationService: notificationService as never,
      customerDisplay: customerDisplay as never,
      config: { saleType: 'COMPTANT', allowDiffere: true, ...config },
      currentSale: vente,
      canSave: peutEnregistrer,
      isCashRegisterOpen: caisseOuverte,
      getPaymentModeComponent: () => pavé,
      ...ctx,
      ...extra,
    });
  }

  const reglement = (totalPaid: number, extra: Partial<PaymentCompleteEvent> = {}): PaymentCompleteEvent =>
    ({
      payments: [{ mode: especes, amount: totalPaid }],
      totalPaid,
      change: 0,
      changeExact: 0,
      printReceipt: false,
      printInvoice: false,
      ...extra,
    }) as PaymentCompleteEvent;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    vente = signal<ISales | null>({ id: 1, amountToBePaid: 1000, salesLines: [{}] } as ISales);
    peutEnregistrer = signal(true);
    caisseOuverte = signal(true);
    facade.saveSale.mockReturnValue(of({ id: 1 }));
    pavé = {
      selectedModes: jest.fn(() => [{ mode: especes, amount: 1000, amountEntered: 2000 }]),
      totalPaid: jest.fn(() => 1000),
      changeAmount: jest.fn(() => 1000),
      changeExact: jest.fn(() => 1000),
      focusFirstMode: jest.fn(),
      validate: jest.fn(() => true),
    };
    ctx = {
      openCashRegister: jest.fn(),
      resetForNewSale: jest.fn(),
      onDiffereConfirmed: jest.fn(),
      onPaymentSuccess: jest.fn(),
      showConfirmDialog: jest.fn(),
    };
  });

  afterEach(() => jest.useRealTimers());

  describe('processPayment', () => {
    it('enregistre un règlement complet, vide l’afficheur client et prépare la vente suivante', () => {
      creer().processPayment(reglement(1000, { change: 500, changeExact: 495 }));

      expect(vente()).toEqual(expect.objectContaining({ montantVerse: 1000, montantRendu: 495, montantRenduArrondi: 500 }));
      expect(facade.saveSale).toHaveBeenCalled();
      expect(customerDisplay.clear).toHaveBeenCalled();
      expect(ctx.resetForNewSale).toHaveBeenCalled();
      expect(ctx.onPaymentSuccess).toHaveBeenCalled();
    });

    it('convertit chaque règlement ; le montant versé retombe sur le montant réglé sans saisie', () => {
      creer().processPayment({
        ...reglement(1000),
        payments: [
          { mode: especes, amount: 400, amountEntered: 500 },
          { mode: carte, amount: 600 },
        ],
      });

      expect(vente()?.payments).toEqual([
        { paymentMode: especes, paidAmount: 400, montantVerse: 500, netAmount: 400 },
        { paymentMode: carte, paidAmount: 600, montantVerse: 600, netAmount: 600 },
      ]);
    });

    it('tolère un reste à payer jusqu’au seuil, sans proposer de différé', () => {
      creer().processPayment(reglement(995));

      expect(ctx.showConfirmDialog).not.toHaveBeenCalled();
      expect(facade.saveSale).toHaveBeenCalled();
    });

    it('propose le différé au-delà du seuil, sans rien enregistrer', () => {
      creer().processPayment(reglement(994));

      expect(ctx.showConfirmDialog).toHaveBeenCalledWith(expect.any(Function), 'Vente différée', expect.any(String), expect.any(Function));
      expect(facade.saveSale).not.toHaveBeenCalled();
    });

    it('respecte un seuil propre à l’écran', () => {
      creer({ toleranceThreshold: 0 }).processPayment(reglement(999));

      expect(ctx.showConfirmDialog).toHaveBeenCalled();
    });

    it('marque la vente différée quand le caissier accepte', () => {
      creer().processPayment(reglement(600));
      const [accepter] = ctx.showConfirmDialog.mock.calls[0];

      accepter();

      expect(vente()?.differe).toBe(true);
      expect(ctx.onDiffereConfirmed).toHaveBeenCalled();
    });

    it('rend le focus au règlement quand le caissier refuse le différé', () => {
      creer().processPayment(reglement(600));
      const refuser = ctx.showConfirmDialog.mock.calls[0][3]!;

      refuser();
      jest.advanceTimersByTime(100);

      expect(pavé.focusFirstMode).toHaveBeenCalled();
      expect(vente()?.differe).toBeFalsy();
    });

    it('enregistre sans proposer le différé quand l’écran ne le permet pas', () => {
      creer({ allowDiffere: false }).processPayment(reglement(600));

      expect(ctx.showConfirmDialog).not.toHaveBeenCalled();
      expect(facade.saveSale).toHaveBeenCalled();
    });

    it('enregistre directement une vente déjà marquée différée', () => {
      vente.update(v => ({ ...v!, differe: true }));

      creer().processPayment(reglement(600));

      expect(facade.saveSale).toHaveBeenCalled();
    });

    it("ouvre d'abord la caisse si elle est fermée, hors de l'événement clavier en cours", () => {
      caisseOuverte.set(false);

      creer().processPayment(reglement(1000));
      expect(ctx.openCashRegister).not.toHaveBeenCalled();
      jest.runOnlyPendingTimers();

      expect(ctx.openCashRegister).toHaveBeenCalled();
      expect(facade.saveSale).not.toHaveBeenCalled();
    });

    it('refuse sans vente en cours', () => {
      vente.set(null);

      creer().processPayment(reglement(1000));

      expect(notificationService.error).toHaveBeenCalledWith('Aucune vente en cours');
      expect(facade.saveSale).not.toHaveBeenCalled();
    });
  });

  describe('completeSale', () => {
    it('passe les règlements à la sauvegarde propre à l’écran quand elle existe', () => {
      const customSaveSale = jest.fn(() => of({ id: 1 } as ISales));
      vente.update(v => ({ ...v!, payments: [Object.assign(new Payment(), { paidAmount: 1000 })] }));

      creer({}, { customSaveSale }).completeSale();

      expect(customSaveSale).toHaveBeenCalledWith([expect.objectContaining({ paidAmount: 1000 })]);
      expect(facade.saveSale).not.toHaveBeenCalled();
    });

    it('ne prépare pas la vente suivante si la sauvegarde ne renvoie rien', () => {
      facade.saveSale.mockReturnValue(of(null));

      creer().completeSale();

      expect(ctx.resetForNewSale).not.toHaveBeenCalled();
      expect(customerDisplay.clear).not.toHaveBeenCalled();
    });
  });

  describe('onSave (bouton Enregistrer)', () => {
    it('refuse une vente sans ligne enregistrable', () => {
      peutEnregistrer.set(false);

      creer().onSave();

      expect(notificationService.warning).toHaveBeenCalled();
      expect(facade.saveSale).not.toHaveBeenCalled();
    });

    it('finalise sans règlement une vente entièrement couverte', () => {
      vente.update(v => ({ ...v!, amountToBePaid: 0 }));

      creer().onSave();

      expect(vente()).toEqual(expect.objectContaining({ montantVerse: 0, payments: [] }));
      expect(pavé.validate).not.toHaveBeenCalled();
      expect(facade.saveSale).toHaveBeenCalled();
    });

    it('lit le règlement dans le pavé de paiement', () => {
      creer().onSave();

      expect(vente()).toEqual(expect.objectContaining({ montantVerse: 1000, montantRendu: 1000, montantRenduArrondi: 1000 }));
      expect(vente()?.payments).toEqual([{ paymentMode: especes, paidAmount: 1000, montantVerse: 2000, netAmount: 1000 }]);
      expect(facade.saveSale).toHaveBeenCalled();
    });

    it("s'arrête si le pavé refuse le règlement (référence bancaire manquante…)", () => {
      pavé.validate.mockReturnValue(false);

      creer().onSave();

      expect(facade.saveSale).not.toHaveBeenCalled();
      expect(ctx.showConfirmDialog).not.toHaveBeenCalled();
    });

    it('propose le différé quand rien n’est saisi', () => {
      pavé.selectedModes.mockReturnValue([]);

      creer().onSave();

      expect(ctx.showConfirmDialog).toHaveBeenCalled();
      expect(vente()?.montantVerse).toBe(0);
    });
  });
});
