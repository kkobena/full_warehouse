import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ISales } from '../../../shared/model/sales.model';
import { SaleProductFacade } from './facades/sale-product.facade';
import { provideSalesState, provideVenteDepotState } from './sales-providers';
import { SalesStore } from './store/sales.store';
import { VenteDepotStore } from './store/vente-depot.store';
import { PackComptoirService } from './services/pack-comptoir.service';

/**
 * Lot 8 : l'état d'une vente appartient à l'écran qui le fournit. Deux écrans (vente et prévente,
 * ou deux ouvertures successives) ne partagent rien, et rien n'est fourni à la racine.
 */
describe('provideSalesState', () => {
  let racine: EnvironmentInjector;
  const ecran = (): EnvironmentInjector => createEnvironmentInjector(provideSalesState(), racine);

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    racine = TestBed.inject(EnvironmentInjector);
  });

  it("donne à chaque écran son propre store : la vente de l'un n'apparaît pas dans l'autre", () => {
    const vente = ecran();
    const prevente = ecran();

    vente.get(SalesStore).setCurrentSale({ id: 7 } as ISales);

    expect(vente.get(SalesStore).currentSale()?.id).toBe(7);
    expect(prevente.get(SalesStore).currentSale()).toBeNull();
  });

  it('relie les façades et le service de pack au store de LEUR écran', () => {
    const injecteur = ecran();
    injecteur.get(SalesStore).setCurrentSale({ id: 3 } as ISales);

    expect(injecteur.get(SaleProductFacade)).toBeTruthy();
    expect(injecteur.get(PackComptoirService)).toBeTruthy();
  });

  it("rouvrir l'écran repart d'un état neuf, sans reset", () => {
    const premier = ecran();
    premier.get(SalesStore).setIsPresale(true);
    premier.destroy();

    expect(ecran().get(SalesStore).isPresale()).toBe(false);
  });

  it("n'est plus fourni à la racine", () => {
    expect(() => racine.get(SalesStore)).toThrow();
    expect(() => racine.get(SaleProductFacade)).toThrow();
    expect(() => racine.get(VenteDepotStore)).toThrow();
  });

  it('vente dépôt : un store par écran', () => {
    const a = createEnvironmentInjector(provideVenteDepotState(), racine);
    const b = createEnvironmentInjector(provideVenteDepotState(), racine);

    expect(a.get(VenteDepotStore)).not.toBe(b.get(VenteDepotStore));
  });
});
