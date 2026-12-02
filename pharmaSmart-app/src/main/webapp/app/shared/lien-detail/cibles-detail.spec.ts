import { construireLienDetail } from './cibles-detail';

describe('construireLienDetail', () => {
  const periode = { du: '2026-11-01', au: '2026-11-30' };

  it('passe la période au pilotage en période personnalisée, avec son onglet', () => {
    expect(construireLienDetail('pilotage-analyser-produits', periode)).toEqual({
      route: '/pilotage',
      queryParams: { onglet: 'analyser', axe: 'PRODUIT', periode: 'PERSONNALISEE', du: '2026-11-01', au: '2026-11-30' },
    });
  });

  it('passe du et au au rapport des ventes', () => {
    expect(construireLienDetail('rapport-ventes', periode).queryParams).toEqual({
      onglet: 'dashboard-ca',
      du: '2026-11-01',
      au: '2026-11-30',
    });
  });

  it("n'ajoute pas de période à un encours", () => {
    expect(construireLienDetail('facturation-factures', periode)).toEqual({ route: '/facturation', queryParams: { onglet: 'factures' } });
    expect(construireLienDetail('differes', periode)).toEqual({ route: '/differes', queryParams: {} });
  });

  it('se passe de période', () => {
    expect(construireLienDetail('pilotage-tresorerie').queryParams).toEqual({ onglet: 'tresorerie-tiers-payant' });
  });
});
