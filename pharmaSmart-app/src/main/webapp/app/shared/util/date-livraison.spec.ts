import { bornesDateDeLivraison, dateIsoVersNgbDate, erreurDateDeLivraison } from './date-livraison';

describe('date de livraison', () => {
  const aujourdhui = new Date(2026, 1, 10); // 10 février 2026
  const bornes = bornesDateDeLivraison({ orderDate: '2026-01-31', createdAt: '2026-01-30T09:00:00' }, aujourdhui);

  it('va de la date de création du bon à aujourd’hui', () => {
    expect(bornes.min).toEqual({ year: 2026, month: 1, day: 31 });
    expect(bornes.max).toEqual({ year: 2026, month: 2, day: 10 });
  });

  it('prend la date de création horodatée à défaut de date de commande', () => {
    expect(bornesDateDeLivraison({ createdAt: '2026-01-30T23:30:00' }, aujourdhui).min).toEqual({ year: 2026, month: 1, day: 30 });
  });

  it('lit une date ISO comme une date locale, sans décalage de fuseau', () => {
    expect(dateIsoVersNgbDate('2026-02-01')).toEqual({ year: 2026, month: 2, day: 1 });
    expect(dateIsoVersNgbDate(null)).toBeNull();
  });

  it('accepte les deux bornes', () => {
    expect(erreurDateDeLivraison({ year: 2026, month: 1, day: 31 }, bornes)).toBeNull();
    expect(erreurDateDeLivraison({ year: 2026, month: 2, day: 10 }, bornes)).toBeNull();
  });

  it('refuse une date antérieure à la création du bon', () => {
    expect(erreurDateDeLivraison({ year: 2026, month: 1, day: 30 }, bornes)).toEqual({ dateAvantCreation: true });
  });

  it('refuse une date future', () => {
    expect(erreurDateDeLivraison({ year: 2026, month: 2, day: 11 }, bornes)).toEqual({ dateFuture: true });
  });

  it('laisse la date vide au validateur « obligatoire »', () => {
    expect(erreurDateDeLivraison(null, bornes)).toBeNull();
  });
});
