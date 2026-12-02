import dayjs from 'dayjs';
import { calculerReference, formaterBornes } from './periode-accueil';

describe('periode-accueil', () => {
  // Mardi 1er décembre 2026, 10 h 05.
  const mardi = dayjs('2026-12-01T10:05:42');

  it('« Auj. » se compare au mardi précédent, à la même heure', () => {
    expect(formaterBornes('jour', mardi)).toEqual({ fromDate: '2026-12-01', toDate: '2026-12-01' });
    expect(calculerReference('jour', mardi)).toEqual({
      fromDate: '2026-11-24',
      toDate: '2026-11-24',
      heureMax: '10:05',
      designation: 'mar. 24 nov. à 10 h 05',
      unJour: true,
    });
  });

  it('« Hier » se compare au même jour de la semaine d’avant, journée entière', () => {
    const reference = calculerReference('hier', mardi);
    expect(reference.fromDate).toBe('2026-11-23');
    expect(reference.heureMax).toBeUndefined();
    expect(reference.designation).toBe('lun. 23 nov.');
  });

  it('la semaine part du lundi et se compare à la même portion de la précédente', () => {
    const dimanche = dayjs('2026-12-06T18:00:00');
    expect(formaterBornes('semaine', dimanche)).toEqual({ fromDate: '2026-11-30', toDate: '2026-12-06' });
    const reference = calculerReference('semaine', dimanche);
    expect([reference.fromDate, reference.toDate]).toEqual(['2026-11-23', '2026-11-29']);
    expect(reference.designation).toBe('23 nov. – 29 nov. à 18 h 00');
  });

  it('le mois à date se compare au mois précédent, borné à sa longueur', () => {
    const le31Mars = dayjs('2026-03-31T09:00:00');
    expect(formaterBornes('mois', le31Mars)).toEqual({ fromDate: '2026-03-01', toDate: '2026-03-31' });
    const reference = calculerReference('mois', le31Mars);
    expect([reference.fromDate, reference.toDate]).toEqual(['2026-02-01', '2026-02-28']);
  });

  it('l’année à date se compare aux mêmes dates de l’an dernier, année affichée', () => {
    const reference = calculerReference('annee', mardi);
    expect([reference.fromDate, reference.toDate]).toEqual(['2025-01-01', '2025-12-01']);
    expect(reference.designation).toBe('1 janv. – 1 déc. 2025 à 10 h 05');
  });
});
