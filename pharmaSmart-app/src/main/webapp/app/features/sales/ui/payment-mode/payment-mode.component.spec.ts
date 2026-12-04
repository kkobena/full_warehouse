import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IPaymentMode } from '../../../../shared/model/payment-mode.model';
import { PaymentModeManagerService } from '../../services/payment-mode-manager.service';
import { PaymentModeComponent } from './payment-mode.component';

/**
 * Lot 10 : le pavé de règlement apparaît au PREMIER article de la vente. Il pose alors l'espèces,
 * sans prendre le focus — le caissier enchaîne sur le produit suivant. Il ne le prend qu'à l'ajout
 * d'un mode par le caissier, ou à la demande de l'écran.
 */
describe('PaymentModeComponent — focus', () => {
  let fixture: ComponentFixture<PaymentModeComponent>;
  const especes = { code: 'CASH', libelle: 'Espèces' } as IPaymentMode;
  const carte = { code: 'CB', libelle: 'Carte' } as IPaymentMode;
  const modes = signal<IPaymentMode[]>([especes, carte]);
  const manager = { modes, getCashMode: () => especes, loadPaymentModes: jest.fn() };

  /** Le rendu, puis la tâche où le planificateur donne le focus, puis celle de la sélection. */
  const laisserPasserLeFocus = (): void => {
    for (let i = 0; i < 2; i++) {
      fixture.detectChanges();
      TestBed.tick();
      jest.runOnlyPendingTimers();
    }
  };
  const champsMontant = (): HTMLInputElement[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('app-input-number input'));

  beforeEach(() => {
    jest.useFakeTimers();
    TestBed.configureTestingModule({
      imports: [PaymentModeComponent],
      providers: [{ provide: PaymentModeManagerService, useValue: manager }],
    });
    fixture = TestBed.createComponent(PaymentModeComponent);
    fixture.componentRef.setInput('amountToBePaid', 5000);
    document.body.appendChild(fixture.nativeElement);
    (document.activeElement as HTMLElement | null)?.blur();
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    jest.useRealTimers();
  });

  it("pose l'espèces à l'ouverture sans prendre le focus", () => {
    laisserPasserLeFocus();

    expect(champsMontant().length).toBe(1);
    expect(fixture.nativeElement.contains(document.activeElement)).toBe(false);
  });

  it('donne le focus au mode que le caissier ajoute', () => {
    laisserPasserLeFocus();

    fixture.componentInstance.onAddPaymentMode(carte);
    laisserPasserLeFocus();

    const champs = champsMontant();
    expect(champs.length).toBe(2);
    expect(document.activeElement).toBe(champs[1]);
  });

  it("donne le focus au premier mode quand l'écran le demande", () => {
    laisserPasserLeFocus();

    fixture.componentInstance.focusFirstMode();
    laisserPasserLeFocus();

    expect(document.activeElement).toBe(champsMontant()[0]);
  });
});
