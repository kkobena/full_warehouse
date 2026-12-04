import { DestroyRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { SalesFacade } from '../../data-access/facades/sales.facade';
import { SaleEvent } from '../../data-access/store/sales.store';
import { ProductHandling } from './product-handling.mixin';
import { createSaleLifecycle } from './sale-lifecycle.mixin';

/**
 * Lot 6 : le bus d'événements ne rejoue plus le dernier événement à l'abonnement. Un onglet créé
 * APRÈS la reprise d'une vente en attente (bascule comptant → assurance) doit pourtant y répondre.
 */
describe('createSaleLifecycle — reprise d’une vente en attente', () => {
  let lastEvent: ReturnType<typeof signal<SaleEvent | null>>;
  let reprise$: Subject<void>;
  let productHandling: { focusProductSearch: jest.Mock };

  const facade = (): SalesFacade => {
    const jamais = new Subject<void>();
    return {
      lastEvent,
      resumePendingSaleSuccess$: reprise$,
      standbySuccess$: jamais,
      productAddedSuccess$: jamais,
      lineUpdatedSuccess$: jamais,
      lineRemovedSuccess$: jamais,
      remiseUpdatedSuccess$: jamais,
      saleReloadedSuccess$: jamais,
      cancelSaleSuccess$: jamais,
    } as unknown as SalesFacade;
  };

  const monter = (onResumePendingSale?: (() => void) | false): void =>
    TestBed.runInInjectionContext(() =>
      createSaleLifecycle({
        facade: facade(),
        destroyRef: TestBed.inject(DestroyRef),
        productHandling: productHandling as unknown as ProductHandling,
        resetForNewSale: jest.fn(),
        onResumePendingSale,
      }).initializeSubscriptions(),
    );

  beforeEach(() => {
    lastEvent = signal<SaleEvent | null>(null);
    reprise$ = new Subject<void>();
    productHandling = { focusProductSearch: jest.fn() };
  });

  it('répond à une reprise émise pendant que l’onglet est affiché', () => {
    const handler = jest.fn();
    monter(handler);

    reprise$.next();

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('répond, une fois rendu, à une reprise émise juste avant sa création', () => {
    lastEvent.set({ type: 'RESUME_PENDING_SALE', seq: 4 });
    const handler = jest.fn();
    monter(handler);

    expect(handler).not.toHaveBeenCalled();
    TestBed.tick();

    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('sans handler propre, ramène le focus sur la recherche produit', () => {
    lastEvent.set({ type: 'RESUME_PENDING_SALE', seq: 4 });
    monter();
    TestBed.tick();

    expect(productHandling.focusProductSearch).toHaveBeenCalledTimes(1);
  });

  it('ignore un autre dernier événement à sa création', () => {
    lastEvent.set({ type: 'CANCEL_SALE', seq: 4 });
    const handler = jest.fn();
    monter(handler);
    TestBed.tick();

    expect(handler).not.toHaveBeenCalled();
  });

  it('ne fait rien quand l’onglet refuse la reprise (devis)', () => {
    lastEvent.set({ type: 'RESUME_PENDING_SALE', seq: 4 });
    monter(false);
    reprise$.next();
    TestBed.tick();

    expect(productHandling.focusProductSearch).not.toHaveBeenCalled();
  });
});
